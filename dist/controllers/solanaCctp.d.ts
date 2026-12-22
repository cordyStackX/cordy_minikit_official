type SolanaCluster = "mainnet" | "devnet" | "testnet";
export declare function validateSolanaCctpWallet(cluster: SolanaCluster): void;
/** Check the Solana destination before the source EVM wallet can approve or burn. */
export declare function preflightSolanaCctpDestination(params: {
    mint: string;
    cluster: SolanaCluster;
    rpcUrl: string;
}): Promise<void>;
export declare function solanaCctpBurn(params: {
    amount: bigint;
    mint: string;
    destinationDomain: number;
    evmRecipient: string;
    cluster: SolanaCluster;
    rpcUrl: string;
    onSubmitted?: (signature: string) => void | Promise<void>;
}): Promise<string>;
export declare function solanaCctpBurnFailed(signature: string, rpcUrl: string): Promise<boolean>;
export declare function solanaCctpReceive(params: {
    message: string;
    attestation: string;
    mint: string;
    recipient: string;
    remoteDomain: number;
    cluster: SolanaCluster;
    rpcUrl: string;
}): Promise<{
    transactionHash?: string;
    alreadyReceived?: boolean;
}>;
export {};
//# sourceMappingURL=solanaCctp.d.ts.map