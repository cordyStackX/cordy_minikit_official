"use client";

import {
  createPulsarStore,
  selectAllTransactions,
  TransactionTracker,
  TransactionStatus,
  type BaseTransaction,
  type EvmTransaction,
  type SolanaTransaction,
} from "@tuwaio/pulsar-core";
import { pulsarEvmAdapter } from "@tuwaio/pulsar-evm";
import { pulsarSolanaAdapter } from "@tuwaio/pulsar-solana";
import type { Hex } from "viem";
import { getActiveWagmiConfig } from "../config/walletConfig";
import { getActiveConsWallet, getActiveSolanaAddress, getCordyRuntimeConfig } from "../client/runtimeConfig";

export type CordyStellarTransactionHistoryEntry = Omit<BaseTransaction, "tracker" | "from"> & {
  adapter: "stellar";
  tracker: "stellar-horizon";
  hash: string;
  ownerKey: string;
  from?: string;
};

type PulsarTransactionHistoryEntry = EvmTransaction | SolanaTransaction;
export type CordyTxHistoryEntry = PulsarTransactionHistoryEntry | CordyStellarTransactionHistoryEntry;

const STELLAR_HISTORY_KEY = "cordy_minikit_stellar_tx_history";
const STELLAR_WALLET_KEY = "cordy_minikit_stellar_wallet";
const ACTIVE_WALLET_SESSION_KEY = "cordy_minikit_active_wallet_session";

let cachedStore: ReturnType<typeof createPulsarStore<PulsarTransactionHistoryEntry>> | undefined;
let cachedConfig: ReturnType<typeof getActiveWagmiConfig> | undefined;

export function getCordyPulsarStore(): any {
  const wagmiConfig = getActiveWagmiConfig();
  if (!cachedStore || cachedConfig !== wagmiConfig) {
    cachedConfig = wagmiConfig;
    const solanaCluster = getCordyRuntimeConfig()?.solanaNetwork?.cluster ?? "mainnet";
    const solanaRpcUrl = getCordyRuntimeConfig()?.solanaNetwork?.rpcUrl;
    cachedStore = createPulsarStore<PulsarTransactionHistoryEntry>({
      name: "cordy_minikit_pulsar_tx_history",
      adapter: [
        pulsarEvmAdapter<PulsarTransactionHistoryEntry>(wagmiConfig, wagmiConfig.chains),
        pulsarSolanaAdapter<PulsarTransactionHistoryEntry>({
          rpcUrls: solanaRpcUrl ? { [solanaCluster]: solanaRpcUrl } : {},
        }),
      ],
    });
    void cachedStore.getState().initializeTransactionsPool?.();
  }
  return cachedStore;
}

function getActiveHistoryOwner(): { adapter: "evm" | "solana" | "stellar"; address: string } | undefined {
  if (typeof window === "undefined") return undefined;
  const activeSession = window.localStorage.getItem("cordy_minikit_active_wallet_session");
  const activeConsWallet = getActiveConsWallet();
  if (activeSession === "stellar" || (!activeSession && activeConsWallet?.chain === "stellar")) {
    if (activeConsWallet?.chain === "stellar") return { adapter: "stellar", address: activeConsWallet.address };
    try {
      const saved = JSON.parse(window.localStorage.getItem(STELLAR_WALLET_KEY) || "null") as { address?: unknown } | null;
      if (typeof saved?.address === "string" && saved.address) return { adapter: "stellar", address: saved.address };
    } catch { /* Ignore malformed wallet state. */ }
    return undefined;
  }
  if (activeSession === "solana") {
    const solanaAddress = getActiveSolanaAddress();
    return solanaAddress ? { adapter: "solana", address: solanaAddress } : undefined;
  }
  const wagmiConfig = getActiveWagmiConfig();
  const current = wagmiConfig.state.current;
  const evmAddress = current ? wagmiConfig.state.connections.get(current)?.accounts[0] : undefined;
  if (evmAddress) return { adapter: "evm", address: evmAddress.toLowerCase() };
  const solanaAddress = getActiveSolanaAddress();
  return solanaAddress ? { adapter: "solana", address: solanaAddress } : undefined;
}

