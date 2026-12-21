import { type EvmTransaction, type SolanaTransaction } from "@tuwaio/pulsar-core";
export type CordyTxHistoryEntry = EvmTransaction | SolanaTransaction;
export declare function getCordyPulsarStore(): any;
/** Read the persisted transaction history for the active connected wallet. */
export declare function getCordyTxHistory(): CordyTxHistoryEntry[];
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
//# sourceMappingURL=pulsarTxHistory.d.ts.map