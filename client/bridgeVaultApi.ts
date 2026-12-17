"use client";

import type { CordyBridgeVaultRecord } from "./bridgeVaultTypes";
import { getActiveConsWallet, getActiveSolanaAddress } from "./runtimeConfig";
import { getActiveWagmiConfig } from "../config/walletConfig";

const BRIDGE_RECOVERY_STORAGE_PREFIX = "cordy_minikit_bridge_recovery_";
const ACTIVE_WALLET_SESSION_KEY = "cordy_minikit_active_wallet_session";
const STELLAR_WALLET_STORAGE_KEY = "cordy_minikit_stellar_wallet";
const BRIDGE_RECOVERY_KEY_LABEL = "Cordy Minikit local bridge recovery encryption key v2";
const LEGACY_BRIDGE_RECOVERY_KEY_LABEL = "Cordy Minikit local bridge recovery encryption key v1";
const unlockedKeys = new Map<string, CryptoKey>();
const pendingKeys = new Map<string, Promise<CryptoKey>>();
const legacyKeys = new Map<string, CryptoKey>();
const pendingLegacyKeys = new Map<string, Promise<CryptoKey>>();
const BRIDGE_VAULT_KEY_DB = "cordy_minikit_bridge_vault_keys";
const BRIDGE_VAULT_KEY_STORE = "keys";

function openVaultKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(BRIDGE_VAULT_KEY_DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(BRIDGE_VAULT_KEY_STORE)) {
        request.result.createObjectStore(BRIDGE_VAULT_KEY_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open the local recovery key store."));
  });
}

function storedKeyId(walletAddress: string, version: "v1" | "v2" = "v2"): string {
  const identity = `${window.location.origin}:${normalizedAddress(walletAddress)}`;
  return version === "v1" ? identity : `v2:${identity}`;
}

async function getStoredKey(walletAddress: string, version: "v1" | "v2" = "v2"): Promise<CryptoKey | undefined> {
  const db = await openVaultKeyDb();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(BRIDGE_VAULT_KEY_STORE, "readonly")
        .objectStore(BRIDGE_VAULT_KEY_STORE)
        .get(storedKeyId(walletAddress, version));
      request.onsuccess = () => resolve(request.result as CryptoKey | undefined);
      request.onerror = () => reject(request.error ?? new Error("Could not read the local recovery key."));
    });
  } finally {
    db.close();
  }
}

async function storeKey(walletAddress: string, key: CryptoKey, version: "v1" | "v2" = "v2"): Promise<void> {
  const db = await openVaultKeyDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const request = db.transaction(BRIDGE_VAULT_KEY_STORE, "readwrite")
        .objectStore(BRIDGE_VAULT_KEY_STORE)
        .put(key, storedKeyId(walletAddress, version));
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error("Could not persist the local recovery key."));
    });
  } finally {
    db.close();
  }
}

function normalizedAddress(walletAddress: string): string {
  const normalized = walletAddress.trim();
  if (!normalized) throw new Error("Provide the wallet address whose bridge recoveries you want to read.");
  return /^0x[\da-f]{40}$/i.test(normalized) ? normalized.toLowerCase() : normalized;
}

function storageKey(walletAddress: string, burnTransactionHash: string): string {
  return `${BRIDGE_RECOVERY_STORAGE_PREFIX}${normalizedAddress(walletAddress)}_${burnTransactionHash.toLowerCase()}`;
}

function keyOwner(key: string): string | undefined {
  if (!key.startsWith(BRIDGE_RECOVERY_STORAGE_PREFIX)) return undefined;
  const suffix = key.slice(BRIDGE_RECOVERY_STORAGE_PREFIX.length);
  const separator = suffix.lastIndexOf("_");
  return separator > 0 ? suffix.slice(0, separator) : undefined;
}

function challenge(walletAddress: string): string {
  return `${LEGACY_BRIDGE_RECOVERY_KEY_LABEL}\nOrigin: ${window.location.origin}\nWallet: ${normalizedAddress(walletAddress)}`;
}

