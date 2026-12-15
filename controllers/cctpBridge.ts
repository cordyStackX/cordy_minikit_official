import { BrowserProvider, Contract, isAddress, isError, parseUnits, type Eip1193Provider, type TransactionReceipt } from "ethers";
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID, getAssociatedTokenAddress } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import { Address, Contract as StellarContract, nativeToScVal, rpc, StrKey, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import { getNetworkDetails, requestAccess, signTransaction as freighterSignTransaction } from "@stellar/varial-sdk";
import type {
  CordyBridgeNetworkConfig,
  CordyBridgeRouteConfig,
} from "../client/runtimeConfig";
import type { CordyBridgeResult } from "../client/transfer";
import { getCordyRuntimeConfig } from "../client/runtimeConfig";

type CordyBridgeSide = "internal" | "external";
import { getActiveWagmiConfig } from "../config/walletConfig";
import { solanaCctpBurn, solanaCctpReceive, validateSolanaCctpWallet } from "./solanaCctp";

export async function disconnectCctpEvmWallets(): Promise<void> {
  const walletConfig = getActiveWagmiConfig();
  const connections = Array.from(walletConfig.state.connections.values());
  if (connections.length === 0) return;
  let disconnect: typeof import("wagmi/actions").disconnect;
  try {
    ({ disconnect } = await import("wagmi/actions"));
  } catch {
    return;
  }
  for (const connection of connections) {
    try {
      await disconnect(walletConfig, { connector: connection.connector });
    } catch {
      // Preserve the bridge result if wallet cleanup fails.
    }
  }
}

async function evmStep<T>(step: string, action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not ${step}. Check your wallet network and RPC access. ${detail}`);
  }
}

function requireEvmValue<T>(value: T | null | undefined, step: string): T {
  if (value === null || value === undefined) {
    throw new Error(`Could not ${step}. The connected wallet provider returned no value.`);
  }
  return value;
}

const CCTP_TOKEN_ABI = [
  "function allowance(address owner,address spender) view returns (uint256)",
  "function approve(address spender,uint256 amount) returns (bool)",
  "function balanceOf(address owner) view returns (uint256)",
  "function decimals() view returns (uint8)",
];
const CCTP_MESSENGER_ABI = [
  "function depositForBurn(uint256 amount,uint32 destinationDomain,bytes32 mintRecipient,address burnToken,bytes32 destinationCaller,uint256 maxFee,uint32 minFinalityThreshold)",
  "function depositForBurnWithHook(uint256 amount,uint32 destinationDomain,bytes32 mintRecipient,address burnToken,bytes32 destinationCaller,uint256 maxFee,uint32 minFinalityThreshold,bytes hookData)",
];
const MESSAGE_TRANSMITTER_ABI = [
  "function receiveMessage(bytes message,bytes attestation)",
  "function usedNonces(bytes32 nonce) view returns (bool)",
];
const EMPTY_DESTINATION_CALLER = `0x${"00".repeat(32)}`;
const STELLAR_CCTP_RECOVERY_KEY = "cordy_minikit_stellar_cctp_recovery";
const STELLAR_CONFIRMATION_POLL_INTERVAL_MS = 2000;
const STELLAR_CONFIRMATION_MAX_POLLS = 60;
const CCTP_MINT_LOCK_TTL_MS = 15 * 60 * 1000;
const activeCctpMints = new Set<string>();

export type StellarCctpRecoveryRecord = {
  burnTransactionHash: string;
  from: CordyBridgeSide;
  to: CordyBridgeSide;
  routeId: string;
  routeName?: string;
  amount?: string;
  recipient?: string;
  asset?: string;
  fromNetwork?: string;
  toNetwork?: string;
  mintTransactionHash?: string;
};

function readStellarCctpRecoveryMap(): Record<string, StellarCctpRecoveryRecord> {
  try {
    const stored = window.localStorage.getItem(STELLAR_CCTP_RECOVERY_KEY);
    if (!stored) return {};
    const parsed = JSON.parse(stored) as StellarCctpRecoveryRecord | Record<string, StellarCctpRecoveryRecord>;
    const legacyRecord = parsed as Partial<StellarCctpRecoveryRecord>;
    if (typeof legacyRecord.burnTransactionHash === "string") {
      return { [legacyRecord.burnTransactionHash]: legacyRecord as StellarCctpRecoveryRecord };
    }
    return parsed as Record<string, StellarCctpRecoveryRecord>;
  } catch {
    return {};
  }
}

export function getStellarCctpRecoveryRecords(): StellarCctpRecoveryRecord[] {
  return Object.values(readStellarCctpRecoveryMap())
    .filter((record) => Boolean(record?.burnTransactionHash && record?.routeId))
    .reverse();
}

function saveStellarCctpRecoveryRecord(record: StellarCctpRecoveryRecord): void {
  const records = readStellarCctpRecoveryMap();
  records[record.burnTransactionHash] = record;
  window.localStorage.setItem(STELLAR_CCTP_RECOVERY_KEY, JSON.stringify(records));
}

export function removeStellarCctpRecoveryRecord(burnHash: string): void {
  const records = readStellarCctpRecoveryMap();
  delete records[burnHash];
  try {
    if (Object.keys(records).length) window.localStorage.setItem(STELLAR_CCTP_RECOVERY_KEY, JSON.stringify(records));
    else window.localStorage.removeItem(STELLAR_CCTP_RECOVERY_KEY);
  } catch { /* Ignore storage cleanup failures. */ }
}

class CctpMintPendingError extends Error {
  constructor(readonly burnTransactionHash: string, readonly mintTransactionHash?: string) {
    super(`Destination mint recovery for burn ${burnTransactionHash} is already in progress. Check the pending wallet transaction before retrying.`);
    this.name = "CctpMintPendingError";
  }
}

class EvmTransactionCancelledError extends Error {
  constructor(readonly replacementHash?: string) {
    super("The wallet cancelled the EVM transaction by replacing it with a cancellation transaction.");
    this.name = "EvmTransactionCancelledError";
  }
}

type ReplaceableEvmTransaction = {
  replaceableTransaction(startBlock: number): { wait(): Promise<TransactionReceipt | null> };
};

async function waitForReplaceableEvmTransaction(
  transaction: ReplaceableEvmTransaction,
  startBlock: number,
): Promise<TransactionReceipt | null> {
  try {
    return await transaction.replaceableTransaction(startBlock).wait();
  } catch (error) {
    if (!isError(error, "TRANSACTION_REPLACED")) throw error;
    if (error.cancelled) throw new EvmTransactionCancelledError(error.receipt?.hash);
    return error.receipt;
  }
}

class StellarTransactionPendingError extends Error {
  constructor(readonly transactionHash: string, detail?: string) {
    super(detail
      ? `Stellar transaction ${transactionHash} was submitted, but confirmation could not be checked: ${detail}`
      : `Stellar transaction ${transactionHash} was submitted but is still unconfirmed after ${STELLAR_CONFIRMATION_MAX_POLLS * STELLAR_CONFIRMATION_POLL_INTERVAL_MS / 1000} seconds.`);
    this.name = "StellarTransactionPendingError";
  }
}

async function getConnectedEvmProvider(connection: { connector: { getProvider?: () => Promise<unknown> } }): Promise<Eip1193Provider> {
  const connector = connection.connector as typeof connection.connector & { getProvider?: () => Promise<unknown> };
  if (typeof connector.getProvider === "function") {
    return await connector.getProvider() as Eip1193Provider;
  }
  const injectedProvider = (window as Window & { ethereum?: Eip1193Provider }).ethereum;
  if (injectedProvider) return injectedProvider;
  throw new Error("The connected EVM wallet provider is unavailable. Reconnect the destination wallet and resume the bridge.");
}

function toBytes32(value: string): string {
  if (!isAddress(value)) throw new Error("CCTP EVM recipients must be valid EVM addresses.");
  return `0x${value.slice(2).padStart(64, "0")}`;
}

function stellarContractToBytes32(value: string): string {
  if (!StrKey.isValidContract(value)) {
    throw new Error("CCTP Stellar recipients require a valid CctpForwarder contract address.");
  }
  return `0x${Buffer.from(StrKey.decodeContract(value)).toString("hex")}`;
}

function buildForwarderHook(recipient: string): string {
  if (!StrKey.isValidEd25519PublicKey(recipient) &&
      !StrKey.isValidContract(recipient) &&
      !StrKey.isValidMed25519PublicKey(recipient)) {
    throw new Error("CCTP Stellar recipients must be valid G..., M..., or C... addresses.");
  }

  const encoded = Buffer.from(recipient, "utf8");
  const hook = Buffer.alloc(32 + encoded.length);
  hook.writeUInt32BE(0, 24);
  hook.writeUInt32BE(encoded.length, 28);
  encoded.copy(hook, 32);
  return `0x${hook.toString("hex")}`;
}

function requireCctpArgument(
  value: string | number | bigint | null | undefined,
  name: string,
): string | number | bigint {
  if (value === "" || value === null || value === undefined) {
    throw new Error(`CCTP ${name} is missing.`);
  }
  return value;
}

function evmAddressBytes32(value: string): xdr.ScVal {
    if (!isAddress(value)) throw new Error("CCTP EVM recipients must be valid EVM addresses.");
    return xdr.ScVal.scvBytes(Buffer.from(value.slice(2).padStart(64, "0"), "hex"));
  }

async function submitStellarSorobanTransaction(
    server: rpc.Server,
    contractId: string,
    method: string,
    args: xdr.ScVal[],
    networkPassphrase: string,
    sourceAddress: string,
    mobileSelected: boolean,
    onSubmitted?: (hash: string) => void,
    onFailed?: (hash: string) => void,
  ): Promise<string> {
    const account = await server.getAccount(sourceAddress);
    const transaction = new TransactionBuilder(account, {
      fee: "10000000",
      networkPassphrase,
    })
      .addOperation(new StellarContract(contractId).call(method, ...args))
      .setTimeout(120)
      .build();
    const simulation = await server.simulateTransaction(transaction);
    if (rpc.Api.isSimulationError(simulation)) {
      throw new Error(`Stellar Soroban simulation failed: ${JSON.stringify(simulation)}`);
    }
    const prepared = rpc.assembleTransaction(transaction, simulation).build();
    let signedTxXdr: string | null | undefined;
    if (mobileSelected) {
      const { signWithPairedStellarMobileWallet } = await import("./useMobileWalletPairing");
      signedTxXdr = await signWithPairedStellarMobileWallet(prepared.toXDR(), networkPassphrase, sourceAddress);
    } else {
      const signed = await freighterSignTransaction(prepared.toXDR(), { networkPassphrase, address: sourceAddress });
      if (signed.error) throw new Error(signed.error.message || "Stellar wallet signing was rejected.");
      signedTxXdr = signed.signedTxXdr;
    }
    if (!signedTxXdr) throw new Error("Stellar wallet signing was rejected.");
    const result = await server.sendTransaction(TransactionBuilder.fromXDR(signedTxXdr, networkPassphrase));
    if (result.status === "ERROR") throw new Error(`Stellar transaction submission failed: ${JSON.stringify(result)}`);
    onSubmitted?.(result.hash);
    let completed: Awaited<ReturnType<typeof server.getTransaction>>;
    try {
      completed = await server.getTransaction(result.hash);
      for (let poll = 0; completed.status === "NOT_FOUND" && poll < STELLAR_CONFIRMATION_MAX_POLLS; poll += 1) {
        await new Promise((resolve) => setTimeout(resolve, STELLAR_CONFIRMATION_POLL_INTERVAL_MS));
        completed = await server.getTransaction(result.hash);
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new StellarTransactionPendingError(result.hash, detail);
    }
    if (completed.status === "NOT_FOUND") throw new StellarTransactionPendingError(result.hash);
    if (completed.status !== "SUCCESS") {
      onFailed?.(result.hash);
      throw new Error(`Stellar transaction failed: ${JSON.stringify(completed)}`);
    }
    return result.hash;
  }

async function waitForCctpAttestation(sourceDomain: number, transactionHash: string, isTestnet: boolean, maxAttempts = 60): Promise<{ message: string; attestation: string }> {
    const baseUrl = `${isTestnet ? "https://iris-api-sandbox.circle.com" : "https://iris-api.circle.com"}/v2/messages`;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const response = await fetch(`${baseUrl}/${sourceDomain}?transactionHash=${encodeURIComponent(transactionHash)}`);
      if (response.ok) {
        const data = await response.json() as { messages?: Array<{ status?: string; message?: string; attestation?: string }> };
        const message = data.messages?.[0];
        if (message?.status === "complete" && message.message && message.attestation) {
          return { message: message.message, attestation: message.attestation };
        }
      } else if (response.status !== 404) {
        throw new Error(`Circle attestation request failed with HTTP ${response.status}.`);
      }
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
    const timeoutMinutes = Math.round(maxAttempts * 5 / 60);
    throw new Error(`Circle attestation was not available within ${timeoutMinutes} minutes. The source burn remains recoverable with cordy.resumeBridge().`);
  }

  async function getDestinationEvmWallet(destination: CordyBridgeRouteConfig["external"] | CordyBridgeRouteConfig["internal"]) {
    const walletConfig = getActiveWagmiConfig();
    const current = walletConfig.state.current;
    const connection = current ? walletConfig.state.connections.get(current) : undefined;
    if (!connection) {
      throw new Error("Connect an EVM wallet on the destination network before starting this CCTP transfer.");
    }

    const rawProvider = await getConnectedEvmProvider(connection);
    let provider = new BrowserProvider(rawProvider as Eip1193Provider);
    const chain = await evmStep(`read the connected wallet chain for ${destination.networkName}`, () => provider.getNetwork());
    if (destination.chainId === undefined || Number(chain.chainId) !== destination.chainId) {
      try {
        await provider.send("wallet_switchEthereumChain", [{
          chainId: `0x${destination.chainId!.toString(16)}`,
        }]);
      } catch (error) {
        const message = error instanceof Error ? error.message : "The wallet rejected the network switch.";
        throw new Error(`Switch the connected EVM wallet to ${destination.networkName} to continue: ${message}`);
      }
      const switchedChain = await provider.getNetwork();
      if (Number(switchedChain.chainId) !== destination.chainId) {
        throw new Error(`The connected EVM wallet is not on ${destination.networkName}.`);
      }
      provider = new BrowserProvider(rawProvider as Eip1193Provider);
    }
    if (!connection.accounts[0]) {
      throw new Error("The connected EVM wallet has no active account.");
    }

    return { walletConfig, connection, provider };
  }

  async function bridgeStellarToEvm(
    amount: string,
    from: CordyBridgeSide,
    to: CordyBridgeSide,
    recipient: string,
    route: CordyBridgeRouteConfig,
  ): Promise<CordyBridgeResult> {
    const source = route[from];
    const destination = route[to];
    const stellarConfig = getCordyRuntimeConfig()?.stellarNetwork;
    if (!source || !destination || source.networkType !== "stellar" || destination.networkType !== "evm") {
      throw new Error("CCTP Stellar source requires a Stellar source and EVM destination.");
    }
    if (!isAddress(recipient)) throw new Error("The CCTP destination must be a valid EVM address.");
    if (source.domain === undefined || !source.tokenMessengerMinter || !source.tokenAddress ||
        destination.domain === undefined || !destination.messageTransmitter) {
      throw new Error("Configure Stellar tokenAddress/tokenMessengerMinter and EVM domain/messageTransmitter for CCTP.");
    }
    if (!stellarConfig?.sorobanRpcUrl) {
      throw new Error("Configure stellarNetwork.sorobanRpcUrl for Stellar CCTP.");
    }
    const destinationWallet = await getDestinationEvmWallet(destination);
    const mobileSelected = window.localStorage.getItem("cordy_minikit_stellar_wallet_source") === "walletconnect";
    const mobileWallet = mobileSelected ? await import("./useMobileWalletPairing") : undefined;
    const mobileAddress = mobileWallet?.getPairedStellarMobileAddress();
    if (mobileSelected && !mobileAddress) throw new Error("The paired Varial session is unavailable. Reopen the Non-EVM wallet panel and reconnect Varial Mobile.");
    const access = mobileSelected ? undefined : await requestAccess();
    const sourceAddress = mobileSelected ? mobileAddress : access?.address;
    if (!sourceAddress) throw new Error("No Stellar wallet account is available.");
    const network = mobileSelected ? undefined : await getNetworkDetails();
    const networkPassphrase = network?.networkPassphrase || stellarConfig.networkPassphrase;
    if (networkPassphrase !== stellarConfig.networkPassphrase) {
      throw new Error(`Stellar network mismatch. Expected ${stellarConfig.networkPassphrase}.`);
    }
    const server = new rpc.Server(stellarConfig.sorobanRpcUrl);
    const latestLedger = await server.getLatestLedger();
    const amountIn = parseUnits(amount, 7);
    const owner = new Address(sourceAddress).toScVal();
    const messenger = new Address(source.tokenMessengerMinter).toScVal();
    let approveHash: string;
    try {
      approveHash = await submitStellarSorobanTransaction(server, source.tokenAddress, "approve", [
        owner,
        messenger,
        nativeToScVal(amountIn, { type: "i128" }),
        nativeToScVal(latestLedger.sequence + 100_000, { type: "u32" }),
      ], networkPassphrase, sourceAddress, mobileSelected);
    } catch (error) {
      if (error instanceof StellarTransactionPendingError) {
        return { success: false, asset: source.assetSymbol, from, to, routeId: route.id, routeName: route.name, amount, status: "pending", transactionHash: error.transactionHash, error: error.message, errorDetail: error.message };
      }
      throw error;
    }
    const recoveryForBurn = (burnTransactionHash: string) => ({ burnTransactionHash, from, to, routeId: route.id, routeName: route.name, amount, recipient, asset: source.assetSymbol, fromNetwork: source.networkName, toNetwork: destination.networkName });
    let burnHash: string;
    try {
      burnHash = await submitStellarSorobanTransaction(server, source.tokenMessengerMinter, "deposit_for_burn", [
        owner,
        nativeToScVal(amountIn, { type: "i128" }),
        nativeToScVal(destination.domain, { type: "u32" }),
        evmAddressBytes32(recipient),
        new Address(source.tokenAddress).toScVal(),
        xdr.ScVal.scvBytes(Buffer.alloc(32)),
        nativeToScVal(0n, { type: "i128" }),
        nativeToScVal(2000, { type: "u32" }),
      ], networkPassphrase, sourceAddress, mobileSelected, (hash) => {
        try { saveStellarCctpRecoveryRecord(recoveryForBurn(hash)); } catch { /* Recovery storage may be unavailable in restricted browsers. */ }
        window.dispatchEvent(new CustomEvent("cordy:stellar-cctp-burn-submitted", { detail: { transactionHash: hash } }));
      }, (hash) => removeStellarCctpRecoveryRecord(hash));
    } catch (error) {
      if (error instanceof StellarTransactionPendingError) {
        const recovery = recoveryForBurn(error.transactionHash);
        try { saveStellarCctpRecoveryRecord(recovery); } catch { /* Recovery storage may be unavailable in restricted browsers. */ }
        return { success: false, ...recovery, status: "pending", transactionHash: error.transactionHash, error: error.message, errorDetail: error.message };
      }
      throw error;
    }
    const recovery = recoveryForBurn(burnHash);
    try { saveStellarCctpRecoveryRecord(recovery); } catch { /* Recovery storage may be unavailable in restricted browsers. */ }
    try {
      const result = await finishStellarToEvm(burnHash, source, destination, destinationWallet);
      removeStellarCctpRecoveryRecord(burnHash);
      return {
      success: true,
      asset: source.assetSymbol,
      from,
      to,
      fromNetwork: source.networkName,
      toNetwork: destination.networkName,
      routeId: route.id,
      routeName: route.name,
      amount,
      transactionHash: result.hash,
      status: "submitted",
      approvalTransactionHash: approveHash,
      burnTransactionHash: burnHash,
      ...(result.alreadyReceived ? { warning: "This CCTP message was already received on the destination; no additional mint was submitted." } : {}),
      };
    } catch (error) {
      const errorDetail = error instanceof Error ? error.message : String(error);
      if (error instanceof CctpMintPendingError) {
        return { success: false, ...recovery, status: "pending", transactionHash: error.mintTransactionHash, error: errorDetail, errorDetail };
      }
      return { success: false, ...recovery, status: "burned", error: `The Stellar burn succeeded (${burnHash}), but destination minting did not finish: ${errorDetail}`, errorDetail };
    }
}

async function bridgeSolanaToEvm(
  amount: string,
  from: CordyBridgeSide,
  to: CordyBridgeSide,
  recipient: string,
  route: CordyBridgeRouteConfig,
): Promise<CordyBridgeResult> {
  const source = route[from];
  const destination = route[to];
  if (source?.networkType !== "solana" || destination?.networkType !== "evm") {
    throw new Error("CCTP Solana source requires a Solana source and EVM destination.");
  }
  const cluster = source.cluster ?? getCordyRuntimeConfig()?.solanaNetwork?.cluster ?? "devnet";
  const rpcUrl = source.rpcUrl ?? getCordyRuntimeConfig()?.solanaNetwork?.rpcUrl ?? (
    cluster === "mainnet" ? "https://api.mainnet-beta.solana.com" :
      cluster === "testnet" ? "https://api.testnet.solana.com" : "https://api.devnet.solana.com"
  );
  if (!source.tokenAddress || source.domain !== 5 || !source.tokenMessengerMinter || !destination.messageTransmitter || destination.domain === undefined) {
    throw new Error("Configure the Solana USDC mint, CCTP V2 program, source domain, and EVM destination transmitter.");
  }
  if (!isAddress(recipient)) throw new Error("The CCTP destination must be a valid EVM address.");
  const destinationWallet = await getDestinationEvmWallet(destination);
  const amountIn = parseUnits(amount, 6);
  const recoveryForBurn = (burnTransactionHash: string) => ({
    burnTransactionHash,
    from,
    to,
    routeId: route.id,
    routeName: route.name,
    amount,
    recipient,
    asset: source.assetSymbol,
    fromNetwork: source.networkName,
    toNetwork: destination.networkName,
  } satisfies StellarCctpRecoveryRecord);
  let submittedBurnHash: string | undefined;
  let burnHash: string;
  try {
    burnHash = await solanaCctpBurn({
      amount: amountIn,
      mint: source.tokenAddress,
      destinationDomain: destination.domain,
      evmRecipient: recipient,
      cluster,
      rpcUrl,
      onSubmitted: (hash) => {
        submittedBurnHash = hash;
        try { saveStellarCctpRecoveryRecord(recoveryForBurn(hash)); } catch { /* Recovery storage may be unavailable in restricted browsers. */ }
      },
    });
  } catch (error) {
    if (!submittedBurnHash) throw error;
    const errorDetail = error instanceof Error ? error.message : String(error);
    const recovery = recoveryForBurn(submittedBurnHash);
    return { success: false, ...recovery, status: "burned", error: `The Solana burn was submitted (${submittedBurnHash}), but confirmation did not finish: ${errorDetail}`, errorDetail };
  }
  const recovery = recoveryForBurn(burnHash);
  try { saveStellarCctpRecoveryRecord(recovery); } catch { /* Recovery storage may be unavailable in restricted browsers. */ }
  try {
    const result = await finishStellarToEvm(burnHash, source, destination, destinationWallet);
    removeStellarCctpRecoveryRecord(burnHash);
    return {
      success: true,
      asset: source.assetSymbol,
      from,
      to,
      routeId: route.id,
      routeName: route.name,
      amount,
      fromNetwork: source.networkName,
      toNetwork: destination.networkName,
      burnTransactionHash: burnHash,
      transactionHash: result.hash,
      status: "submitted",
      ...(result.alreadyReceived ? { warning: "This CCTP message was already received on the destination; no additional mint was submitted." } : {}),
    };
  } catch (error) {
    const errorDetail = error instanceof Error ? error.message : String(error);
    return {
      success: false,
      ...recovery,
      status: "burned",
      error: `The Solana burn succeeded (${burnHash}), but destination minting did not finish: ${errorDetail}`,
      errorDetail,
    };
  }
}

async function finishStellarToEvm(burnHash: string, source: CordyBridgeNetworkConfig, destination: CordyBridgeNetworkConfig, destinationWallet: Awaited<ReturnType<typeof getDestinationEvmWallet>>) {
  if (source.domain === undefined || !destination.messageTransmitter) throw new Error("The saved CCTP route is missing its source domain or destination transmitter.");
  if (activeCctpMints.has(burnHash)) throw new CctpMintPendingError(burnHash);
  activeCctpMints.add(burnHash);
  const lockKey = `${STELLAR_CCTP_RECOVERY_KEY}:mint:${burnHash}`;
  let mintTransactionHash: string | undefined;
  let lockWritten = false;
  let transmitter: Contract | undefined;
  let nonce: string | undefined;
  try {
    const isTestnet = /testnet|devnet|sepolia/i.test(source.networkName);
    const attestation = await waitForCctpAttestation(source.domain, burnHash, isTestnet, source.networkType === "solana" ? 360 : 60);
    const signer = await destinationWallet.provider.getSigner(destinationWallet.connection.accounts[0]);
    transmitter = new Contract(destination.messageTransmitter, MESSAGE_TRANSMITTER_ABI, signer);
    if (!/^0x[\da-fA-F]{88,}$/.test(attestation.message)) throw new Error("Circle returned a malformed CCTP message; its nonce cannot be checked.");
    nonce = `0x${attestation.message.slice(2 + 24, 2 + 24 + 64)}`;
    if (await transmitter.usedNonces(nonce)) {
      try { window.localStorage.removeItem(lockKey); } catch { /* The on-chain nonce is authoritative. */ }
      return { alreadyReceived: true as const };
    }

    let previousLock: { expiresAt?: number; mintTransactionHash?: string } | undefined;
    try {
      const rawLock = window.localStorage.getItem(lockKey);
      previousLock = rawLock ? JSON.parse(rawLock) as typeof previousLock : undefined;
    } catch { /* Ignore malformed or inaccessible lock data and continue with the nonce check. */ }
    if (previousLock?.expiresAt && previousLock.expiresAt > Date.now()) {
      throw new CctpMintPendingError(burnHash, previousLock.mintTransactionHash);
    }

    const lock = { burnTransactionHash: burnHash, expiresAt: Date.now() + CCTP_MINT_LOCK_TTL_MS };
    try {
      window.localStorage.setItem(lockKey, JSON.stringify(lock));
      lockWritten = true;
    } catch { /* In-memory guard still protects retries in this tab. */ }

    const startBlock = await signer.provider!.getBlockNumber();
    const mintTransaction = await transmitter.receiveMessage(attestation.message, attestation.attestation);
    mintTransactionHash = mintTransaction.hash;
    const extendedLock = { ...lock, mintTransactionHash, expiresAt: Date.now() + CCTP_MINT_LOCK_TTL_MS };
    try {
      window.localStorage.setItem(lockKey, JSON.stringify(extendedLock));
      const recovery = readStellarCctpRecoveryMap()[burnHash];
      if (recovery) saveStellarCctpRecoveryRecord({ ...recovery, mintTransactionHash });
    } catch { /* Keep the persistent pre-submit lock if storage becomes unavailable. */ }

    let receipt: TransactionReceipt | null;
    try {
      receipt = await waitForReplaceableEvmTransaction(mintTransaction, startBlock);
    } catch (error) {
      if (error instanceof EvmTransactionCancelledError) {
        try { window.localStorage.removeItem(lockKey); } catch { /* A cancelled tx cannot consume this CCTP nonce. */ }
        lockWritten = false;
        const recovery = readStellarCctpRecoveryMap()[burnHash];
        if (recovery) {
          const { mintTransactionHash: _ignored, ...withoutMintHash } = recovery;
          try { saveStellarCctpRecoveryRecord(withoutMintHash); } catch { /* Keep the burn record for another resume attempt. */ }
        }
        mintTransactionHash = undefined;
      }
      throw error;
    }
    if (receipt?.hash) {
      mintTransactionHash = receipt.hash;
      try {
        const lock = { burnTransactionHash: burnHash, mintTransactionHash, expiresAt: Date.now() + CCTP_MINT_LOCK_TTL_MS };
        window.localStorage.setItem(lockKey, JSON.stringify(lock));
        const recovery = readStellarCctpRecoveryMap()[burnHash];
        if (recovery) saveStellarCctpRecoveryRecord({ ...recovery, mintTransactionHash });
      } catch { /* The receipt hash is still returned to the caller below. */ }
    }
    if (!receipt || receipt.status !== 1) throw new Error("EVM CCTP mint transaction failed.");
    try { window.localStorage.removeItem(lockKey); } catch { /* Nonce check protects the next retry. */ }
    return { hash: receipt.hash || mintTransactionHash };
  } catch (error) {
    if (lockWritten && !mintTransactionHash) {
      try { window.localStorage.removeItem(lockKey); } catch { /* Ignore lock cleanup failures. */ }
    } else if (lockWritten && mintTransactionHash) {
      try {
        const receipt = await destinationWallet.provider.getTransactionReceipt(mintTransactionHash);
        if (receipt && (receipt.status === 0 || (transmitter && nonce && await transmitter.usedNonces(nonce)))) {
          window.localStorage.removeItem(lockKey);
        }
      } catch { /* Keep the lock while transaction outcome remains unknown. */ }
    }
    throw error;
  } finally {
    activeCctpMints.delete(burnHash);
  }
}

export async function cctpResumeStellarToEvm(burnHash: string, route: CordyBridgeRouteConfig, from: CordyBridgeSide, to: CordyBridgeSide): Promise<{ transactionHash?: string; alreadyReceived?: boolean }> {
  const source = route[from];
  const destination = route[to];
  if (!source || (source.networkType !== "stellar" && source.networkType !== "solana") || !destination || destination.networkType !== "evm") {
    throw new Error("Recovery requires a non-EVM-to-EVM CCTP route.");
  }
  if (!destination.messageTransmitter) throw new Error("The destination CCTP message transmitter is not configured.");
  const wallet = await getDestinationEvmWallet(destination);
  const result = await finishStellarToEvm(burnHash, source, destination, wallet);
  return { transactionHash: result.hash, alreadyReceived: result.alreadyReceived };
}

export async function cctpResumeEvmToSolana(burnHash: string, route: CordyBridgeRouteConfig, from: CordyBridgeSide, to: CordyBridgeSide, recipient: string): Promise<string> {
  const source = route[from];
  const destination = route[to];
  if (!source || source.networkType !== "evm" || source.domain === undefined || !destination || destination.networkType !== "solana" || !destination.tokenAddress || !destination.cluster) {
    throw new Error("Recovery requires an EVM-to-Solana CCTP route.");
  }
  const isTestnet = /testnet|devnet|sepolia/i.test(source.networkName);
  const attestation = await waitForCctpAttestation(source.domain, burnHash, isTestnet, 360);
  const cluster = destination.cluster;
  const rpcUrl = destination.rpcUrl ?? getCordyRuntimeConfig()?.solanaNetwork?.rpcUrl ?? (
    cluster === "mainnet" ? "https://api.mainnet-beta.solana.com" :
      cluster === "testnet" ? "https://api.testnet.solana.com" : "https://api.devnet.solana.com"
  );
  return solanaCctpReceive({
    message: attestation.message,
    attestation: attestation.attestation,
    mint: destination.tokenAddress,
    recipient,
    remoteDomain: source.domain,
    cluster,
    rpcUrl,
  });
}

export async function cctpBridge(
  amount: string,
  from: CordyBridgeSide,
  to: CordyBridgeSide,
  recipient: string,
  route: CordyBridgeRouteConfig,
): Promise<CordyBridgeResult> {
  const source = route[from];
  const destination = route[to];
  if (!source || !destination) throw new Error("CCTP route source and destination are required.");
  if (source.networkType === "stellar") return bridgeStellarToEvm(amount, from, to, recipient, route);
  if (source.networkType === "solana") return bridgeSolanaToEvm(amount, from, to, recipient, route);
  if (source.networkType !== "evm" || source.chainId === undefined || source.domain === undefined || !source.tokenAddress || !source.tokenMessenger) {
    throw new Error("Configure the CCTP EVM source with chainId, domain, tokenAddress, and tokenMessenger.");
  }
  if (destination.networkType === "evm" && (destination.domain === undefined || !isAddress(destination.tokenAddress || ""))) {
    throw new Error("Configure the CCTP EVM destination with domain and a valid tokenAddress.");
  }
  if (destination.networkType === "stellar" && !destination.cctpForwarder) {
    throw new Error("Configure the Stellar CctpForwarder contract for EVM-to-Stellar CCTP.");
  }
  if (destination.networkType === "solana" && (!destination.tokenAddress || destination.domain !== 5 || !destination.cluster)) {
    throw new Error("Configure the destination Solana cluster, USDC mint, and CCTP domain 5.");
  }
  if (destination.networkType === "solana") validateSolanaCctpWallet(destination.cluster!);

  const walletConfig = getActiveWagmiConfig();
  const current = walletConfig.state.current;
  const connection = current ? walletConfig.state.connections.get(current) : undefined;
  if (!connection) throw new Error("No EVM wallet is currently connected.");
  const rawProvider = await connection.connector.getProvider();
  let provider = new BrowserProvider(rawProvider as Eip1193Provider);
  let chain = await evmStep(`read the connected wallet chain for ${source.networkName}`, () => provider.getNetwork());
  if (Number(chain.chainId) !== source.chainId) {
    await evmStep(`switch the connected wallet to ${source.networkName}`, () => provider.send("wallet_switchEthereumChain", [{
      chainId: `0x${source.chainId!.toString(16)}`,
    }]));
    provider = new BrowserProvider(rawProvider as Eip1193Provider);
    chain = await evmStep(`verify the connected wallet is on ${source.networkName}`, () => provider.getNetwork());
    if (Number(chain.chainId) !== source.chainId) {
      throw new Error(`The connected EVM wallet is not on ${source.networkName}.`);
    }
  }

  const signer = await evmStep("access the connected EVM signer", () => provider.getSigner(connection.accounts[0]));
  const sender = await evmStep("read the connected EVM account", () => signer.getAddress());
  const token = new Contract(source.tokenAddress, CCTP_TOKEN_ABI, signer);
  const messenger = new Contract(source.tokenMessenger, CCTP_MESSENGER_ABI, signer);
  const decimalsValue = await evmStep(`read ${source.assetSymbol} decimals`, () => token.decimals());
  const decimals = Number(requireEvmValue(decimalsValue, `read ${source.assetSymbol} decimals`));
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) throw new Error("The CCTP token returned invalid decimals.");
  const amountIn = parseUnits(amount, decimals);
  const balance = requireEvmValue(
    await evmStep(`read ${source.assetSymbol} balance`, () => token.balanceOf(sender)),
    `read ${source.assetSymbol} balance`,
  );
  if (BigInt(balance.toString()) < amountIn) {
    throw new Error(`Insufficient ${source.assetSymbol} balance for CCTP.`);
  }
  const allowanceValue = requireEvmValue(
    await evmStep(`read ${source.assetSymbol} allowance`, () => token.allowance(sender, source.tokenMessenger)),
    `read ${source.assetSymbol} allowance`,
  );
  const allowance = BigInt(allowanceValue.toString());
  let approvalTransactionHash: string | undefined;
  if (allowance < amountIn) {
    const approvalStartBlock = await signer.provider.getBlockNumber();
    const approval = await evmStep(`submit ${source.assetSymbol} approval`, () => token.approve(source.tokenMessenger, amountIn));
    const receipt = await evmStep<TransactionReceipt | null>(
      "wait for the EVM approval receipt",
      () => waitForReplaceableEvmTransaction(approval, approvalStartBlock),
    );
    if (!receipt || receipt.status !== 1) throw new Error("CCTP token approval failed.");
    approvalTransactionHash = receipt.hash || approval.hash;
  }

  let transaction;
  const destinationDomain = requireCctpArgument(destination.domain, "destination domain");
  const maxFee = 0n;
  const minFinalityThreshold = 2000;
  const burnStartBlock = await signer.provider.getBlockNumber();
  if (destination.networkType === "stellar") {
    const forwarder = stellarContractToBytes32(destination.cctpForwarder!);
    const hookData = buildForwarderHook(recipient);
    transaction = await evmStep("submit the EVM-to-Stellar CCTP burn", () => messenger.depositForBurnWithHook(
      amountIn,
      destinationDomain,
      forwarder,
      source.tokenAddress,
      EMPTY_DESTINATION_CALLER,
      maxFee,
      minFinalityThreshold,
      hookData,
    ));
  } else if (destination.networkType === "solana") {
    let solanaRecipient: PublicKey;
    try { solanaRecipient = new PublicKey(recipient); } catch { throw new Error("The CCTP destination must be a valid Solana address."); }
    const solanaMint = new PublicKey(destination.tokenAddress!);
    const mintRecipient = await getAssociatedTokenAddress(
      solanaMint,
      solanaRecipient,
      false,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID,
    );
    transaction = await evmStep("submit the EVM-to-Solana CCTP burn", () => messenger.depositForBurn(
      amountIn,
      destinationDomain,
      `0x${mintRecipient.toBuffer().toString("hex")}`,
      source.tokenAddress,
      EMPTY_DESTINATION_CALLER,
      maxFee,
      minFinalityThreshold,
    ));
  } else {
    const mintRecipient = toBytes32(recipient);
    transaction = await evmStep("submit the EVM CCTP burn", () => messenger.depositForBurn(
      amountIn,
      destinationDomain,
      mintRecipient,
      source.tokenAddress,
      EMPTY_DESTINATION_CALLER,
      maxFee,
      minFinalityThreshold,
    ));
  }
  const receipt = await evmStep<TransactionReceipt | null>(
    "wait for the EVM burn receipt",
    () => waitForReplaceableEvmTransaction(transaction, burnStartBlock),
  );
  if (!receipt || receipt.status !== 1) throw new Error("CCTP burn transaction failed.");
  if (destination.networkType === "solana") {
    const burnHash = receipt.hash || transaction.hash;
    const recovery = {
      burnTransactionHash: burnHash,
      from,
      to,
      routeId: route.id,
      routeName: route.name,
      amount,
      recipient,
      asset: source.assetSymbol,
      fromNetwork: source.networkName,
      toNetwork: destination.networkName,
    } satisfies StellarCctpRecoveryRecord;
    try { saveStellarCctpRecoveryRecord(recovery); } catch { /* Recovery storage may be unavailable in restricted browsers. */ }
    let mintHash: string;
    try {
      mintHash = await cctpResumeEvmToSolana(burnHash, route, from, to, recipient);
    } catch (error) {
      const errorDetail = error instanceof Error ? error.message : String(error);
      return { success: false, ...recovery, status: "burned", error: `The EVM burn succeeded (${burnHash}), but the Solana mint did not finish: ${errorDetail}`, errorDetail };
    }
    removeStellarCctpRecoveryRecord(burnHash);
    return {
      success: true,
      asset: source.assetSymbol,
      from,
      to,
      fromNetwork: source.networkName,
      toNetwork: destination.networkName,
      routeId: route.id,
      routeName: route.name,
      amount,
      ...(approvalTransactionHash ? { approvalTransactionHash } : {}),
      burnTransactionHash: burnHash,
      transactionHash: mintHash,
      status: "submitted",
    };
  }
  return {
    success: true,
    asset: source.assetSymbol,
    from,
    to,
    fromNetwork: source.networkName,
    toNetwork: destination.networkName,
    routeId: route.id,
    routeName: route.name,
    amount,
    ...(approvalTransactionHash ? { approvalTransactionHash } : {}),
    transactionHash: receipt.hash || transaction.hash,
    status: "pending",
  };
}
