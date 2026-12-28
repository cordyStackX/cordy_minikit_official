"use client";
import { createPulsarStore, selectAllTransactions, TransactionTracker, TransactionStatus, } from "@tuwaio/pulsar-core";
import { pulsarEvmAdapter } from "@tuwaio/pulsar-evm";
import { pulsarSolanaAdapter } from "@tuwaio/pulsar-solana";
import { sha256, toBytes } from "viem";
import { getActiveWagmiConfig } from "../config/walletConfig";
import { getActiveConsWallet, getActiveSolanaAddress, getCordyRuntimeConfig } from "../client/runtimeConfig";
const STELLAR_HISTORY_KEY = "cordy_minikit_stellar_tx_history";
const STELLAR_WALLET_KEY = "cordy_minikit_stellar_wallet";
const ACTIVE_WALLET_SESSION_KEY = "cordy_minikit_active_wallet_session";
let cachedStore;
let cachedConfig;
export function getCordyPulsarStore() {
    const wagmiConfig = getActiveWagmiConfig();
    if (!cachedStore || cachedConfig !== wagmiConfig) {
        cachedConfig = wagmiConfig;
        const solanaCluster = getCordyRuntimeConfig()?.solanaNetwork?.cluster ?? "mainnet";
        const solanaRpcUrl = getCordyRuntimeConfig()?.solanaNetwork?.rpcUrl;
        cachedStore = createPulsarStore({
            name: "cordy_minikit_pulsar_tx_history",
            adapter: [
                pulsarEvmAdapter(wagmiConfig, wagmiConfig.chains),
                pulsarSolanaAdapter({
                    rpcUrls: solanaRpcUrl ? { [solanaCluster]: solanaRpcUrl } : {},
                }),
            ],
        });
        void cachedStore.getState().initializeTransactionsPool?.();
    }
    return cachedStore;
}
function getActiveHistoryOwner() {
    if (typeof window === "undefined")
        return undefined;
    const activeSession = window.localStorage.getItem(ACTIVE_WALLET_SESSION_KEY);
    const activeConsWallet = getActiveConsWallet();
    if (activeSession === "stellar" || (!activeSession && activeConsWallet?.chain === "stellar")) {
        if (activeConsWallet?.chain === "stellar")
            return { adapter: "stellar", address: activeConsWallet.address };
        try {
            const saved = JSON.parse(window.localStorage.getItem(STELLAR_WALLET_KEY) || "null");
            if (typeof saved?.address === "string" && saved.address)
                return { adapter: "stellar", address: saved.address };
        }
        catch { /* Ignore malformed wallet state. */ }
        return undefined;
    }
    if (activeSession === "solana") {
        const solanaAddress = getActiveSolanaAddress();
        return solanaAddress ? { adapter: "solana", address: solanaAddress } : undefined;
    }
    const wagmiConfig = getActiveWagmiConfig();
    const current = wagmiConfig.state.current;
    const evmAddress = current ? wagmiConfig.state.connections.get(current)?.accounts[0] : undefined;
    if (evmAddress)
        return { adapter: "evm", address: evmAddress.toLowerCase() };
    const solanaAddress = getActiveSolanaAddress();
    return solanaAddress ? { adapter: "solana", address: solanaAddress } : undefined;
}
const STELLAR_HISTORY_OWNER_PEPPER = "cordy:stellar:history:v1";
function buildStellarOwnerKey(address) {
    return sha256(toBytes(`${STELLAR_HISTORY_OWNER_PEPPER}:${address.trim()}`)).slice(2);
}
/** Read saved Stellar entries, converting old ones that stored a plain `from` address. */
function readStellarHistory(address) {
    const saved = JSON.parse(window.localStorage.getItem(STELLAR_HISTORY_KEY) || "[]");
    if (!Array.isArray(saved))
        return [];
    let changed = false;
    const entries = saved.map((entry) => {
        if (entry?.ownerKey || entry?.from !== address)
            return entry;
        changed = true;
        const { from: _from, ...rest } = entry;
        return { ...rest, ownerKey: buildStellarOwnerKey(address) };
    });
    if (changed)
        window.localStorage.setItem(STELLAR_HISTORY_KEY, JSON.stringify(entries));
    return entries;
}
/** Read the persisted transaction history for the active connected wallet. */
export function getCordyTxHistory() {
    const owner = getActiveHistoryOwner();
    if (!owner)
        return [];
    if (owner.adapter === "stellar") {
        try {
            const ownerKey = buildStellarOwnerKey(owner.address);
            return readStellarHistory(owner.address).filter((entry) => entry?.adapter === "stellar" && entry.ownerKey === ownerKey);
        }
        catch {
            return [];
        }
    }
    return selectAllTransactions(getCordyPulsarStore().getState().transactionsPool).filter((entry) => {
        if (entry.adapter !== owner.adapter)
            return false;
        return owner.adapter === "evm"
            ? entry.from.toLowerCase() === owner.address
            : entry.from === owner.address;
    });
}
/** Persist a Stellar submission alongside the EVM and Solana Pulsar history. */
export function recordStellarTransactionInHistory({ hash, from, networkPassphrase, title, type, description, pending = false, status, }) {
    if (typeof window === "undefined" || !hash || !from)
        return;
    const now = Math.floor(Date.now() / 1000);
    const terminalStatus = status ?? (pending ? undefined : TransactionStatus.Success);
    try {
        const ownerKey = buildStellarOwnerKey(from);
        const entry = {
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
        const saved = readStellarHistory(from);
        const entries = saved.filter((item) => item?.txKey !== hash || item.ownerKey !== ownerKey);
        entries.push(entry);
        window.localStorage.setItem(STELLAR_HISTORY_KEY, JSON.stringify(entries.slice(-500)));
    }
    catch (error) {
        console.error("[Cordy] Could not persist Stellar transaction history.", error);
    }
}
/** Clear persisted transaction history entries for the active connected wallet. */
export function clearCordyTxHistory() {
    const owner = getActiveHistoryOwner();
    if (owner?.adapter === "stellar") {
        try {
            const ownerKey = buildStellarOwnerKey(owner.address);
            const saved = readStellarHistory(owner.address);
            window.localStorage.setItem(STELLAR_HISTORY_KEY, JSON.stringify(saved.filter((entry) => entry?.ownerKey !== ownerKey)));
        }
        catch {
            window.localStorage.removeItem(STELLAR_HISTORY_KEY);
        }
        return;
    }
    const store = getCordyPulsarStore();
    const entries = getCordyTxHistory();
    for (const entry of entries) {
        store.getState().removeTxFromPool(entry.txKey);
    }
}
/** Record an EVM transaction in the Pulsar history store and start background tracking. */
export function recordEvmTxInPulsarHistory({ hash, chainId, title, description, type = "evm", }) {
    if (typeof window === "undefined")
        return;
    const store = getCordyPulsarStore();
    const state = store.getState();
    const wagmiConfig = getActiveWagmiConfig();
    const current = wagmiConfig.state.current;
    const connection = current ? wagmiConfig.state.connections.get(current) : undefined;
    const from = connection?.accounts[0] ?? "0x0000000000000000000000000000000000000000";
    void state.addTxToPool({
        adapter: "evm",
        tracker: TransactionTracker.Ethereum,
        txKey: hash,
        chainId,
        from,
        type,
        title,
        ...(description ? { description } : {}),
        pending: true,
        localTimestamp: Math.floor(Date.now() / 1000),
        connectorType: connection?.connector.name ? `evm:${connection.connector.name.toLowerCase()}` : "evm:unknown",
    }).then(() => state.initializeTransactionsPool()).catch((error) => {
        console.error("[Cordy] Could not start the EVM transaction history tracker.", error);
    });
}
/** Record a Solana transaction in the Pulsar history store and return the created entry. */
export function recordSolanaTxInPulsarHistory({ signature, cluster, title, description, type = "solana", }) {
    if (typeof window === "undefined")
        return undefined;
    const store = getCordyPulsarStore();
    const state = store.getState();
    const from = getActiveSolanaAddress() ?? "11111111111111111111111111111111";
    const tx = {
        adapter: "solana",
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
