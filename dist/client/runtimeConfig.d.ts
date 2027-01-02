/** Public app configuration provided to ProvidersClientWrapper as JSON. */
export type EvmAssetConfig = {
    symbol: string;
    type?: "native" | "erc20";
    contractAddress?: string;
    decimals?: number;
    rpcUrl?: string;
};
export type EvmAssetRegistry = Record<string, EvmAssetConfig[]>;
export type EvmNetworkConfig = {
    chainId: number;
    name: string;
    nativeCurrency: {
        name: string;
        symbol: string;
        decimals: number;
    };
    rpcUrl: string;
    blockExplorerUrl?: string;
    swapRouterAddress?: string;
    /** Optional Uniswap V3-compatible deployment for this chain. */
    swapV3?: {
        routerAddress: string;
        quoterAddress: string;
        feeTiers?: number[];
        /** Defaults to the original Uniswap SwapRouter tuple with a deadline. */
        routerType?: "swapRouter" | "swapRouter02";
    };
    wrappedNativeTokenAddress?: string;
};
export type CordyBridgeNetworkConfig = {
    networkType: "evm" | "stellar" | "solana";
    chainId?: number;
    cluster?: "mainnet" | "devnet" | "testnet";
    rpcUrl?: string;
    domain?: number;
    networkName: string;
    bridgeAddress?: string;
    tokenAddress?: string;
    assetSymbol: string;
    tokenMessenger?: string;
    messageTransmitter?: string;
    tokenMessengerMinter?: string;
    cctpForwarder?: string;
    tokenIssuer?: string;
    /** Optional strict minimum: the bridge rejects amounts less than or equal to this value. */
    minimumAmountExclusive?: string;
    stellarMemo?: string;
};
export type CordyBridgeConfig = {
    /** Available bridge routes. Configure each supported pair as a separate route. */
    routes?: CordyBridgeRouteConfig[];
    /** Legacy single-route fields; new configurations should use routes. */
    resourceId?: string;
    internal?: CordyBridgeNetworkConfig;
    external?: CordyBridgeNetworkConfig;
};
export type CordyBridgeRouteConfig = {
    id: string;
    name: string;
    protocol?: "custom" | "cctp";
    /** Shared bytes32 resource identifier registered by the bridge validators. */
    resourceId?: string;
    internal: CordyBridgeNetworkConfig;
    external: CordyBridgeNetworkConfig;
};
export type StellarAssetConfig = {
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
export type StellarNetworkConfig = {
    horizonUrl: string;
    sorobanRpcUrl?: string;
    networkPassphrase: string;
    /** Optional Soroban contract ID used by app-specific contract integrations. */
    contractId?: string;
};
export type SolanaNetworkConfig = {
    cluster?: "mainnet" | "devnet" | "testnet";
    rpcUrl?: string;
    /** Devnet Whirlpool addresses. Token mints come from the `solana` asset list; Mainnet uses Jupiter. */
    orcaPools?: string[];
};
export type SolanaAssetConfig = {
    symbol: string;
    type: "native";
    decimals?: number;
    cluster?: "mainnet" | "devnet" | "testnet";
} | {
    symbol: string;
    type: "spl";
    mint: string;
    decimals: number;
    cluster?: "mainnet" | "devnet" | "testnet";
    programId?: string;
};
export type CordyWalletConfig = {
    walletConnectProjectId?: string;
    /** Public Google OAuth web client ID used by ConnectGoogleSign. */
    googleClientId?: string;
    /** Optional WalletConnect project override for Stellar/Varial; defaults to walletConnectProjectId. */
    stellarWalletConnectProjectId?: string;
    walletTheme?: "theme-1" | "theme-2";
    /** Prefer post-quantum wallet signing when a supported wallet exposes it. Defaults to false. */
    postQuantum?: boolean;
    /** Wallet families Cordy exposes and allows its client APIs to use. All are enabled by default. */
    wallets?: Partial<CordyWalletFamilies>;
};
export type CordyWalletFamilies = {
    evm: boolean;
    solana: boolean;
    stellar: boolean;
};
export declare const DEFAULT_CORDY_WALLETS: CordyWalletFamilies;
export type CordyEvmConfig = {
    networks?: EvmNetworkConfig[];
    /** EVM assets grouped by their network chain ID. */
    evm?: EvmAssetRegistry;
};
export type CordyNonEvmConfig = {
    stellarNetwork?: StellarNetworkConfig;
    stellar?: StellarAssetConfig[];
    solanaNetwork?: SolanaNetworkConfig;
    solana?: SolanaAssetConfig[];
};
export type CordyBridgeFileConfig = CordyBridgeConfig | {
    bridge?: CordyBridgeConfig;
};
export type CordyAssetsConfig = CordyWalletConfig & CordyEvmConfig & CordyNonEvmConfig & {
    bridge?: CordyBridgeConfig;
};
export type CordyConfigInput = {
    assets?: CordyAssetsConfig;
    config?: CordyWalletConfig;
    evm?: CordyEvmConfig;
    nonEvm?: CordyNonEvmConfig;
    non_evm?: CordyNonEvmConfig;
    bridge?: CordyBridgeFileConfig;
    wallets?: Partial<CordyWalletFamilies>;
    walletTheme?: "theme-1" | "theme-2";
    postQuantum?: boolean;
};
/** Merge separated config files (`config`, `evm`, `nonEvm`, `bridge`) or a unified `assets` object. */
export declare function mergeCordyConfig(input: CordyConfigInput): CordyAssetsConfig;
export declare function isCordyWalletEnabled(family: keyof CordyWalletFamilies): boolean;
export declare function setActiveConsWallet(wallet: {
    address: string;
    chain: "evm" | "stellar" | "solana";
} | null): void;
export declare function getActiveConsWallet(): {
    address: string;
    chain: "evm" | "stellar" | "solana";
} | null;
export declare function setActiveSolanaAddress(address: string | null): void;
export declare function getActiveSolanaAddress(): string | null;
export declare function setCordyRuntimeConfig(config: CordyAssetsConfig): void;
export declare function getCordyRuntimeConfig(): CordyAssetsConfig | undefined;
export declare function isEvmConfigReady(): boolean;
export declare function getConfiguredEvmAssets(assets: CordyAssetsConfig | undefined): Array<EvmAssetConfig & {
    chainId: number;
}>;
export declare function requireConfiguredEvmNetwork(assets: CordyAssetsConfig | undefined, chainId: number, networkName: string): EvmNetworkConfig;
export declare function isStellarConfigReady(): boolean;
//# sourceMappingURL=runtimeConfig.d.ts.map