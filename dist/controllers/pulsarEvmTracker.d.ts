export type PulsarEvmTrackedResult = {
    hash: string;
    status: "success" | "reverted";
};
/** Track an already-submitted EVM transaction hash using @tuwaio/pulsar-evm's standalone evmTracker. */
export declare function trackEvmTransactionWithPulsar({ hash, chainId, label, receiptAttempts, }: {
    hash: string;
    chainId: number;
    label?: string;
    receiptAttempts?: number;
}): Promise<PulsarEvmTrackedResult>;
//# sourceMappingURL=pulsarEvmTracker.d.ts.map