async function signVaultChallenge(walletAddress: string): Promise<Uint8Array> {
  const address = normalizedAddress(walletAddress);
  if (typeof window === "undefined") throw new Error("The bridge recovery vault is only available in a browser.");
  if (/^0x[\da-f]{40}$/i.test(address)) {
    const { getActiveWagmiConfig } = await import("../config/walletConfig");
    const config = getActiveWagmiConfig();
    const connection = Array.from(config.state.connections.values()).find((candidate) => candidate.accounts.some((account) => account.toLowerCase() === address));
    if (!connection) throw new Error("Connect the wallet that owns these bridge recovery records to unlock them.");
    const provider = await connection.connector.getProvider() as { request?: (args: { method: string; params: unknown[] }) => Promise<unknown> };
    if (!provider?.request) throw new Error("The connected EVM wallet does not support message signing for vault unlock.");
    const signature = await provider.request({ method: "personal_sign", params: [`0x${Array.from(new TextEncoder().encode(challenge(address)), (byte) => byte.toString(16).padStart(2, "0")).join("")}`, address] });
    if (typeof signature !== "string") throw new Error("The EVM wallet did not return a vault signature.");
    return Uint8Array.from(signature.slice(2).match(/.{2}/g) ?? [], (byte) => Number.parseInt(byte, 16));
  }

  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
    const [{ getWallets }, storedName] = await Promise.all([
      import("@wallet-standard/app"),
      Promise.resolve(window.localStorage.getItem("cordy_minikit_solana_wallet")),
    ]);
    const wallet = getWallets().get().find((candidate) => candidate.name === storedName && candidate.accounts.some((account) => account.address === address));
    const account = wallet?.accounts.find((candidate) => candidate.address === address);
    const feature = wallet?.features["solana:signMessage"] as { signMessage?: (...inputs: { account: typeof account; message: Uint8Array }[]) => Promise<readonly { signature: Uint8Array }[]> } | undefined;
    if (!wallet || !account || !feature?.signMessage) throw new Error("Connect a Solana wallet that supports message signing to unlock these recovery records.");
    const [signed] = await feature.signMessage({ account, message: new TextEncoder().encode(challenge(address)) });
    return signed.signature;
  }

  // Freighter/Varial supports SEP-53 message signing. Other Stellar wallets can
  // still use recovery by adding their signMessage adapter here.
  if (address.startsWith("G") && address.length === 56) {
    if (window.localStorage.getItem("cordy_minikit_stellar_wallet_source") === "walletconnect") {
      const { signMessageWithPairedStellarMobileWallet } = await import("../controllers/useMobileWalletPairing");
      const signedMessage = await signMessageWithPairedStellarMobileWallet(challenge(address), address);
      if (!signedMessage) throw new Error("Reconnect the paired Stellar wallet to unlock these recovery records.");
      return new TextEncoder().encode(signedMessage);
    }
    const { signMessage } = await import("@stellar/varial-sdk");
    const signed = await signMessage(challenge(address), { address });
    if (signed.error) throw new Error(signed.error.message ?? "The Stellar wallet rejected vault signing.");
    if (signed.signerAddress !== address || !signed.signedMessage) throw new Error("The connected Stellar wallet did not return a signature for this account.");
    return new TextEncoder().encode(typeof signed.signedMessage === "string" ? signed.signedMessage : signed.signedMessage.toString("base64"));
  }

  throw new Error("This wallet address format is not supported for encrypted bridge recovery.");
}

function encryptionKey(walletAddress: string): Promise<CryptoKey> {
  const address = normalizedAddress(walletAddress);
  const cached = unlockedKeys.get(address);
  if (cached) return Promise.resolve(cached);
  const pending = pendingKeys.get(address);
  if (pending) return pending;
  const unlock = createEncryptionKey(address);
  pendingKeys.set(address, unlock);
  void unlock.then(() => pendingKeys.delete(address), () => pendingKeys.delete(address));
  return unlock;
}

