type SolanaCluster = "mainnet" | "devnet" | "testnet";
export declare function validateSolanaCctpWallet(cluster: SolanaCluster): void;
export declare function solanaCctpBurn(params: {
    amount: bigint;
    mint: string;
    destinationDomain: number;
    evmRecipient: string;
    cluster: SolanaCluster;
    rpcUrl: string;
    onSubmitted?: (signature: string) => void;
}): Promise<string>;
export declare function solanaCctpReceive(params: {
    message: string;
    attestation: string;
    mint: string;
    recipient: string;
    remoteDomain: number;
    cluster: SolanaCluster;
    rpcUrl: string;
}): Promise<string>;
export {};
//# sourceMappingURL=solanaCctp.d.ts.map