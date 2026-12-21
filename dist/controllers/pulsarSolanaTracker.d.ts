/** Track an already-submitted Solana transaction signature using @tuwaio/pulsar-solana. */
export declare function trackSolanaTransactionWithPulsar({ signature, rpcUrl, cluster, label, }: {
    signature: string;
    rpcUrl: string;
    cluster: "mainnet" | "devnet" | "testnet";
    label?: string;
}): Promise<{
    signature: string;
}>;
//# sourceMappingURL=pulsarSolanaTracker.d.ts.map