async function createEncryptionKey(address: string): Promise<CryptoKey> {
  if (!globalThis.crypto?.subtle) throw new Error("This browser does not support encrypted bridge recovery storage.");
  if (typeof indexedDB === "undefined") throw new Error("This browser does not support persistent encrypted bridge recovery storage (IndexedDB is unavailable).");
  const persisted = await getStoredKey(address);
  if (persisted) {
    unlockedKeys.set(address, persisted);
    return persisted;
  }
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  await storeKey(address, key);
  unlockedKeys.set(address, key);
  return key;
}

function legacyEncryptionKey(walletAddress: string): Promise<CryptoKey> {
  const address = normalizedAddress(walletAddress);
  const cached = legacyKeys.get(address);
  if (cached) return Promise.resolve(cached);
  const pending = pendingLegacyKeys.get(address);
  if (pending) return pending;
  const unlock = createLegacyEncryptionKey(address);
  pendingLegacyKeys.set(address, unlock);
  void unlock.then(() => pendingLegacyKeys.delete(address), () => pendingLegacyKeys.delete(address));
  return unlock;
}

async function createLegacyEncryptionKey(address: string): Promise<CryptoKey> {
  if (!globalThis.crypto?.subtle) throw new Error("This browser does not support encrypted bridge recovery storage.");
  if (typeof indexedDB !== "undefined") {
    const persisted = await getStoredKey(address, "v1");
    if (persisted) {
      legacyKeys.set(address, persisted);
      return persisted;
    }
  }
  const signature = await signVaultChallenge(address);
  const material = await crypto.subtle.importKey("raw", Uint8Array.from(signature).buffer as ArrayBuffer, "HKDF", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new TextEncoder().encode(`${window.location.origin}:${address}`), info: new TextEncoder().encode(LEGACY_BRIDGE_RECOVERY_KEY_LABEL) },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  legacyKeys.set(address, key);
  if (typeof indexedDB !== "undefined") await storeKey(address, key, "v1");
  return key;
}

/** Ask the source wallet to unlock the recovery key before a bridge burn begins. */
export async function cordy_prepareBridgeVault(walletAddress: string): Promise<void> {
  await encryptionKey(walletAddress);
}

type EncryptedRecord = { version: 1 | 2; iv: string; ciphertext: string };
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (value: string) => Uint8Array.from(atob(value), (character) => character.charCodeAt(0));

async function encryptRecord(record: CordyBridgeVaultRecord): Promise<EncryptedRecord> {
  const key = await encryptionKey(record.ownerAddress ?? "");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(record));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
  return { version: 2, iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) };
}

async function decryptRecord(walletAddress: string, value: string): Promise<CordyBridgeVaultRecord> {
  const envelope = JSON.parse(value) as EncryptedRecord;
  if ((envelope.version !== 1 && envelope.version !== 2) || !envelope.iv || !envelope.ciphertext) throw new Error("This bridge recovery record is not encrypted with a supported vault format.");
  const key = envelope.version === 1 ? await legacyEncryptionKey(walletAddress) : await encryptionKey(walletAddress);
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(envelope.iv) }, key, fromBase64(envelope.ciphertext));
  return JSON.parse(new TextDecoder().decode(plaintext)) as CordyBridgeVaultRecord;
}

function activeRecoveryWalletAddress(): string {
  if (typeof window === "undefined") throw new Error("The bridge recovery vault is only available in the browser.");
  const selectedWallet = window.localStorage.getItem(ACTIVE_WALLET_SESSION_KEY);
  const currentWallet = getActiveConsWallet();
  const solanaAddress = getActiveSolanaAddress() ?? undefined;
  const walletConfig = getActiveWagmiConfig();
  const currentConnection = walletConfig.state.current
    ? walletConfig.state.connections.get(walletConfig.state.current)
    : undefined;
  const evmAddress = currentConnection?.accounts[0];
  let stellarAddress: string | undefined;
  try {
    const stored = JSON.parse(window.localStorage.getItem(STELLAR_WALLET_STORAGE_KEY) || "null") as { address?: string } | null;
    stellarAddress = stored?.address;
  } catch {
    // Ignore invalid stale wallet state and report that no wallet is active below.
  }

  if (selectedWallet === "evm" && evmAddress) return evmAddress;
  if (selectedWallet === "stellar" && stellarAddress) return stellarAddress;
  if (selectedWallet === "solana" && solanaAddress) return solanaAddress;
  if (currentWallet) return currentWallet.address;
  if (stellarAddress) return stellarAddress;
  if (solanaAddress) return solanaAddress;
  if (evmAddress) return evmAddress;
  throw new Error("Connect an EVM, Stellar, or Solana wallet before fetching its bridge recovery vault.");
}

