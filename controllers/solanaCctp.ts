import { getWallets } from "@wallet-standard/app";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountInstruction,
  getAssociatedTokenAddress,
} from "@solana/spl-token";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { getActiveSolanaAddress } from "../client/runtimeConfig";

const MESSAGE_TRANSMITTER_PROGRAM_ID = new PublicKey("CCTPV2Sm4AdWt5296sk4P66VBZ7bEhcARwFaaS9YPbeC");
const TOKEN_MESSENGER_MINTER_PROGRAM_ID = new PublicKey("CCTPV2vPZJS2u2BBsUoscuikbYjnpFmbFsvVuJdgUMQe");
const DEPOSIT_FOR_BURN_DISCRIMINATOR = Uint8Array.from([215, 60, 61, 46, 114, 55, 128, 176]);
const RECEIVE_MESSAGE_DISCRIMINATOR = Uint8Array.from([38, 144, 127, 225, 31, 225, 238, 25]);

type SolanaCluster = "mainnet" | "devnet" | "testnet";

function hexBytes(value: string): Uint8Array {
  const hex = value.replace(/^0x/, "");
  if (hex.length % 2 || !/^[\da-f]*$/i.test(hex)) throw new Error("Circle returned malformed CCTP message data.");
  return Uint8Array.from(hex.match(/.{2}/g)?.map((byte) => Number.parseInt(byte, 16)) ?? []);
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result;
}

function encodeU32(value: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, value, true);
  return out;
}

function encodeU64(value: bigint): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, value, true);
  return out;
}

function encodeBytes(value: Uint8Array): Uint8Array {
  return concatBytes(encodeU32(value.length), value);
}

async function pda(label: string, programId: PublicKey, seeds: (string | Uint8Array | PublicKey)[] = []): Promise<PublicKey> {
  const extra = seeds.map((seed) => typeof seed === "string" ? new TextEncoder().encode(seed) : seed instanceof PublicKey ? seed.toBytes() : seed);
  const [address] = await PublicKey.findProgramAddress([new TextEncoder().encode(label), ...extra], programId);
  return address;
}

function solanaWallet(cluster: SolanaCluster) {
  const address = getActiveSolanaAddress();
  if (!address || typeof window === "undefined") throw new Error("Connect a Solana wallet before starting the CCTP bridge.");
  const walletName = window.localStorage.getItem("cordy_minikit_solana_wallet");
  const wallet = getWallets().get().find((candidate) => candidate.name === walletName);
  const account = wallet?.accounts.find((candidate) => candidate.address === address && candidate.chains.includes(`solana:${cluster}`));
  const feature = wallet?.features["solana:signTransaction"] as {
    signTransaction: (...inputs: { account: typeof account; transaction: Uint8Array; chain: string }[]) => Promise<readonly { signedTransaction: Uint8Array }[]>;
  } | undefined;
  if (!wallet || !account || !feature) throw new Error(`The connected Solana wallet cannot sign for ${cluster}. Reconnect it on that network.`);
  const publicKey = new PublicKey(address);
  return {
    publicKey,
    sign: async (transaction: Transaction): Promise<Transaction> => {
      const [signed] = await feature.signTransaction({ account, transaction: transaction.serialize({ requireAllSignatures: false, verifySignatures: false }), chain: `solana:${cluster}` });
      if (!signed?.signedTransaction) throw new Error("The Solana wallet did not return a signed CCTP transaction.");
      return Transaction.from(signed.signedTransaction);
    },
  };
}

export function validateSolanaCctpWallet(cluster: SolanaCluster): void {
  solanaWallet(cluster);
}

/** Check the Solana destination before the source EVM wallet can approve or burn. */
export async function preflightSolanaCctpDestination(params: {
  mint: string;
  cluster: SolanaCluster;
  rpcUrl: string;
}): Promise<void> {
  const signer = solanaWallet(params.cluster);
  const connection = new Connection(params.rpcUrl, "confirmed");
  const mint = new PublicKey(params.mint);
  const localToken = await pda("local_token", TOKEN_MESSENGER_MINTER_PROGRAM_ID, [mint]);
  const [localTokenInfo, payerBalance] = await Promise.all([
    connection.getAccountInfo(localToken, "confirmed"),
    connection.getBalance(signer.publicKey, "confirmed"),
  ]);

  if (!localTokenInfo) {
    const clusterName = params.cluster === "mainnet" ? "Mainnet" : params.cluster === "devnet" ? "Devnet" : "Testnet";
    throw new Error(`This mint isn't supported by CCTP on Solana ${clusterName}.`);
  }
  const minimumLamports = 20_000_000;
  if (payerBalance < minimumLamports) {
    const solBalance = (payerBalance / 1_000_000_000).toFixed(4);
    throw new Error(`The connected Solana wallet needs at least 0.02 SOL for CCTP on ${params.cluster}. Current balance: ${solBalance} SOL.`);
  }
}

