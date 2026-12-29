export declare function isStellarEnvironmentConfigured(): boolean;
export type StellarBalanceAsset = {
    symbol: string;
    type: "native";
    networkPassphrase?: string;
} | {
    symbol: string;
    type: "credit";
    code: string;
    issuer: string;
    networkPassphrase?: string;
};
export type StellarBalanceOptions = {
    assetSymbol?: string;
    asset?: StellarBalanceAsset;
    assets?: StellarBalanceAsset[];
    horizonUrl?: string;
    networkPassphrase?: string;
    /** Skip extension network discovery when the caller already selected the network (for example, a WalletConnect session). */
    checkWalletNetwork?: boolean;
};
export type StellarBalanceResult = {
    address: string;
    network: string;
    networkPassphrase: string;
    balance: string;
    asset: string;
    /** Whether the account has the selected classic asset trustline. Native XLM is always ready. */
    trustline: boolean;
};
/** Shared Stellar account balance reader for wallet status and Cordy APIs. */
export default function loadStellarBalance(accountId: string, options?: StellarBalanceOptions): Promise<StellarBalanceResult>;
//# sourceMappingURL=loadStellarBalance.d.ts.map