/** Fetch encrypted CCTP recoveries for the active wallet. New vaults do not require a message signature. */
export async function cordy_fetch_bridge_vault(): Promise<CordyBridgeVaultRecord[]> {
  return cordy_fetchBridgeVaultRecords(activeRecoveryWalletAddress());
}

/** Fetch encrypted CCTP recoveries for a specific wallet address. */
export async function cordy_fetchBridgeVaultRecords(walletAddress: string): Promise<CordyBridgeVaultRecord[]> {
  const owner = normalizedAddress(walletAddress);
  const keyPrefix = `${BRIDGE_RECOVERY_STORAGE_PREFIX}${owner}_`;
  const records: CordyBridgeVaultRecord[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key?.startsWith(keyPrefix)) continue;
    const raw = window.localStorage.getItem(key);
    if (!raw) continue;
    records.push(await decryptRecord(owner, raw));
  }
  return records.filter((record) => Boolean(record?.burnTransactionHash && record?.routeId)).reverse();
}

export async function cordy_storeBridgeVaultRecord(record: CordyBridgeVaultRecord): Promise<void> {
  if (!record.ownerAddress) throw new Error("The source wallet address is required to save this bridge recovery record.");
  const stored = { ...record, createdAt: record.createdAt ?? new Date().toISOString() };
  const encrypted = await encryptRecord(stored);
  window.localStorage.setItem(storageKey(record.ownerAddress, record.burnTransactionHash), JSON.stringify(encrypted));
}

export async function cordy_removeBridgeVaultRecord(burnTransactionHash: string): Promise<void> {
  if (typeof window === "undefined") return;
  const suffix = `_${burnTransactionHash.toLowerCase()}`;
  for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
    const key = window.localStorage.key(index);
    if (key?.startsWith(BRIDGE_RECOVERY_STORAGE_PREFIX) && key.toLowerCase().endsWith(suffix)) window.localStorage.removeItem(key);
  }
}

/** Internal hash lookup; decryption still requires the source wallet signature. */
export async function cordy_findBridgeVaultRecord(burnTransactionHash: string): Promise<CordyBridgeVaultRecord | undefined> {
  if (typeof window === "undefined") return undefined;
  const suffix = `_${burnTransactionHash.toLowerCase()}`;
  const candidates: string[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key?.startsWith(BRIDGE_RECOVERY_STORAGE_PREFIX) || !key.toLowerCase().endsWith(suffix)) continue;
    candidates.push(key);
  }
  const activeAddress = getActiveConsWallet()?.address;
  if (activeAddress) {
    const activeKeyPrefix = `${BRIDGE_RECOVERY_STORAGE_PREFIX}${normalizedAddress(activeAddress)}_`;
    candidates.sort((left, right) => Number(right.startsWith(activeKeyPrefix)) - Number(left.startsWith(activeKeyPrefix)));
  }
  for (const key of candidates) {
    const owner = keyOwner(key);
    const raw = window.localStorage.getItem(key);
    if (!owner || !raw) continue;
    if (activeAddress && normalizedAddress(owner) !== normalizedAddress(activeAddress)) continue;
    try {
      return await decryptRecord(owner, raw);
    } catch {
      // Ignore stale records encrypted under a different wallet; keep looking
      // for the matching entry instead of prompting for an unrelated account.
    }
  }
  return undefined;
}