/** Read the persisted transaction history for the active connected wallet. */
const STELLAR_HISTORY_OWNER_PEPPER = "cordy:stellar:history:v1";

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function buildStellarOwnerKey(address: string): Promise<string> {
  const normalized = address.trim();
  const data = new TextEncoder().encode(`${STELLAR_HISTORY_OWNER_PEPPER}:${normalized}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return toHex(new Uint8Array(digest));
}

export async function getCordyTxHistory(): Promise<CordyTxHistoryEntry[]> {
  const owner = getActiveHistoryOwner();
  if (!owner) return [];
  if (owner.adapter === "stellar") {
    try {
      const ownerKey = await buildStellarOwnerKey(owner.address);
      const saved = JSON.parse(window.localStorage.getItem(STELLAR_HISTORY_KEY) || "[]") as CordyStellarTransactionHistoryEntry[];
      return Array.isArray(saved) ? saved.filter((entry) => entry?.adapter === "stellar" && entry.ownerKey === ownerKey) : [];
    } catch {
      return [];
    }
  }
  return selectAllTransactions(getCordyPulsarStore().getState().transactionsPool).filter((entry): entry is PulsarTransactionHistoryEntry => {
    if (entry.adapter !== owner.adapter) return false;
    return owner.adapter === "evm"
      ? entry.from.toLowerCase() === owner.address
      : entry.from === owner.address;
  });
}

/** Persist a Stellar submission alongside the EVM and Solana Pulsar history. */
export async function recordStellarTransactionInHistory({
  hash,
  from,
  networkPassphrase,
  title,
  type,
  description,
  pending = false,
  status,
}: {
  hash: string;
  from: string;
  networkPassphrase: string;
  title: string;
  type: string;
  description?: string;
  pending?: boolean;
  status?: TransactionStatus;
}): Promise<void> {
  if (typeof window === "undefined" || !hash || !from) return;
  const now = Math.floor(Date.now() / 1000);
  const terminalStatus = status ?? (pending ? undefined : TransactionStatus.Success);
  try {
    const ownerKey = await buildStellarOwnerKey(from);
    const entry: CordyStellarTransactionHistoryEntry = {
      adapter: "stellar",
      tracker: "stellar-horizon",
      txKey: hash,
      hash,
      chainId: `stellar:${networkPassphrase === "Public Global Stellar Network ; September 2015" ? "mainnet" : networkPassphrase === "Test SDF Network ; September 2015" ? "testnet" : "custom"}`,
      ownerKey,
      type,
      title,
      ...(description ? { description } : {}),
      pending,
      ...(terminalStatus ? { status: terminalStatus } : {}),
      localTimestamp: now,
      ...(!pending ? { finishedTimestamp: now, isError: terminalStatus === TransactionStatus.Failed } : {}),
      connectorType: window.localStorage.getItem("cordy_minikit_stellar_wallet_source") === "walletconnect" ? "stellar:walletconnect" : "stellar:extension",
    };
    const saved = JSON.parse(window.localStorage.getItem(STELLAR_HISTORY_KEY) || "[]") as CordyStellarTransactionHistoryEntry[];
    const entries = Array.isArray(saved) ? saved.filter((item) => item?.txKey !== hash || item.ownerKey !== ownerKey) : [];
    entries.push(entry);
    window.localStorage.setItem(STELLAR_HISTORY_KEY, JSON.stringify(entries.slice(-500)));
  } catch (error) {
    console.error("[Cordy] Could not persist Stellar transaction history.", error);
  }
}

/** Clear persisted transaction history entries for the active connected wallet. */
export async function clearCordyTxHistory(): Promise<void> {
  const owner = getActiveHistoryOwner();
  if (owner?.adapter === "stellar") {
    try {
      const ownerKey = await buildStellarOwnerKey(owner.address);
      const saved = JSON.parse(window.localStorage.getItem(STELLAR_HISTORY_KEY) || "[]") as CordyStellarTransactionHistoryEntry[];
      window.localStorage.setItem(STELLAR_HISTORY_KEY, JSON.stringify(Array.isArray(saved) ? saved.filter((entry) => entry?.ownerKey !== ownerKey) : []));
    } catch {
      window.localStorage.removeItem(STELLAR_HISTORY_KEY);
    }
    return;
  }
  const store = getCordyPulsarStore();
  const entries = await getCordyTxHistory();
  for (const entry of entries) {
    store.getState().removeTxFromPool(entry.txKey);
  }
}

/** Record an EVM transaction in the Pulsar history store and start background tracking. */
export function recordEvmTxInPulsarHistory({
  hash,
  chainId,
  title,
  description,
  type = "evm",
}: {
  hash: string;
  chainId: number;
  title: string;
  description?: string;
  type?: string;
}): void {
  if (typeof window === "undefined") return;
  const store = getCordyPulsarStore();
  const state = store.getState();
  const wagmiConfig = getActiveWagmiConfig();
  const current = wagmiConfig.state.current;
  const connection = current ? wagmiConfig.state.connections.get(current) : undefined;
  const from = connection?.accounts[0] ?? "0x0000000000000000000000000000000000000000";

  void state.addTxToPool({
    adapter: "evm" as EvmTransaction["adapter"],
    tracker: TransactionTracker.Ethereum,
    txKey: hash as Hex,
    chainId,
    from,
    type,
    title,
    ...(description ? { description } : {}),
    pending: true,
    localTimestamp: Math.floor(Date.now() / 1000),
    connectorType: connection?.connector.name ? `evm:${connection.connector.name.toLowerCase()}` : "evm:unknown",
  }).then(() => state.initializeTransactionsPool()).catch((error: unknown) => {
    console.error("[Cordy] Could not start the EVM transaction history tracker.", error);
  });
}

/** Record a Solana transaction in the Pulsar history store and return the created entry. */
export function recordSolanaTxInPulsarHistory({
  signature,
  cluster,
  title,
  description,
  type = "solana",
}: {
  signature: string;
  cluster: "mainnet" | "devnet" | "testnet";
  title: string;
  description?: string;
  type?: string;
}): SolanaTransaction | undefined {
  if (typeof window === "undefined") return undefined;
  const store = getCordyPulsarStore();
  const state = store.getState();
  const from = getActiveSolanaAddress() ?? "11111111111111111111111111111111";
  const tx: SolanaTransaction = {
    adapter: "solana" as SolanaTransaction["adapter"],
    tracker: TransactionTracker.Solana,
    txKey: signature,
    chainId: `solana:${cluster}`,
    from,
    type,
    title,
    ...(description ? { description } : {}),
    pending: true,
    localTimestamp: Math.floor(Date.now() / 1000),
    connectorType: "solana:wallet-standard",
  };
  void state.addTxToPool(tx);
  return tx;
}
