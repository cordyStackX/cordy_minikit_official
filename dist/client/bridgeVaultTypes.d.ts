export type CordyBridgeVaultOwner = {
    address: string;
    chain: "evm" | "stellar" | "solana";
};
export type CordyBridgeVaultRecord = {
    /** Connected Cordy wallet address used to partition local recovery storage. */
    ownerAddress?: string;
    burnTransactionHash: string;
    from: "internal" | "external";
    to: "internal" | "external";
    routeId: string;
    routeName?: string;
    amount: string;
    recipient: string;
    asset: string;
    fromNetwork: string;
    toNetwork: string;
    fromNetworkType: "evm" | "stellar" | "solana";
    toNetworkType: "evm" | "stellar" | "solana";
    status: "pending" | "ready_to_mint";
    createdAt?: string;
    mintTransactionHash?: string;
};
/** Implement with a durable database or key/value store in the host app. */
export type CordyBridgeVaultStore = {
    list(owner: CordyBridgeVaultOwner): Promise<CordyBridgeVaultRecord[]>;
    put(owner: CordyBridgeVaultOwner, record: CordyBridgeVaultRecord): Promise<void>;
    remove(owner: CordyBridgeVaultOwner, burnTransactionHash: string): Promise<void>;
};
//# sourceMappingURL=bridgeVaultTypes.d.ts.map