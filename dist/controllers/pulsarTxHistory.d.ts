import { TransactionStatus, type EvmTransaction, type SolanaTransaction } from "@tuwaio/pulsar-core";
export type CordyStellarTransactionHistoryEntry = {
    adapter: "stellar";
    tracker: "stellar-horizon";
    txKey: string;
    hash: string;
    chainId: string;
    from: string;
    type: string;
    title: string;
    description?: string;
    pending: boolean;
    status: TransactionStatus | "Pending";
    localTimestamp: number;
    finishedTimestamp?: number;
    connectorType: string;
};
type PulsarTransactionHistoryEntry = EvmTransaction | SolanaTransaction;
export type CordyTxHistoryEntry = PulsarTransactionHistoryEntry | CordyStellarTransactionHistoryEntry;
export declare function getCordyPulsarStore(): any;
/** Read the persisted transaction history for the active connected wallet. */
export declare function getCordyTxHistory(): CordyTxHistoryEntry[];
/** Persist a Stellar submission alongside the EVM and Solana Pulsar history. */
export declare function recordStellarTransactionInHistory({ hash, from, networkPassphrase, title, type, description, status, }: {
    hash: string;
    from: string;
    networkPassphrase: string;
    title: string;
    type: string;
    description?: string;
    status?: TransactionStatus | "Pending";
}): void;
/** Clear persisted transaction history entries for the active connected wallet. */
export declare function clearCordyTxHistory(): void;
/** Record an EVM transaction in the Pulsar history store and start background tracking. */
export declare function recordEvmTxInPulsarHistory({ hash, chainId, title, description, type, }: {
    hash: string;
    chainId: number;
    title: string;
    description?: string;
    type?: string;
}): void;
/** Record a Solana transaction in the Pulsar history store and return the created entry. */
export declare function recordSolanaTxInPulsarHistory({ signature, cluster, title, description, type, }: {
    signature: string;
    cluster: "mainnet" | "devnet" | "testnet";
    title: string;
    description?: string;
    type?: string;
}): SolanaTransaction | undefined;
export {};
//# sourceMappingURL=pulsarTxHistory.d.ts.map