"use client";
import { createPulsarStore, selectAllTransactions, TransactionTracker, } from "@tuwaio/pulsar-core";
import { pulsarEvmAdapter } from "@tuwaio/pulsar-evm";
import { pulsarSolanaAdapter } from "@tuwaio/pulsar-solana";
import { getActiveWagmiConfig } from "../config/walletConfig";
import { getActiveSolanaAddress, getCordyRuntimeConfig } from "../client/runtimeConfig";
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
    const activeSession = window.localStorage.getItem("cordy_minikit_active_wallet_session");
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
/** Read the persisted transaction history for the active connected wallet. */
export function getCordyTxHistory() {
    const owner = getActiveHistoryOwner();
    if (!owner)
        return [];
    return selectAllTransactions(getCordyPulsarStore().getState().transactionsPool).filter((entry) => {
        if (entry.adapter !== owner.adapter)
            return false;
        return owner.adapter === "evm"
            ? entry.from.toLowerCase() === owner.address
            : entry.from === owner.address;
    });
}
/** Clear persisted transaction history entries for the active connected wallet. */
export function clearCordyTxHistory() {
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
