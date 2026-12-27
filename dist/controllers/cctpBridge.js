import { BrowserProvider, Contract, formatUnits, isAddress, isError, JsonRpcProvider, parseUnits } from "ethers";
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID, getAssociatedTokenAddress } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import { Address, Contract as StellarContract, nativeToScVal, rpc, scValToNative, StrKey, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import { getNetworkDetails, requestAccess, signTransaction as freighterSignTransaction } from "@stellar/varial-sdk";
import { getActiveConsWallet, getActiveSolanaAddress, getConfiguredEvmAssets, getCordyRuntimeConfig, isCordyWalletEnabled } from "../client/runtimeConfig";
import { cordy_fetchBridgeVaultRecords, cordy_findBridgeVaultRecord, cordy_prepareBridgeVault, cordy_removeBridgeVaultRecord, cordy_storeBridgeVaultRecord } from "../client/bridgeVaultApi";
import { getActiveWagmiConfig } from "../config/walletConfig";
import { trackEvmTransactionWithPulsar } from "./pulsarEvmTracker";
import { recordStellarTransactionInHistory } from "./pulsarTxHistory";
import { TransactionStatus } from "@tuwaio/pulsar-core";
import { preflightSolanaCctpDestination, solanaCctpBurn, solanaCctpBurnFailed, solanaCctpReceive, validateSolanaCctpWallet } from "./solanaCctp";
export async function disconnectCctpEvmWallets() {
    const walletConfig = getActiveWagmiConfig();
    const connections = Array.from(walletConfig.state.connections.values());
    if (connections.length === 0)
        return;
    let disconnect;
    try {
        ({ disconnect } = await import("wagmi/actions"));
    }
    catch {
        return;
    }
    for (const connection of connections) {
        try {
            await disconnect(walletConfig, { connector: connection.connector });
        }
        catch {
            // Preserve the bridge result if wallet cleanup fails.
        }
    }
}
async function evmStep(step, action) {
    try {
        return await action();
    }
    catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        throw new Error(`Could not ${step}. Check your wallet network and RPC access. ${detail}`);
    }
}
function requireEvmValue(value, step) {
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
const stellarCctpRecoveryMemory = {};
const CCTP_MINT_LOCK_PREFIX = "cordy_minikit_stellar_cctp_mint";
const STELLAR_CONFIRMATION_POLL_INTERVAL_MS = 2000;
const STELLAR_CONFIRMATION_MAX_POLLS = 60;
const CCTP_MINT_LOCK_TTL_MS = 15 * 60 * 1000;
const activeCctpMints = new Set();
const activeStellarCctpForwards = new Set();
function getRecoveryWalletAddress(source, destination, sourceWalletAddress, recipient) {
    const connected = getActiveConsWallet();
    if (connected && (connected.chain === source.networkType || connected.chain === destination.networkType) && connected.chain !== "evm") {
        return connected.address;
    }
    if (destination.networkType !== "evm" && recipient)
        return recipient;
    if (source.networkType === "solana")
        return getActiveSolanaAddress() ?? sourceWalletAddress;
    return sourceWalletAddress;
}
async function saveBridgeVaultRecord(recovery, route) {
    const source = route[recovery.from];
    const destination = route[recovery.to];
    if (!source || !destination)
        return undefined;
    const record = {
        ...(recovery.ownerAddress ? { ownerAddress: recovery.ownerAddress } : {}),
        burnTransactionHash: recovery.burnTransactionHash,
        from: recovery.from,
        to: recovery.to,
        routeId: recovery.routeId,
        ...(recovery.routeName ? { routeName: recovery.routeName } : {}),
        amount: recovery.amount ?? "",
        recipient: recovery.recipient ?? "",
        asset: recovery.asset ?? source.assetSymbol,
        fromNetwork: recovery.fromNetwork ?? source.networkName,
        toNetwork: recovery.toNetwork ?? destination.networkName,
        fromNetworkType: source.networkType,
        toNetworkType: destination.networkType,
        status: "pending",
        ...(recovery.mintTransactionHash ? { mintTransactionHash: recovery.mintTransactionHash } : {}),
    };
    try {
        await cordy_storeBridgeVaultRecord(record);
        return undefined;
    }
    catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}
async function removeBridgeVaultRecord(burnHash) {
    try {
        await cordy_removeBridgeVaultRecord(burnHash);
    }
    catch { /* The on-chain result remains authoritative. */ }
}
function readStellarCctpRecoveryMap() {
    return stellarCctpRecoveryMemory;
}
export function getStellarCctpRecoveryRecords() {
    return Object.values(readStellarCctpRecoveryMap())
        .filter((record) => Boolean(record?.burnTransactionHash && record?.routeId))
        .reverse();
}
function saveStellarCctpRecoveryRecord(record) {
    // Durable recovery records are stored by cordy_storeBridgeVaultRecord using
    // AES-GCM. Keep only this tab's working copy here.
    stellarCctpRecoveryMemory[record.burnTransactionHash] = record;
}
export function removeStellarCctpRecoveryRecord(burnHash) {
    delete stellarCctpRecoveryMemory[burnHash];
}
class CctpMintPendingError extends Error {
    constructor(burnTransactionHash, mintTransactionHash) {
        super(`Destination mint recovery for burn ${burnTransactionHash} is already in progress. Check the pending wallet transaction before retrying.`);
        this.burnTransactionHash = burnTransactionHash;
        this.mintTransactionHash = mintTransactionHash;
        this.name = "CctpMintPendingError";
    }
}
class EvmTransactionCancelledError extends Error {
    constructor(replacementHash) {
        super("The wallet cancelled the EVM transaction by replacing it with a cancellation transaction.");
        this.replacementHash = replacementHash;
        this.name = "EvmTransactionCancelledError";
    }
}
async function waitForReplaceableEvmTransaction(transaction, startBlock) {
    try {
        return await transaction.replaceableTransaction(startBlock).wait();
    }
    catch (error) {
        if (!isError(error, "TRANSACTION_REPLACED"))
            throw error;
        if (error.cancelled)
            throw new EvmTransactionCancelledError(error.receipt?.hash);
        return error.receipt;
    }
}
class StellarTransactionPendingError extends Error {
    constructor(transactionHash, detail) {
        super(detail
            ? `Stellar transaction ${transactionHash} was submitted, but confirmation could not be checked: ${detail}`
            : `Stellar transaction ${transactionHash} was submitted but is still unconfirmed after ${STELLAR_CONFIRMATION_MAX_POLLS * STELLAR_CONFIRMATION_POLL_INTERVAL_MS / 1000} seconds.`);
        this.transactionHash = transactionHash;
        this.name = "StellarTransactionPendingError";
    }
}
async function getConnectedEvmProvider(connection) {
    const connector = connection.connector;
    if (typeof connector.getProvider === "function") {
        return await connector.getProvider();
    }
    const injectedProvider = window.ethereum;
    if (injectedProvider)
        return injectedProvider;
    throw new Error("The connected EVM wallet provider is unavailable. Reconnect the destination wallet and resume the bridge.");
}
function toBytes32(value) {
    if (!isAddress(value))
        throw new Error("CCTP EVM recipients must be valid EVM addresses.");
    return `0x${value.slice(2).padStart(64, "0")}`;
}
function stellarContractToBytes32(value) {
    if (!StrKey.isValidContract(value)) {
        throw new Error("CCTP Stellar recipients require a valid CctpForwarder contract address.");
    }
    return `0x${Buffer.from(StrKey.decodeContract(value)).toString("hex")}`;
}
function buildForwarderHook(recipient) {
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
function requireCctpArgument(value, name) {
    if (value === "" || value === null || value === undefined) {
        throw new Error(`CCTP ${name} is missing.`);
    }
    return value;
}
function evmAddressBytes32(value) {
    if (!isAddress(value))
        throw new Error("CCTP EVM recipients must be valid EVM addresses.");
    return xdr.ScVal.scvBytes(Buffer.from(value.slice(2).padStart(64, "0"), "hex"));
}
async function submitStellarSorobanTransaction(server, contractId, method, args, networkPassphrase, sourceAddress, mobileSelected, onSubmitted, onFailed) {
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
    let signedTxXdr;
    if (mobileSelected) {
        const { signWithPairedStellarMobileWallet } = await import("./useMobileWalletPairing");
        signedTxXdr = await signWithPairedStellarMobileWallet(prepared.toXDR(), networkPassphrase, sourceAddress);
    }
    else {
        const signed = await freighterSignTransaction(prepared.toXDR(), { networkPassphrase, address: sourceAddress });
        if (signed.error)
            throw new Error(signed.error.message || "Stellar wallet signing was rejected.");
        signedTxXdr = signed.signedTxXdr;
    }
    if (!signedTxXdr)
        throw new Error("Stellar wallet signing was rejected.");
    const result = await server.sendTransaction(TransactionBuilder.fromXDR(signedTxXdr, networkPassphrase));
    if (result.status === "ERROR")
        throw new Error(`Stellar transaction submission failed: ${JSON.stringify(result)}`);
    const stellarHistoryEntry = {
        hash: result.hash,
        from: sourceAddress,
        networkPassphrase,
        title: `Stellar ${method}`,
        type: method.toUpperCase(),
        status: "Pending",
    };
    recordStellarTransactionInHistory(stellarHistoryEntry);
    await onSubmitted?.(result.hash);
    let completed;
    try {
        completed = await server.getTransaction(result.hash);
        for (let poll = 0; completed.status === "NOT_FOUND" && poll < STELLAR_CONFIRMATION_MAX_POLLS; poll += 1) {
            await new Promise((resolve) => setTimeout(resolve, STELLAR_CONFIRMATION_POLL_INTERVAL_MS));
            completed = await server.getTransaction(result.hash);
        }
    }
    catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        throw new StellarTransactionPendingError(result.hash, detail);
    }
    if (completed.status === "NOT_FOUND")
        throw new StellarTransactionPendingError(result.hash);
    if (completed.status !== "SUCCESS") {
        recordStellarTransactionInHistory({ ...stellarHistoryEntry, status: TransactionStatus.Failed });
        await onFailed?.(result.hash);
        throw new Error(`Stellar transaction failed: ${JSON.stringify(completed)}`);
    }
    recordStellarTransactionInHistory({ ...stellarHistoryEntry, status: TransactionStatus.Success });
    return result.hash;
}
async function getCctpAttestation(sourceDomain, transactionHash, isTestnet) {
    const baseUrl = `${isTestnet ? "https://iris-api-sandbox.circle.com" : "https://iris-api.circle.com"}/v2/messages`;
    const response = await fetch(`${baseUrl}/${sourceDomain}?transactionHash=${encodeURIComponent(transactionHash)}`);
    if (response.status === 404)
        return undefined;
    if (!response.ok)
        throw new Error(`Circle attestation request failed with HTTP ${response.status}.`);
    const data = await response.json();
    const message = data.messages?.[0];
    if (message?.status === "complete" && message.message && message.attestation) {
        return { message: message.message, attestation: message.attestation };
    }
    return undefined;
}
export async function cctpIsStellarBurnFailed(transactionHash) {
    const sorobanRpcUrl = getCordyRuntimeConfig()?.stellarNetwork?.sorobanRpcUrl;
    if (!sorobanRpcUrl)
        throw new Error("Configure stellarNetwork.sorobanRpcUrl to verify the Stellar burn status.");
    const transaction = await new rpc.Server(sorobanRpcUrl).getTransaction(transactionHash);
    return transaction.status === "FAILED";
}
export async function cctpIsEvmBurnFailed(transactionHash, route, from) {
    const source = route[from];
    if (source?.networkType !== "evm" || source.chainId === undefined)
        return false;
    const rpcUrl = source.rpcUrl ?? getCordyRuntimeConfig()?.networks?.find((network) => network.chainId === source.chainId)?.rpcUrl;
    if (!rpcUrl)
        throw new Error(`Configure an RPC URL for ${source.networkName} to verify the EVM burn status.`);
    const provider = new JsonRpcProvider(rpcUrl);
    try {
        const network = await provider.getNetwork();
        if (Number(network.chainId) !== source.chainId) {
            throw new Error(`The configured RPC URL for ${source.networkName} returned chain ID ${network.chainId}, expected ${source.chainId}.`);
        }
        const receipt = await provider.getTransactionReceipt(transactionHash);
        return receipt?.status === 0;
    }
    finally {
        provider.destroy();
    }
}
export async function cctpIsSolanaBurnFailed(transactionHash, route, from) {
    const source = route[from];
    if (source?.networkType !== "solana")
        return false;
    const cluster = source.cluster ?? getCordyRuntimeConfig()?.solanaNetwork?.cluster ?? "devnet";
    const rpcUrl = source.rpcUrl ?? getCordyRuntimeConfig()?.solanaNetwork?.rpcUrl ?? (cluster === "mainnet" ? "https://api.mainnet-beta.solana.com" :
        cluster === "testnet" ? "https://api.testnet.solana.com" : "https://api.devnet.solana.com");
    return solanaCctpBurnFailed(transactionHash, rpcUrl);
}
/** Rebuild local recovery metadata from a Circle message after browser data was cleared. */
export async function cctpRecoverBurn(burnTransactionHash, route) {
    if (route.protocol !== "cctp")
        throw new Error("Burn recovery only supports configured CCTP routes.");
    if (!/^(0x)?[a-z\d]{32,128}$/i.test(burnTransactionHash))
        throw new Error("Enter a valid source-chain burn transaction hash or signature.");
    let queriedCircle = false;
    let circleNotReady = false;
    let pendingConfirmation;
    for (const from of ["internal", "external"]) {
        const to = from === "internal" ? "external" : "internal";
        const source = route[from];
        const destination = route[to];
        if (source.domain === undefined || destination.domain === undefined)
            continue;
        if (destination.networkType === "stellar" && source.networkType !== "evm")
            continue;
        const isTestnet = /testnet|devnet|sepolia/i.test(source.networkName);
        const baseUrl = `${isTestnet ? "https://iris-api-sandbox.circle.com" : "https://iris-api.circle.com"}/v2/messages`;
        queriedCircle = true;
        const response = await fetch(`${baseUrl}/${source.domain}?transactionHash=${encodeURIComponent(burnTransactionHash)}`);
        if (response.status === 404) {
            circleNotReady = true;
            continue;
        }
        if (!response.ok)
            throw new Error(`Circle recovery lookup failed with HTTP ${response.status}.`);
        const data = await response.json();
        const messages = data.messages ?? [];
        const circleMessage = messages.find((message) => typeof message.message === "string");
        if (!circleMessage?.message) {
            if (messages.some((message) => message.status === "failed")) {
                const error = "Circle reports that this CCTP transfer failed. Verify the source transaction on its blockchain explorer.";
                return {
                    success: false,
                    from,
                    to,
                    routeId: route.id,
                    routeName: route.name,
                    asset: source.assetSymbol,
                    fromNetwork: source.networkName,
                    toNetwork: destination.networkName,
                    burnTransactionHash,
                    status: "burned",
                    error,
                    errorDetail: error,
                };
            }
            if (messages.some((message) => message.status === "pending_confirmations" || message.status === "pending")) {
                pendingConfirmation = { from, to, source, destination };
            }
            circleNotReady = true;
            continue;
        }
        const rawMessage = circleMessage.message.replace(/^0x/, "");
        if (!/^[\da-f]+$/i.test(rawMessage) || rawMessage.length < 560 || rawMessage.length % 2 !== 0) {
            throw new Error("Circle returned a malformed CCTP message for this burn.");
        }
        const message = Buffer.from(rawMessage, "hex");
        const readDomain = (offset) => message.readUInt32BE(offset);
        if (readDomain(4) !== source.domain || readDomain(8) !== destination.domain) {
            throw new Error("This burn hash does not match the selected CCTP route direction.");
        }
        const mintRecipient = `0x${message.subarray(184, 216).toString("hex")}`;
        const rawAmount = BigInt(`0x${message.subarray(216, 248).toString("hex")}`);
        // EVM mint recipients are encoded directly in the CCTP message, so burn
        // recovery does not depend on the source bridge's auto-disconnected wallet.
        const recipient = destination.networkType === "evm"
            ? `0x${message.subarray(196, 216).toString("hex")}`
            : await getConnectedCctpDestinationAddress(destination);
        const sourceWalletBytes = message.subarray(248, 280);
        let ownerAddress;
        if (source.networkType === "evm")
            ownerAddress = `0x${sourceWalletBytes.subarray(12).toString("hex")}`;
        else if (source.networkType === "solana")
            ownerAddress = new PublicKey(sourceWalletBytes).toBase58();
        else
            ownerAddress = StrKey.encodeEd25519PublicKey(sourceWalletBytes);
        const recoveryOwnerAddress = getRecoveryWalletAddress(source, destination, ownerAddress, recipient);
        if (destination.networkType === "evm") {
            if (!isAddress(recipient) || mintRecipient.toLowerCase() !== toBytes32(recipient).toLowerCase()) {
                throw new Error("The entered EVM recipient does not match the recipient encoded in this CCTP burn.");
            }
        }
        else if (destination.networkType === "solana") {
            if (!destination.tokenAddress)
                throw new Error("The selected Solana route has no configured destination mint.");
            let owner;
            try {
                owner = new PublicKey(recipient);
            }
            catch {
                throw new Error("Enter the destination Solana wallet address used for this burn.");
            }
            const mint = new PublicKey(destination.tokenAddress);
            const tokenAccount = await getAssociatedTokenAddress(mint, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
            if (mintRecipient.toLowerCase() !== `0x${tokenAccount.toBuffer().toString("hex")}`.toLowerCase()) {
                throw new Error("The entered Solana wallet is not the recipient encoded in this CCTP burn.");
            }
        }
        else if (destination.networkType === "stellar") {
            if (!destination.cctpForwarder || mintRecipient.toLowerCase() !== stellarContractToBytes32(destination.cctpForwarder).toLowerCase()) {
                throw new Error("This CCTP burn was not addressed to the configured Stellar forwarder.");
            }
            if (!StrKey.isValidEd25519PublicKey(recipient) && !StrKey.isValidContract(recipient) && !StrKey.isValidMed25519PublicKey(recipient)) {
                throw new Error("Enter the destination Stellar address used for this burn.");
            }
            const hookData = message.subarray(148 + 228);
            if (hookData.length < 32)
                throw new Error("The CCTP burn does not contain the expected Stellar recipient hook.");
            const recipientLength = hookData.readUInt32BE(28);
            const hookRecipient = hookData.subarray(32, 32 + recipientLength).toString("utf8");
            if (hookRecipient !== recipient)
                throw new Error("The entered Stellar wallet is not the recipient encoded in this CCTP burn.");
        }
        const runtimeConfig = getCordyRuntimeConfig();
        // Circle encodes Stellar-origin USDC in the message's 6-decimal denomination.
        const amountDecimals = source.networkType === "stellar"
            ? 6
            : source.networkType === "solana"
                ? runtimeConfig?.solana?.find((asset) => asset.type === "spl" && asset.mint === source.tokenAddress && (!asset.cluster || asset.cluster === source.cluster))?.decimals
                : getConfiguredEvmAssets(runtimeConfig).find((asset) => asset.chainId === source.chainId && asset.contractAddress?.toLowerCase() === source.tokenAddress?.toLowerCase())?.decimals;
        const amount = amountDecimals === undefined ? "unknown" : formatUnits(rawAmount, amountDecimals);
        const existingRecord = await cordy_findBridgeVaultRecord(burnTransactionHash);
        const record = {
            ownerAddress: recoveryOwnerAddress,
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
            fromNetworkType: source.networkType,
            toNetworkType: destination.networkType,
            status: "pending",
            ...(existingRecord?.mintTransactionHash ? { mintTransactionHash: existingRecord.mintTransactionHash } : {}),
        };
        await cordy_storeBridgeVaultRecord(record);
        return {
            success: true,
            from,
            to,
            routeId: route.id,
            routeName: route.name,
            asset: source.assetSymbol,
            amount,
            recipient,
            ownerAddress: recoveryOwnerAddress,
            fromNetwork: source.networkName,
            toNetwork: destination.networkName,
            burnTransactionHash,
            status: "pending",
            warning: "The burn recipient was verified and its local recovery record was restored. Destination delivery still needs its normal claim or resume step.",
        };
    }
    if (pendingConfirmation) {
        const { from, to, source, destination } = pendingConfirmation;
        const error = `Circle found this CCTP burn on ${source.networkName} and is waiting for source-chain confirmations. This is not a confirmed burn failure; retry recovery after confirmations.`;
        return {
            success: false,
            from,
            to,
            routeId: route.id,
            routeName: route.name,
            asset: source.assetSymbol,
            fromNetwork: source.networkName,
            toNetwork: destination.networkName,
            burnTransactionHash,
            status: "pending",
            error,
            errorDetail: error,
        };
    }
    if (circleNotReady) {
        const error = "Circle has not indexed a CCTP message for this hash yet. Confirm the source transaction succeeded and that you entered its Deposit For Burn hash (not the approval hash), then retry shortly.";
        return {
            success: false,
            routeId: route.id,
            routeName: route.name,
            burnTransactionHash,
            status: "pending",
            error,
            errorDetail: error,
        };
    }
    if (!queriedCircle)
        throw new Error("The selected CCTP route must configure a source domain for at least one direction.");
    throw new Error("Circle did not return a CCTP message for this burn. Verify the transaction hash and selected route.");
}
async function getConnectedCctpDestinationAddress(destination) {
    if (!isCordyWalletEnabled(destination.networkType)) {
        throw new Error(`${destination.networkName} wallet support is disabled in the Cordy wallet configuration.`);
    }
    if (destination.networkType === "evm") {
        const walletConfig = getActiveWagmiConfig();
        const current = walletConfig.state.current;
        const connection = current ? walletConfig.state.connections.get(current) : undefined;
        const address = connection?.accounts[0];
        if (!address)
            throw new Error(`Connect the EVM wallet that received the burn on ${destination.networkName} before recovering it.`);
        return address;
    }
    if (destination.networkType === "solana") {
        const address = getActiveSolanaAddress();
        if (!address)
            throw new Error(`Connect the Solana wallet that received the burn on ${destination.networkName} before recovering it.`);
        return address;
    }
    const mobileSelected = window.localStorage.getItem("cordy_minikit_stellar_wallet_source") === "walletconnect";
    if (mobileSelected) {
        const mobileWallet = await import("./useMobileWalletPairing");
        const address = mobileWallet.getPairedStellarMobileAddress();
        if (address)
            return address;
        throw new Error(`Reconnect the Stellar wallet that received the burn on ${destination.networkName} before recovering it.`);
    }
    const access = await requestAccess();
    if (!access?.address)
        throw new Error(`Connect the Stellar wallet that received the burn on ${destination.networkName} before recovering it.`);
    return access.address;
}
async function waitForCctpAttestation(sourceDomain, transactionHash, isTestnet, maxAttempts = 60) {
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        const attestation = await getCctpAttestation(sourceDomain, transactionHash, isTestnet);
        if (attestation)
            return attestation;
        if (attempt < maxAttempts - 1)
            await new Promise((resolve) => setTimeout(resolve, 5000));
    }
    const timeoutMinutes = Math.round(maxAttempts * 5 / 60);
    throw new Error(`Circle attestation was not available within ${timeoutMinutes} minutes. The source burn remains recoverable with cordy.burn_recovery({ burnTransactionHash, routeId }).`);
}
async function getDestinationEvmWallet(destination) {
    const walletConfig = getActiveWagmiConfig();
    const current = walletConfig.state.current;
    const connection = current ? walletConfig.state.connections.get(current) : undefined;
    if (!connection) {
        throw new Error("Connect an EVM wallet on the destination network before starting this CCTP transfer.");
    }
    const rawProvider = await getConnectedEvmProvider(connection);
    let provider = new BrowserProvider(rawProvider);
    const chain = await evmStep(`read the connected wallet chain for ${destination.networkName}`, () => provider.getNetwork());
    if (destination.chainId === undefined || Number(chain.chainId) !== destination.chainId) {
        try {
            await rawProvider.request({
                method: "wallet_switchEthereumChain",
                params: [{ chainId: `0x${destination.chainId.toString(16)}` }],
            });
        }
        catch (error) {
            const message = error instanceof Error ? error.message : "The wallet rejected the network switch.";
            throw new Error(`Switch the connected EVM wallet to ${destination.networkName} to continue: ${message}`);
        }
        provider = new BrowserProvider(rawProvider);
        const switchedChain = await evmStep(`verify the connected wallet is on ${destination.networkName}`, () => provider.getNetwork());
        if (Number(switchedChain.chainId) !== destination.chainId) {
            throw new Error(`The connected EVM wallet is not on ${destination.networkName}.`);
        }
    }
    if (!connection.accounts[0]) {
        throw new Error("The connected EVM wallet has no active account.");
    }
    return { walletConfig, connection, provider };
}
async function bridgeStellarToEvm(amount, from, to, recipient, route) {
    const source = route[from];
    const destination = route[to];
    const stellarConfig = getCordyRuntimeConfig()?.stellarNetwork;
    if (!source || !destination || source.networkType !== "stellar" || destination.networkType !== "evm") {
        throw new Error("CCTP Stellar source requires a Stellar source and EVM destination.");
    }
    if (!isAddress(recipient))
        throw new Error("The CCTP destination must be a valid EVM address.");
    if (source.domain === undefined || !source.tokenMessengerMinter || !source.tokenAddress ||
        destination.domain === undefined || !destination.messageTransmitter) {
        throw new Error("Configure Stellar tokenAddress/tokenMessengerMinter and EVM domain/messageTransmitter for CCTP.");
    }
    if (!stellarConfig?.sorobanRpcUrl) {
        throw new Error("Configure stellarNetwork.sorobanRpcUrl for Stellar CCTP.");
    }
    const mobileSelected = window.localStorage.getItem("cordy_minikit_stellar_wallet_source") === "walletconnect";
    const mobileWallet = mobileSelected ? await import("./useMobileWalletPairing") : undefined;
    const mobileAddress = mobileWallet?.getPairedStellarMobileAddress();
    if (mobileSelected && !mobileAddress)
        throw new Error("The paired Varial session is unavailable. Reopen the Non-EVM wallet panel and reconnect Varial Mobile.");
    const access = mobileSelected ? undefined : await requestAccess();
    const sourceAddress = mobileSelected ? mobileAddress : access?.address;
    if (!sourceAddress)
        throw new Error("No Stellar wallet account is available.");
    const recoveryOwnerAddress = getRecoveryWalletAddress(source, destination, sourceAddress, recipient);
    await cordy_prepareBridgeVault(recoveryOwnerAddress);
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
    let approveHash;
    try {
        approveHash = await submitStellarSorobanTransaction(server, source.tokenAddress, "approve", [
            owner,
            messenger,
            nativeToScVal(amountIn, { type: "i128" }),
            nativeToScVal(latestLedger.sequence + 100000, { type: "u32" }),
        ], networkPassphrase, sourceAddress, mobileSelected);
    }
    catch (error) {
        if (error instanceof StellarTransactionPendingError) {
            return { success: false, asset: source.assetSymbol, from, to, routeId: route.id, routeName: route.name, amount, status: "pending", transactionHash: error.transactionHash, error: error.message, errorDetail: error.message };
        }
        throw error;
    }
    const recoveryForBurn = (burnTransactionHash) => ({ burnTransactionHash, from, to, routeId: route.id, routeName: route.name, amount, recipient, ownerAddress: recoveryOwnerAddress, asset: source.assetSymbol, fromNetwork: source.networkName, toNetwork: destination.networkName });
    let vaultError;
    let burnHash;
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
        ], networkPassphrase, sourceAddress, mobileSelected, async (hash) => {
            const recovery = recoveryForBurn(hash);
            try {
                saveStellarCctpRecoveryRecord(recovery);
            }
            catch { /* Recovery storage may be unavailable in restricted browsers. */ }
            vaultError = await saveBridgeVaultRecord(recovery, route);
            window.dispatchEvent(new CustomEvent("cordy:stellar-cctp-burn-submitted", { detail: { transactionHash: hash } }));
            // The source burn has been submitted. Disconnect the destination EVM
            // wallet even while Stellar confirmation is still pending.
            await disconnectCctpEvmWallets();
        }, async (hash) => {
            removeStellarCctpRecoveryRecord(hash);
            await removeBridgeVaultRecord(hash);
        });
    }
    catch (error) {
        if (error instanceof StellarTransactionPendingError) {
            const recovery = recoveryForBurn(error.transactionHash);
            try {
                saveStellarCctpRecoveryRecord(recovery);
            }
            catch { /* Recovery storage may be unavailable in restricted browsers. */ }
            vaultError = await saveBridgeVaultRecord(recovery, route) ?? vaultError;
            await disconnectCctpEvmWallets();
            return { success: false, ...recovery, status: "pending", transactionHash: error.transactionHash, error: error.message, errorDetail: error.message, ...(vaultError ? { warning: `The burn is pending, but its local recovery record could not be saved: ${vaultError}` } : {}) };
        }
        throw error;
    }
    const recovery = recoveryForBurn(burnHash);
    try {
        saveStellarCctpRecoveryRecord(recovery);
    }
    catch { /* Recovery storage may be unavailable in restricted browsers. */ }
    vaultError = await saveBridgeVaultRecord(recovery, route) ?? vaultError;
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
        ownerAddress: recoveryOwnerAddress,
        transactionHash: burnHash,
        status: "pending",
        approvalTransactionHash: approveHash,
        burnTransactionHash: burnHash,
        warning: [
            "The Stellar burn is confirmed and saved. The EVM mint has not been submitted yet; call cordy.burn_recovery() after Circle attestation is ready.",
            ...(vaultError ? [`The burn was confirmed, but its local recovery record could not be saved: ${vaultError}`] : []),
        ].join(" "),
    };
}
async function bridgeSolanaToEvm(amount, from, to, recipient, route) {
    const source = route[from];
    const destination = route[to];
    if (source?.networkType !== "solana" || destination?.networkType !== "evm") {
        throw new Error("CCTP Solana source requires a Solana source and EVM destination.");
    }
    const cluster = source.cluster ?? getCordyRuntimeConfig()?.solanaNetwork?.cluster ?? "devnet";
    const rpcUrl = source.rpcUrl ?? getCordyRuntimeConfig()?.solanaNetwork?.rpcUrl ?? (cluster === "mainnet" ? "https://api.mainnet-beta.solana.com" :
        cluster === "testnet" ? "https://api.testnet.solana.com" : "https://api.devnet.solana.com");
    if (!source.tokenAddress || source.domain !== 5 || !source.tokenMessengerMinter || !destination.messageTransmitter || destination.domain === undefined) {
        throw new Error("Configure the Solana USDC mint, CCTP V2 program, source domain, and EVM destination transmitter.");
    }
    if (!isAddress(recipient))
        throw new Error("The CCTP destination must be a valid EVM address.");
    const amountIn = parseUnits(amount, 6);
    const sourceWalletAddress = getActiveSolanaAddress();
    if (!sourceWalletAddress)
        throw new Error("Connect the source Solana wallet before starting the CCTP bridge.");
    const recoveryOwnerAddress = getRecoveryWalletAddress(source, destination, sourceWalletAddress, recipient);
    await cordy_prepareBridgeVault(recoveryOwnerAddress);
    const recoveryForBurn = (burnTransactionHash) => ({
        burnTransactionHash,
        from,
        to,
        routeId: route.id,
        routeName: route.name,
        amount,
        recipient,
        ownerAddress: recoveryOwnerAddress,
        asset: source.assetSymbol,
        fromNetwork: source.networkName,
        toNetwork: destination.networkName,
    });
    let submittedBurnHash;
    let submittedVaultError;
    let burnHash;
    try {
        burnHash = await solanaCctpBurn({
            amount: amountIn,
            mint: source.tokenAddress,
            destinationDomain: destination.domain,
            evmRecipient: recipient,
            cluster,
            rpcUrl,
            onSubmitted: async (hash) => {
                submittedBurnHash = hash;
                const recovery = recoveryForBurn(hash);
                try {
                    saveStellarCctpRecoveryRecord(recovery);
                }
                catch { /* Recovery storage may be unavailable in restricted browsers. */ }
                submittedVaultError = await saveBridgeVaultRecord(recovery, route);
                window.dispatchEvent(new CustomEvent("cordy:stellar-cctp-burn-submitted", { detail: { transactionHash: hash, ...(submittedVaultError ? { vaultError: submittedVaultError } : {}) } }));
                // The source burn has been submitted. Disconnect the destination EVM
                // wallet even while Solana confirmation is still pending.
                await disconnectCctpEvmWallets();
            },
        });
    }
    catch (error) {
        if (!submittedBurnHash)
            throw error;
        const errorDetail = error instanceof Error ? error.message : String(error);
        const recovery = recoveryForBurn(submittedBurnHash);
        if (/Solana CCTP transaction failed:/.test(errorDetail)) {
            removeStellarCctpRecoveryRecord(submittedBurnHash);
            await removeBridgeVaultRecord(submittedBurnHash);
            await disconnectCctpEvmWallets();
            return { success: false, ...recovery, transactionHash: submittedBurnHash, error: errorDetail, errorDetail };
        }
        await disconnectCctpEvmWallets();
        return {
            success: false,
            ...recovery,
            status: "pending",
            transactionHash: submittedBurnHash,
            error: `The Solana burn was submitted (${submittedBurnHash}), but confirmation is still unknown: ${errorDetail}`,
            errorDetail,
            ...(submittedVaultError ? { warning: `The submitted burn could not be saved to the local vault: ${submittedVaultError}` } : {}),
        };
    }
    const recovery = recoveryForBurn(burnHash);
    try {
        saveStellarCctpRecoveryRecord(recovery);
    }
    catch { /* Recovery storage may be unavailable in restricted browsers. */ }
    const vaultError = await saveBridgeVaultRecord(recovery, route);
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
        ownerAddress: recoveryOwnerAddress,
        burnTransactionHash: burnHash,
        transactionHash: burnHash,
        status: "pending",
        warning: [
            "The Solana burn is confirmed and saved. The EVM mint has not been submitted yet; call cordy.burn_recovery() after Circle attestation is ready.",
            ...(vaultError ? [`The burn was confirmed, but its local recovery record could not be saved: ${vaultError}`] : []),
        ].join(" "),
    };
}
async function finishCctpEvmMint(burnHash, source, destination, destinationWallet, preparedAttestation) {
    if (source.domain === undefined || !destination.messageTransmitter)
        throw new Error("The saved CCTP route is missing its source domain or destination transmitter.");
    if (activeCctpMints.has(burnHash))
        throw new CctpMintPendingError(burnHash);
    activeCctpMints.add(burnHash);
    const lockKey = `${CCTP_MINT_LOCK_PREFIX}:${burnHash}`;
    let mintTransactionHash;
    let lockWritten = false;
    let transmitter;
    let nonce;
    try {
        const isTestnet = /testnet|devnet|sepolia/i.test(source.networkName);
        const attestation = preparedAttestation ?? await waitForCctpAttestation(source.domain, burnHash, isTestnet, source.networkType === "solana" ? 360 : 60);
        const signer = await destinationWallet.provider.getSigner(destinationWallet.connection.accounts[0]);
        transmitter = new Contract(destination.messageTransmitter, MESSAGE_TRANSMITTER_ABI, signer);
        if (!/^0x[\da-fA-F]{88,}$/.test(attestation.message))
            throw new Error("Circle returned a malformed CCTP message; its nonce cannot be checked.");
        nonce = `0x${attestation.message.slice(2 + 24, 2 + 24 + 64)}`;
        if (await transmitter.usedNonces(nonce)) {
            try {
                window.localStorage.removeItem(lockKey);
            }
            catch { /* The on-chain nonce is authoritative. */ }
            return { alreadyReceived: true };
        }
        let previousLock;
        try {
            const rawLock = window.localStorage.getItem(lockKey);
            previousLock = rawLock ? JSON.parse(rawLock) : undefined;
        }
        catch { /* Ignore malformed or inaccessible lock data and continue with the nonce check. */ }
        if (previousLock?.mintTransactionHash) {
            let previousReceipt = null;
            try {
                previousReceipt = await destinationWallet.provider.getTransactionReceipt(previousLock.mintTransactionHash);
            }
            catch { /* An unavailable receipt cannot prove that the transaction is safe to retry. */ }
            if (previousReceipt?.status === 0) {
                try {
                    window.localStorage.removeItem(lockKey);
                }
                catch { /* The failed receipt is authoritative. */ }
                previousLock = undefined;
                const recovery = readStellarCctpRecoveryMap()[burnHash];
                if (recovery) {
                    const { mintTransactionHash: _ignored, ...withoutMintHash } = recovery;
                    try {
                        saveStellarCctpRecoveryRecord(withoutMintHash);
                    }
                    catch { /* Keep the burn record available for retry. */ }
                }
            }
            else {
                // A stored transaction hash remains locked after the time-based
                // pre-submit lock expires. Without a receipt or consumed CCTP nonce,
                // submitting another mint could race the original transaction.
                throw new CctpMintPendingError(burnHash, previousLock.mintTransactionHash);
            }
        }
        if (previousLock?.expiresAt && previousLock.expiresAt > Date.now()) {
            throw new CctpMintPendingError(burnHash, previousLock.mintTransactionHash);
        }
        const lock = { burnTransactionHash: burnHash, expiresAt: Date.now() + CCTP_MINT_LOCK_TTL_MS };
        try {
            window.localStorage.setItem(lockKey, JSON.stringify(lock));
            lockWritten = true;
        }
        catch { /* In-memory guard still protects retries in this tab. */ }
        const startBlock = await signer.provider.getBlockNumber();
        const mintTransaction = await transmitter.receiveMessage(attestation.message, attestation.attestation);
        mintTransactionHash = mintTransaction.hash;
        const extendedLock = { ...lock, mintTransactionHash, expiresAt: Date.now() + CCTP_MINT_LOCK_TTL_MS };
        try {
            window.localStorage.setItem(lockKey, JSON.stringify(extendedLock));
            const recovery = readStellarCctpRecoveryMap()[burnHash];
            if (recovery)
                saveStellarCctpRecoveryRecord({ ...recovery, mintTransactionHash });
        }
        catch { /* Keep the persistent pre-submit lock if storage becomes unavailable. */ }
        let receipt;
        try {
            receipt = await trackEvmTransactionWithPulsar({
                hash: mintTransaction.hash,
                chainId: destination.chainId,
                label: "EVM CCTP mint",
            });
        }
        catch (error) {
            if (error instanceof EvmTransactionCancelledError || (error instanceof Error && error.message.includes("was cancelled in the wallet"))) {
                try {
                    window.localStorage.removeItem(lockKey);
                }
                catch { /* A cancelled tx cannot consume this CCTP nonce. */ }
                lockWritten = false;
                const recovery = readStellarCctpRecoveryMap()[burnHash];
                if (recovery) {
                    const { mintTransactionHash: _ignored, ...withoutMintHash } = recovery;
                    try {
                        saveStellarCctpRecoveryRecord(withoutMintHash);
                    }
                    catch { /* Keep the burn record for another resume attempt. */ }
                }
                mintTransactionHash = undefined;
                throw error;
            }
            let receiptAfterError = null;
            try {
                receiptAfterError = await destinationWallet.provider.getTransactionReceipt(mintTransaction.hash);
            }
            catch { /* Keep the submitted hash when confirmation is unavailable. */ }
            if (receiptAfterError?.status === 0) {
                try {
                    window.localStorage.removeItem(lockKey);
                }
                catch { /* The reverted receipt is authoritative. */ }
                lockWritten = false;
                const recovery = readStellarCctpRecoveryMap()[burnHash];
                if (recovery) {
                    const { mintTransactionHash: _ignored, ...withoutMintHash } = recovery;
                    try {
                        saveStellarCctpRecoveryRecord(withoutMintHash);
                    }
                    catch { /* Keep the burn record available for retry. */ }
                }
                mintTransactionHash = undefined;
                throw error;
            }
            let nonceUsed = false;
            try {
                nonceUsed = Boolean(nonce && await transmitter.usedNonces(nonce));
            }
            catch { /* Keep the hash pending when nonce status cannot be checked. */ }
            if (nonceUsed) {
                try {
                    window.localStorage.removeItem(lockKey);
                }
                catch { /* The on-chain nonce is authoritative. */ }
                lockWritten = false;
                return { hash: mintTransaction.hash, alreadyReceived: true };
            }
            throw new CctpMintPendingError(burnHash, mintTransaction.hash);
        }
        if (receipt?.hash) {
            mintTransactionHash = receipt.hash;
            try {
                const lock = { burnTransactionHash: burnHash, mintTransactionHash, expiresAt: Date.now() + CCTP_MINT_LOCK_TTL_MS };
                window.localStorage.setItem(lockKey, JSON.stringify(lock));
                const recovery = readStellarCctpRecoveryMap()[burnHash];
                if (recovery)
                    saveStellarCctpRecoveryRecord({ ...recovery, mintTransactionHash });
            }
            catch { /* The receipt hash is still returned to the caller below. */ }
        }
        if (receipt.status !== "success")
            throw new Error("EVM CCTP mint transaction failed.");
        try {
            window.localStorage.removeItem(lockKey);
        }
        catch { /* Nonce check protects the next retry. */ }
        return { hash: receipt.hash || mintTransactionHash };
    }
    catch (error) {
        if (lockWritten && !mintTransactionHash) {
            try {
                window.localStorage.removeItem(lockKey);
            }
            catch { /* Ignore lock cleanup failures. */ }
        }
        else if (lockWritten && mintTransactionHash) {
            try {
                const receipt = await destinationWallet.provider.getTransactionReceipt(mintTransactionHash);
                if (receipt && (receipt.status === 0 || (transmitter && nonce && await transmitter.usedNonces(nonce)))) {
                    window.localStorage.removeItem(lockKey);
                }
            }
            catch { /* Keep the lock while transaction outcome remains unknown. */ }
        }
        throw error;
    }
    finally {
        activeCctpMints.delete(burnHash);
    }
}
export async function cctpResumeStellarToEvm(burnHash, route, from, to) {
    const source = route[from];
    const destination = route[to];
    if (!source || (source.networkType !== "stellar" && source.networkType !== "solana") || !destination || destination.networkType !== "evm") {
        throw new Error("Recovery requires a non-EVM-to-EVM CCTP route.");
    }
    if (!destination.messageTransmitter)
        throw new Error("The destination CCTP message transmitter is not configured.");
    const wallet = await getDestinationEvmWallet(destination);
    const result = await finishCctpEvmMint(burnHash, source, destination, wallet);
    return { transactionHash: result.hash, alreadyReceived: result.alreadyReceived };
}
export async function cctpIsAttestationReady(burnHash, route, from) {
    const source = route[from];
    if (!source || source.domain === undefined)
        return false;
    const isTestnet = /testnet|devnet|sepolia/i.test(source.networkName);
    return Boolean(await getCctpAttestation(source.domain, burnHash, isTestnet));
}
export async function cctpIsEvmToEvmAttestationReady(burnHash, route, from, to) {
    const source = route[from];
    const destination = route[to];
    if (!source || source.networkType !== "evm" || source.domain === undefined ||
        !destination || destination.networkType !== "evm" || destination.domain === undefined) {
        throw new Error("Attestation check requires an EVM-to-EVM CCTP route.");
    }
    const isTestnet = /testnet|devnet|sepolia/i.test(source.networkName);
    return Boolean(await getCctpAttestation(source.domain, burnHash, isTestnet));
}
export async function cctpResumeEvmToEvm(burnHash, route, from, to) {
    const source = route[from];
    const destination = route[to];
    if (!source || source.networkType !== "evm" || source.domain === undefined ||
        !destination || destination.networkType !== "evm" || destination.domain === undefined) {
        throw new Error("Recovery requires an EVM-to-EVM CCTP route.");
    }
    if (!destination.messageTransmitter)
        throw new Error("The destination CCTP message transmitter is not configured.");
    const isTestnet = /testnet|devnet|sepolia/i.test(source.networkName);
    const attestation = await getCctpAttestation(source.domain, burnHash, isTestnet);
    if (!attestation)
        return { attestationPending: true };
    const wallet = await getDestinationEvmWallet(destination);
    const result = await finishCctpEvmMint(burnHash, source, destination, wallet, attestation);
    return { transactionHash: result.hash, alreadyReceived: result.alreadyReceived };
}
export async function cctpIsStellarToEvmAttestationReady(burnHash, route, from, to) {
    const source = route[from];
    const destination = route[to];
    if (!source || (source.networkType !== "stellar" && source.networkType !== "solana") || source.domain === undefined || destination?.networkType !== "evm") {
        throw new Error("Attestation check requires a Stellar/Solana-to-EVM CCTP route.");
    }
    const isTestnet = /testnet|devnet|sepolia/i.test(source.networkName);
    return Boolean(await getCctpAttestation(source.domain, burnHash, isTestnet));
}
export async function cctpResumeEvmToSolana(burnHash, route, from, to, recipient) {
    const source = route[from];
    const destination = route[to];
    if (!source || source.networkType !== "evm" || source.domain === undefined || !destination || destination.networkType !== "solana" || !destination.tokenAddress || !destination.cluster) {
        throw new Error("Recovery requires an EVM-to-Solana CCTP route.");
    }
    const isTestnet = /testnet|devnet|sepolia/i.test(source.networkName);
    const attestation = await getCctpAttestation(source.domain, burnHash, isTestnet);
    if (!attestation)
        return {};
    const cluster = destination.cluster;
    const rpcUrl = destination.rpcUrl ?? getCordyRuntimeConfig()?.solanaNetwork?.rpcUrl ?? (cluster === "mainnet" ? "https://api.mainnet-beta.solana.com" :
        cluster === "testnet" ? "https://api.testnet.solana.com" : "https://api.devnet.solana.com");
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
export async function cctpResumeEvmToStellar(burnHash, route, from, to, record) {
    const source = route[from];
    const destination = route[to];
    if (!source || source.networkType !== "evm" || source.domain === undefined ||
        !destination || destination.networkType !== "stellar" ||
        destination.domain === undefined || !destination.cctpForwarder || !destination.messageTransmitter) {
        throw new Error("Recovery requires an EVM-to-Stellar CCTP route with a configured CCTP Forwarder and MessageTransmitter.");
    }
    if (activeStellarCctpForwards.has(burnHash.toLowerCase())) {
        return { transactionPending: true, transactionHash: record.mintTransactionHash };
    }
    activeStellarCctpForwards.add(burnHash.toLowerCase());
    try {
        const mobileSelected = window.localStorage.getItem("cordy_minikit_stellar_wallet_source") === "walletconnect";
        const stellarAddress = await getConnectedCctpDestinationAddress(destination);
        if (stellarAddress !== record.recipient) {
            throw new Error("Connect the Stellar wallet that matches the recipient encoded in this CCTP burn.");
        }
        const stellarConfig = getCordyRuntimeConfig()?.stellarNetwork;
        if (!stellarConfig?.sorobanRpcUrl)
            throw new Error("Configure stellarNetwork.sorobanRpcUrl for Stellar CCTP recovery.");
        const walletNetwork = mobileSelected ? undefined : await getNetworkDetails();
        const networkPassphrase = walletNetwork?.networkPassphrase || stellarConfig.networkPassphrase;
        if (networkPassphrase !== stellarConfig.networkPassphrase) {
            throw new Error(`Stellar network mismatch. Expected ${stellarConfig.networkPassphrase}.`);
        }
        const server = new rpc.Server(stellarConfig.sorobanRpcUrl);
        let submissionRecord = record;
        if (record.mintTransactionHash) {
            const previousTransaction = await server.getTransaction(record.mintTransactionHash);
            if (previousTransaction.status === "SUCCESS") {
                return { transactionHash: record.mintTransactionHash, alreadyReceived: true };
            }
            if (previousTransaction.status === "NOT_FOUND") {
                return { transactionHash: record.mintTransactionHash, transactionPending: true };
            }
            submissionRecord = { ...record, mintTransactionHash: undefined };
            saveStellarCctpRecoveryRecord(submissionRecord);
            await saveBridgeVaultRecord(submissionRecord, route);
        }
        const isTestnet = /testnet|devnet|sepolia/i.test(source.networkName);
        const attestation = await getCctpAttestation(source.domain, burnHash, isTestnet);
        if (!attestation)
            return { attestationPending: true };
        const messageHex = attestation.message.replace(/^0x/i, "");
        if (!/^[\da-f]+$/i.test(messageHex) || messageHex.length < 560 || messageHex.length % 2 !== 0) {
            throw new Error("Circle returned a malformed CCTP message for this burn.");
        }
        const message = Buffer.from(messageHex, "hex");
        const attestationHex = attestation.attestation.replace(/^0x/i, "");
        if (!/^[\da-f]+$/i.test(attestationHex) || attestationHex.length % 2 !== 0) {
            throw new Error("Circle returned a malformed CCTP attestation for this burn.");
        }
        if (message.readUInt32BE(4) !== source.domain || message.readUInt32BE(8) !== destination.domain) {
            throw new Error("Circle returned an attestation for a different CCTP route direction.");
        }
        const expectedForwarder = Buffer.from(stellarContractToBytes32(destination.cctpForwarder).slice(2), "hex");
        if (!message.subarray(184, 216).equals(expectedForwarder)) {
            throw new Error("This CCTP burn was not addressed to the configured Stellar forwarder.");
        }
        const hookData = message.subarray(148 + 228);
        if (hookData.length < 32)
            throw new Error("The CCTP burn does not contain the expected Stellar recipient hook.");
        const recipientLength = hookData.readUInt32BE(28);
        if (recipientLength > hookData.length - 32 || hookData.subarray(32, 32 + recipientLength).toString("utf8") !== stellarAddress) {
            throw new Error("The connected Stellar wallet does not match the recipient encoded in this CCTP burn.");
        }
        const account = await server.getAccount(stellarAddress);
        const nonceQuery = new TransactionBuilder(account, {
            fee: "10000000",
            networkPassphrase,
        })
            .addOperation(new StellarContract(destination.messageTransmitter).call("is_nonce_used", xdr.ScVal.scvBytes(message.subarray(12, 44))))
            .setTimeout(120)
            .build();
        const simulation = await server.simulateTransaction(nonceQuery);
        if (rpc.Api.isSimulationError(simulation)) {
            throw new Error(`Could not check the Stellar CCTP nonce: ${simulation.error}`);
        }
        if (!rpc.Api.isSimulationSuccess(simulation) || !simulation.result) {
            throw new Error("The Stellar CCTP nonce check returned no result.");
        }
        const nonceUsed = scValToNative(simulation.result.retval);
        if (typeof nonceUsed !== "boolean")
            throw new Error("The Stellar CCTP nonce check returned an invalid result.");
        if (nonceUsed)
            return { alreadyReceived: true };
        try {
            const transactionHash = await submitStellarSorobanTransaction(server, destination.cctpForwarder, "mint_and_forward", [
                xdr.ScVal.scvBytes(message),
                xdr.ScVal.scvBytes(Buffer.from(attestationHex, "hex")),
            ], networkPassphrase, stellarAddress, mobileSelected, async (hash) => {
                submissionRecord = { ...submissionRecord, mintTransactionHash: hash };
                saveStellarCctpRecoveryRecord(submissionRecord);
                const vaultError = await saveBridgeVaultRecord(submissionRecord, route);
                if (vaultError)
                    throw new StellarTransactionPendingError(hash, `the local recovery record could not be updated: ${vaultError}`);
            }, async () => {
                submissionRecord = { ...submissionRecord, mintTransactionHash: undefined };
                saveStellarCctpRecoveryRecord(submissionRecord);
                await saveBridgeVaultRecord(submissionRecord, route);
            });
            return { transactionHash };
        }
        catch (error) {
            if (error instanceof StellarTransactionPendingError) {
                return { transactionHash: error.transactionHash, transactionPending: true };
            }
            throw error;
        }
    }
    finally {
        activeStellarCctpForwards.delete(burnHash.toLowerCase());
    }
}
export async function cctpBridge(amount, from, to, recipient, route) {
    const source = route[from];
    const destination = route[to];
    if (!source || !destination)
        throw new Error("CCTP route source and destination are required.");
    if (source.networkType === "stellar")
        return bridgeStellarToEvm(amount, from, to, recipient, route);
    if (source.networkType === "solana")
        return bridgeSolanaToEvm(amount, from, to, recipient, route);
    if (source.networkType !== "evm" || source.chainId === undefined || source.domain === undefined || !source.tokenAddress || !source.tokenMessenger) {
        throw new Error("Configure the CCTP EVM source with chainId, domain, tokenAddress, and tokenMessenger.");
    }
    if (destination.networkType === "evm" && (destination.domain === undefined || !isAddress(destination.tokenAddress || ""))) {
        throw new Error("Configure the CCTP EVM destination with domain and a valid tokenAddress.");
    }
    if (destination.networkType === "stellar" && (!destination.cctpForwarder || !destination.messageTransmitter || destination.domain === undefined)) {
        throw new Error("Configure the Stellar CctpForwarder, MessageTransmitter, and destination domain for EVM-to-Stellar CCTP.");
    }
    if (destination.networkType === "solana" && (!destination.tokenAddress || destination.domain !== 5 || !destination.cluster)) {
        throw new Error("Configure the destination Solana cluster, USDC mint, and CCTP domain 5.");
    }
    if (destination.networkType === "solana") {
        validateSolanaCctpWallet(destination.cluster);
        const cluster = destination.cluster;
        const rpcUrl = destination.rpcUrl ?? getCordyRuntimeConfig()?.solanaNetwork?.rpcUrl ?? (cluster === "mainnet" ? "https://api.mainnet-beta.solana.com" :
            cluster === "testnet" ? "https://api.testnet.solana.com" : "https://api.devnet.solana.com");
        await preflightSolanaCctpDestination({ mint: destination.tokenAddress, cluster, rpcUrl });
    }
    const walletConfig = getActiveWagmiConfig();
    const current = walletConfig.state.current;
    const connection = current ? walletConfig.state.connections.get(current) : undefined;
    if (!connection)
        throw new Error("No EVM wallet is currently connected.");
    const rawProvider = await connection.connector.getProvider();
    let provider = new BrowserProvider(rawProvider);
    let chain = await evmStep(`read the connected wallet chain for ${source.networkName}`, () => provider.getNetwork());
    if (Number(chain.chainId) !== source.chainId) {
        await evmStep(`switch the connected wallet to ${source.networkName}`, () => provider.send("wallet_switchEthereumChain", [{
                chainId: `0x${source.chainId.toString(16)}`,
            }]));
        provider = new BrowserProvider(rawProvider);
        chain = await evmStep(`verify the connected wallet is on ${source.networkName}`, () => provider.getNetwork());
        if (Number(chain.chainId) !== source.chainId) {
            throw new Error(`The connected EVM wallet is not on ${source.networkName}.`);
        }
    }
    const signer = await evmStep("access the connected EVM signer", () => provider.getSigner(connection.accounts[0]));
    const sender = await evmStep("read the connected EVM account", () => signer.getAddress());
    const recoveryOwnerAddress = getRecoveryWalletAddress(source, destination, sender, recipient);
    await cordy_prepareBridgeVault(recoveryOwnerAddress);
    if (destination.networkType === "evm") {
        const previousBurns = await cordy_fetchBridgeVaultRecords(recoveryOwnerAddress);
        for (const previousBurn of previousBurns.filter((record) => record.routeId === route.id &&
            record.from === from &&
            record.to === to &&
            record.fromNetworkType === "evm" &&
            record.toNetworkType === "evm")) {
            if (await cctpIsEvmBurnFailed(previousBurn.burnTransactionHash, route, previousBurn.from)) {
                await cordy_removeBridgeVaultRecord(previousBurn.burnTransactionHash);
                continue;
            }
            const error = `A previous EVM-to-EVM CCTP transfer (${previousBurn.amount} ${previousBurn.asset}) is still pending. No new transfer of ${amount} ${source.assetSymbol} was started. Recover the previous burn first with cordy.burn_recovery({ burnTransactionHash: "${previousBurn.burnTransactionHash}", routeId: "${route.id}" }).`;
            return {
                success: false,
                from,
                to,
                routeId: route.id,
                routeName: route.name,
                amount: previousBurn.amount,
                asset: previousBurn.asset,
                ownerAddress: recoveryOwnerAddress,
                fromNetwork: source.networkName,
                toNetwork: destination.networkName,
                burnTransactionHash: previousBurn.burnTransactionHash,
                status: "pending",
                error,
                errorDetail: error,
            };
        }
    }
    const token = new Contract(source.tokenAddress, CCTP_TOKEN_ABI, signer);
    const messenger = new Contract(source.tokenMessenger, CCTP_MESSENGER_ABI, signer);
    const decimalsValue = await evmStep(`read ${source.assetSymbol} decimals`, () => token.decimals());
    const decimals = Number(requireEvmValue(decimalsValue, `read ${source.assetSymbol} decimals`));
    if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18)
        throw new Error("The CCTP token returned invalid decimals.");
    const amountIn = parseUnits(amount, decimals);
    let balance = BigInt(requireEvmValue(await evmStep(`read ${source.assetSymbol} balance`, () => token.balanceOf(sender)), `read ${source.assetSymbol} balance`).toString());
    // EVM wallet/RPC providers can briefly return a stale balance on the first
    // call after connecting or switching networks. For EVM -> Solana only, wait
    // briefly and re-read before rejecting the bridge.
    if (destination.networkType === "solana") {
        for (let attempt = 0; balance < amountIn && attempt < 5; attempt += 1) {
            await new Promise((resolve) => setTimeout(resolve, 1000));
            const refreshedBalance = requireEvmValue(await evmStep(`refresh ${source.assetSymbol} balance`, () => token.balanceOf(sender, { blockTag: "latest" })), `refresh ${source.assetSymbol} balance`);
            balance = BigInt(refreshedBalance.toString());
        }
    }
    if (balance < amountIn) {
        throw new Error(`Insufficient ${source.assetSymbol} balance for CCTP.`);
    }
    const allowanceValue = requireEvmValue(await evmStep(`read ${source.assetSymbol} allowance`, () => token.allowance(sender, source.tokenMessenger)), `read ${source.assetSymbol} allowance`);
    const allowance = BigInt(allowanceValue.toString());
    let approvalTransactionHash;
    if (allowance < amountIn) {
        const approvalStartBlock = await signer.provider.getBlockNumber();
        const approval = await evmStep(`submit ${source.assetSymbol} approval`, () => token.approve(source.tokenMessenger, amountIn));
        const receipt = await evmStep("wait for the EVM approval receipt", () => waitForReplaceableEvmTransaction(approval, approvalStartBlock));
        if (!receipt || receipt.status !== 1)
            throw new Error("CCTP token approval failed.");
        approvalTransactionHash = receipt.hash || approval.hash;
    }
    let transaction;
    const destinationDomain = requireCctpArgument(destination.domain, "destination domain");
    const maxFee = 0n;
    const minFinalityThreshold = 2000;
    const burnStartBlock = await signer.provider.getBlockNumber();
    if (destination.networkType === "stellar") {
        const forwarder = stellarContractToBytes32(destination.cctpForwarder);
        const hookData = buildForwarderHook(recipient);
        transaction = await evmStep("submit the EVM-to-Stellar CCTP burn", () => messenger.depositForBurnWithHook(amountIn, destinationDomain, forwarder, source.tokenAddress, EMPTY_DESTINATION_CALLER, maxFee, minFinalityThreshold, hookData));
    }
    else if (destination.networkType === "solana") {
        let solanaRecipient;
        try {
            solanaRecipient = new PublicKey(recipient);
        }
        catch {
            throw new Error("The CCTP destination must be a valid Solana address.");
        }
        const solanaMint = new PublicKey(destination.tokenAddress);
        const mintRecipient = await getAssociatedTokenAddress(solanaMint, solanaRecipient, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
        transaction = await evmStep("submit the EVM-to-Solana CCTP burn", () => messenger.depositForBurn(amountIn, destinationDomain, `0x${mintRecipient.toBuffer().toString("hex")}`, source.tokenAddress, EMPTY_DESTINATION_CALLER, maxFee, minFinalityThreshold));
    }
    else {
        const mintRecipient = toBytes32(recipient);
        transaction = await evmStep("submit the EVM CCTP burn", () => messenger.depositForBurn(amountIn, destinationDomain, mintRecipient, source.tokenAddress, EMPTY_DESTINATION_CALLER, maxFee, minFinalityThreshold));
    }
    const recoveryForBurn = (burnTransactionHash) => ({
        burnTransactionHash,
        from,
        to,
        routeId: route.id,
        routeName: route.name,
        amount,
        recipient,
        ownerAddress: recoveryOwnerAddress,
        asset: source.assetSymbol,
        fromNetwork: source.networkName,
        toNetwork: destination.networkName,
    });
    let recovery = recoveryForBurn(transaction.hash);
    let vaultError;
    if (recovery) {
        if (destination.networkType !== "evm") {
            try {
                saveStellarCctpRecoveryRecord(recovery);
            }
            catch { /* Recovery storage may be unavailable in restricted browsers. */ }
        }
        vaultError = await saveBridgeVaultRecord(recovery, route);
    }
    let receipt;
    try {
        receipt = await trackEvmTransactionWithPulsar({
            hash: transaction.hash,
            chainId: source.chainId,
            label: "EVM CCTP burn",
        });
    }
    catch (error) {
        if (error instanceof EvmTransactionCancelledError || (error instanceof Error && error.message.includes("was cancelled in the wallet"))) {
            if (recovery) {
                removeStellarCctpRecoveryRecord(recovery.burnTransactionHash);
                await removeBridgeVaultRecord(recovery.burnTransactionHash);
            }
            throw error;
        }
        if (recovery) {
            if (destination.networkType !== "evm")
                await disconnectCctpEvmWallets();
            return {
                success: false,
                ...recovery,
                status: "pending",
                transactionHash: recovery.burnTransactionHash,
                error: `The EVM burn was submitted (${recovery.burnTransactionHash}), but confirmation could not be checked: ${error instanceof Error ? error.message : String(error)}`,
                ...(vaultError ? { warning: `The burn is pending, but its local recovery record could not be saved: ${vaultError}` } : {}),
            };
        }
        throw error;
    }
    if (!receipt) {
        if (recovery) {
            if (destination.networkType !== "evm")
                await disconnectCctpEvmWallets();
            return {
                success: false,
                ...recovery,
                status: "pending",
                transactionHash: recovery.burnTransactionHash,
                error: `The EVM burn was submitted (${recovery.burnTransactionHash}) and is still awaiting confirmation.`,
                ...(vaultError ? { warning: `The burn is pending, but its local recovery record could not be saved: ${vaultError}` } : {}),
            };
        }
        throw new Error("CCTP burn receipt was not available.");
    }
    if (receipt.status !== "success") {
        if (recovery) {
            removeStellarCctpRecoveryRecord(recovery.burnTransactionHash);
            await removeBridgeVaultRecord(recovery.burnTransactionHash);
        }
        throw new Error("CCTP burn transaction failed.");
    }
    const burnHash = receipt.hash || transaction.hash;
    if (recovery && burnHash.toLowerCase() !== recovery.burnTransactionHash.toLowerCase()) {
        removeStellarCctpRecoveryRecord(recovery.burnTransactionHash);
        await removeBridgeVaultRecord(recovery.burnTransactionHash);
        recovery = recoveryForBurn(burnHash);
        if (recovery) {
            if (destination.networkType !== "evm") {
                try {
                    saveStellarCctpRecoveryRecord(recovery);
                }
                catch { /* Recovery storage may be unavailable in restricted browsers. */ }
            }
            vaultError = await saveBridgeVaultRecord(recovery, route);
        }
    }
    else if (recovery && vaultError) {
        vaultError = await saveBridgeVaultRecord(recovery, route) ?? vaultError;
    }
    if (destination.networkType === "solana" || destination.networkType === "stellar") {
        if (!recovery)
            throw new Error("Could not prepare the CCTP recovery record for this destination.");
        // The source EVM burn is now confirmed and its hash is saved. Release the
        // EVM wallet session; burn_recovery() reconnects it when delivery is ready.
        await disconnectCctpEvmWallets();
        return {
            success: true,
            ...recovery,
            ownerAddress: recoveryOwnerAddress,
            ...(approvalTransactionHash ? { approvalTransactionHash } : {}),
            burnTransactionHash: burnHash,
            transactionHash: burnHash,
            status: "pending",
            ...(vaultError ? { warning: `The burn is confirmed, but the pending transfer could not be saved to your vault: ${vaultError}` } : {}),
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
        ownerAddress: recoveryOwnerAddress,
        burnTransactionHash: burnHash,
        ...(approvalTransactionHash ? { approvalTransactionHash } : {}),
        transactionHash: receipt.hash || transaction.hash,
        status: "pending",
        ...(vaultError ? { warning: `The burn is confirmed, but its local recovery record could not be saved: ${vaultError}` } : {}),
    };
}