async function submitSolanaTransaction(connection: Connection, signer: ReturnType<typeof solanaWallet>, instructions: TransactionInstruction[], extraSigner?: Keypair, onSubmitted?: (signature: string) => void | Promise<void>): Promise<string> {
  const isExpired = (e: unknown) => /blockhash not found|block height exceeded|expired/i.test(e instanceof Error ? e.message : String(e));
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const latest = await connection.getLatestBlockhash("confirmed");
    const transaction = new Transaction({ feePayer: signer.publicKey, recentBlockhash: latest.blockhash }).add(...instructions);
    if (extraSigner) transaction.partialSign(extraSigner);
    const signed = await signer.sign(transaction); // the user may be slow here
    let blockHeight: number;
    try {
      blockHeight = await connection.getBlockHeight("confirmed");
    } catch (error) {
      // Avoid asking the wallet to sign the same transaction a second time if
      // the RPC cannot establish whether the signed blockhash is still valid.
      throw new Error(`Could not verify the Solana transaction blockhash after wallet approval: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (blockHeight > latest.lastValidBlockHeight) {
      lastError = new Error("The blockhash expired while the wallet approval was open.");
      continue; // it was not broadcast; rebuild and request a fresh signature
    }
    let signature: string;
    try {
      signature = await connection.sendRawTransaction(signed.serialize(), { preflightCommitment: "confirmed" });
    } catch (error) {
      if (!isExpired(error)) throw error;
      lastError = error; continue; // preflight rejected it, nothing was broadcast
    }
    await onSubmitted?.(signature);
    try {
      let confirmation: Awaited<ReturnType<Connection["confirmTransaction"]>> | undefined;
      let websocketError: unknown;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        confirmation = await Promise.race([
          connection.confirmTransaction({ ...latest, signature }, "confirmed"),
          new Promise<never>((_, reject) => {
            timeout = setTimeout(() => reject(new Error("Timed out waiting for Solana websocket confirmation.")), 15_000);
          }),
        ]);
      } catch (error) {
        websocketError = error;
      } finally {
        if (timeout !== undefined) clearTimeout(timeout);
      }
      if (confirmation?.value.err) throw new Error(`Solana CCTP transaction failed: ${JSON.stringify(confirmation.value.err)}`);
      if (confirmation) return signature;

      // Some wallet/RPC combinations submit the transaction successfully but
      // never deliver the websocket confirmation. Fall back to HTTP status.
      for (let statusAttempt = 0; statusAttempt < 30; statusAttempt += 1) {
        const statuses = await connection.getSignatureStatuses([signature], { searchTransactionHistory: true });
        const status = statuses.value[0];
        if (status?.err) throw new Error(`Solana CCTP transaction failed: ${JSON.stringify(status.err)}`);
        if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") return signature;
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      if (isExpired(websocketError)) {
        lastError = websocketError;
        if (attempt < 2) continue;
      }
      throw new Error(`Solana transaction ${signature} was submitted, but confirmation is still pending. Check this signature in the Solana explorer before retrying.`);
    } catch (error) {
      if (attempt < 2 && isExpired(error)) {
        lastError = error;
        continue;
      }
      throw error;
    }
  }
  throw new Error(`The wallet approval took too long and the transaction expired. Try again and approve within a minute. ${lastError instanceof Error ? lastError.message : ""}`);
}

export async function solanaCctpBurn(params: {
  amount: bigint;
  mint: string;
  destinationDomain: number;
  evmRecipient: string;
  cluster: SolanaCluster;
  rpcUrl: string;
  onSubmitted?: (signature: string) => void | Promise<void>;
}): Promise<string> {
  const signer = solanaWallet(params.cluster);
  const connection = new Connection(params.rpcUrl, "confirmed");
  const mint = new PublicKey(params.mint);
  const tokenAccount = await getAssociatedTokenAddress(mint, signer.publicKey, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  const tokenInfo = await connection.getAccountInfo(tokenAccount, "confirmed");
  if (!tokenInfo) throw new Error("The connected Solana wallet has no USDC token account for the configured CCTP mint.");
  if (tokenInfo.data.length < 72) throw new Error("The configured CCTP burn token account is invalid.");
  const tokenAmount = new DataView(tokenInfo.data.buffer, tokenInfo.data.byteOffset, tokenInfo.data.byteLength).getBigUint64(64, true);
  if (tokenAmount < params.amount) throw new Error("Insufficient USDC on Solana for the CCTP bridge.");

  const [messageTransmitter, tokenMessenger, tokenMinter, localToken, remoteTokenMessenger, senderAuthority, denylistAccount, eventAuthority] = await Promise.all([
    pda("message_transmitter", MESSAGE_TRANSMITTER_PROGRAM_ID),
    pda("token_messenger", TOKEN_MESSENGER_MINTER_PROGRAM_ID),
    pda("token_minter", TOKEN_MESSENGER_MINTER_PROGRAM_ID),
    pda("local_token", TOKEN_MESSENGER_MINTER_PROGRAM_ID, [mint]),
    pda("remote_token_messenger", TOKEN_MESSENGER_MINTER_PROGRAM_ID, [String(params.destinationDomain)]),
    pda("sender_authority", TOKEN_MESSENGER_MINTER_PROGRAM_ID),
    pda("denylist_account", TOKEN_MESSENGER_MINTER_PROGRAM_ID, [signer.publicKey]),
    pda("__event_authority", TOKEN_MESSENGER_MINTER_PROGRAM_ID),
  ]);
  if (!(await connection.getAccountInfo(localToken, "confirmed"))) {
    throw new Error(`Circle CCTP has no initialized token configuration for mint ${mint.toBase58()} on Solana ${params.cluster}. Use Circle's supported USDC mint; custom devUSDC mints cannot be bridged with CCTP.`);
  }
  const eventAccount = Keypair.generate();
  const evmRecipient = params.evmRecipient.toLowerCase().replace(/^0x/, "");
  if (!/^[\da-f]{40}$/.test(evmRecipient)) throw new Error("The CCTP destination must be a valid EVM address.");
  const mintRecipient = new PublicKey(Buffer.from(evmRecipient.padStart(64, "0"), "hex"));
  const instruction = new TransactionInstruction({
    programId: TOKEN_MESSENGER_MINTER_PROGRAM_ID,
    keys: [
      { pubkey: signer.publicKey, isSigner: true, isWritable: false },
      { pubkey: signer.publicKey, isSigner: true, isWritable: true },
      { pubkey: senderAuthority, isSigner: false, isWritable: false },
      { pubkey: tokenAccount, isSigner: false, isWritable: true },
      { pubkey: denylistAccount, isSigner: false, isWritable: false },
      { pubkey: messageTransmitter, isSigner: false, isWritable: true },
      { pubkey: tokenMessenger, isSigner: false, isWritable: false },
      { pubkey: remoteTokenMessenger, isSigner: false, isWritable: false },
      { pubkey: tokenMinter, isSigner: false, isWritable: false },
      { pubkey: localToken, isSigner: false, isWritable: true },
      { pubkey: mint, isSigner: false, isWritable: true },
      { pubkey: eventAccount.publicKey, isSigner: true, isWritable: true },
      { pubkey: MESSAGE_TRANSMITTER_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: TOKEN_MESSENGER_MINTER_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: eventAuthority, isSigner: false, isWritable: false },
      { pubkey: TOKEN_MESSENGER_MINTER_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(concatBytes(DEPOSIT_FOR_BURN_DISCRIMINATOR, encodeU64(params.amount), encodeU32(params.destinationDomain), mintRecipient.toBytes(), PublicKey.default.toBytes(), encodeU64(0n), encodeU32(2000))),
  });
  return submitSolanaTransaction(connection, signer, [instruction], eventAccount, params.onSubmitted);
}

export async function solanaCctpBurnFailed(signature: string, rpcUrl: string): Promise<boolean> {
  const connection = new Connection(rpcUrl, "confirmed");
  const statuses = await connection.getSignatureStatuses([signature], { searchTransactionHistory: true });
  return Boolean(statuses.value[0]?.err);
}

export async function solanaCctpReceive(params: {
  message: string;
  attestation: string;
  mint: string;
  recipient: string;
  remoteDomain: number;
  cluster: SolanaCluster;
  rpcUrl: string;
}): Promise<string> {
  const signer = solanaWallet(params.cluster);
  const connection = new Connection(params.rpcUrl, "confirmed");
  const message = hexBytes(params.message);
  const attestation = hexBytes(params.attestation);
  if (message.length < 184 || attestation.length === 0) throw new Error("Circle returned an incomplete CCTP message or attestation.");
  const nonce = message.subarray(12, 44);
  const remoteToken = new PublicKey(message.subarray(152, 184));
  const mint = new PublicKey(params.mint);
  const recipientKey = new PublicKey(params.recipient);
  const userTokenAccount = await getAssociatedTokenAddress(mint, recipientKey, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  const userTokenInfo = await connection.getAccountInfo(userTokenAccount, "confirmed");
  const [tokenMessenger, messageTransmitter, tokenMinter, localToken, remoteTokenMessenger, tokenPair, custodyTokenAccount, authorityPda, tokenMessengerEventAuthority, messageTransmitterEventAuthority, usedNonce] = await Promise.all([
    pda("token_messenger", TOKEN_MESSENGER_MINTER_PROGRAM_ID),
    pda("message_transmitter", MESSAGE_TRANSMITTER_PROGRAM_ID),
    pda("token_minter", TOKEN_MESSENGER_MINTER_PROGRAM_ID),
    pda("local_token", TOKEN_MESSENGER_MINTER_PROGRAM_ID, [mint]),
    pda("remote_token_messenger", TOKEN_MESSENGER_MINTER_PROGRAM_ID, [String(params.remoteDomain)]),
    pda("token_pair", TOKEN_MESSENGER_MINTER_PROGRAM_ID, [String(params.remoteDomain), remoteToken]),
    pda("custody", TOKEN_MESSENGER_MINTER_PROGRAM_ID, [mint]),
    pda("message_transmitter_authority", MESSAGE_TRANSMITTER_PROGRAM_ID, [TOKEN_MESSENGER_MINTER_PROGRAM_ID]),
    pda("__event_authority", TOKEN_MESSENGER_MINTER_PROGRAM_ID),
    pda("__event_authority", MESSAGE_TRANSMITTER_PROGRAM_ID),
    pda("used_nonce", MESSAGE_TRANSMITTER_PROGRAM_ID, [nonce]),
  ]);
  const transmitterInfo = await connection.getAccountInfo(tokenMessenger, "confirmed");
  if (!transmitterInfo || transmitterInfo.data.length < 141) throw new Error("The Solana CCTP TokenMessenger account is unavailable.");
  const feeRecipient = new PublicKey(transmitterInfo.data.subarray(109, 141));
  const feeRecipientTokenAccount = await getAssociatedTokenAddress(mint, feeRecipient, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  const keys = [
    { pubkey: signer.publicKey, isSigner: true, isWritable: true },
    { pubkey: signer.publicKey, isSigner: true, isWritable: false },
    { pubkey: authorityPda, isSigner: false, isWritable: false },
    { pubkey: messageTransmitter, isSigner: false, isWritable: false },
    { pubkey: usedNonce, isSigner: false, isWritable: true },
    { pubkey: TOKEN_MESSENGER_MINTER_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    { pubkey: messageTransmitterEventAuthority, isSigner: false, isWritable: false },
    { pubkey: MESSAGE_TRANSMITTER_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: tokenMessenger, isSigner: false, isWritable: false },
    { pubkey: remoteTokenMessenger, isSigner: false, isWritable: false },
    { pubkey: tokenMinter, isSigner: false, isWritable: true },
    { pubkey: localToken, isSigner: false, isWritable: true },
    { pubkey: tokenPair, isSigner: false, isWritable: false },
    { pubkey: feeRecipientTokenAccount, isSigner: false, isWritable: true },
    { pubkey: userTokenAccount, isSigner: false, isWritable: true },
    { pubkey: custodyTokenAccount, isSigner: false, isWritable: true },
    { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: tokenMessengerEventAuthority, isSigner: false, isWritable: false },
    { pubkey: TOKEN_MESSENGER_MINTER_PROGRAM_ID, isSigner: false, isWritable: false },
  ];
  const instruction = new TransactionInstruction({
    programId: MESSAGE_TRANSMITTER_PROGRAM_ID,
    keys,
    data: Buffer.from(concatBytes(RECEIVE_MESSAGE_DISCRIMINATOR, encodeBytes(message), encodeBytes(attestation))),
  });
  const instructions: TransactionInstruction[] = [];
  if (!userTokenInfo) instructions.push(createAssociatedTokenAccountInstruction(signer.publicKey, userTokenAccount, recipientKey, mint));
  instructions.push(instruction);
  return submitSolanaTransaction(connection, signer, instructions);
}
