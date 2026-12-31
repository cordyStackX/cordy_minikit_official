import { xdr } from "@stellar/stellar-sdk";
import { type InterfaceAbi } from "ethers";
import type { CordyConfigInput } from "./runtimeConfig";
export type { CordyAssetsConfig, CordyBridgeConfig, CordyBridgeFileConfig, CordyBridgeNetworkConfig, CordyBridgeRouteConfig, CordyConfigInput, CordyEvmConfig, CordyNonEvmConfig, CordyWalletConfig, CordyWalletFamilies, EvmAssetConfig, EvmAssetRegistry, EvmNetworkConfig, SolanaAssetConfig, SolanaNetworkConfig, StellarAssetConfig, StellarNetworkConfig } from "./runtimeConfig";
export { mergeCordyConfig } from "./runtimeConfig";
export type CordyTransferOptions = {
    /** Asset symbol from the configured JSON registry. */
    asset?: string;
    memo?: string;
};
export type CordyEvmNetworkSelector = number | string;
export type CordyTransferResult = {
    success: boolean;
    asset?: string;
    network?: "evm" | "stellar" | "solana";
    transactionHash?: string;
    error?: string;
};
export type CordyBalanceOptions = {
    /** Asset symbol from the configured JSON registry. Defaults to the first configured EVM token or Stellar XLM. */
    asset?: string;
    /** Optional EVM network selector (chain ID or configured network name). Reads via RPC without switching the wallet. */
    network?: CordyEvmNetworkSelector;
};
export type CordyBalanceResult = {
    success: boolean;
    network?: string;
    balance?: string;
    asset?: string;
    /** Stellar only: whether the selected classic asset trustline exists (native XLM is always true). */
    trustline?: boolean;
    /** True only when the connected wallet used a supported post-quantum signing path; false means classic signing or no PQ signing path. */
    postQuantum?: boolean;
    error?: string;
};
export type CordySwapResult = {
    success: boolean;
    network?: "evm" | "stellar" | "solana";
    from?: string;
    to?: string;
    amountIn?: string;
    estimatedAmountOut?: string;
    version?: "v2" | "v3";
    feeTier?: number;
    transactionHash?: string;
    error?: string;
};
export type CordySwapOptions = {
    /** EVM only: select one router family or compare configured V2 and V3 quotes. Defaults to auto. */
    version?: "auto" | "v2" | "v3";
    /** Restrict this call's V3 quote search to these fee tiers. Defaults to the network's configured feeTiers. */
    feeTiers?: number[];
};
export type CordySorobanArgument = {
    type: "address";
    role?: string;
    value: string;
} | {
    type: "bool";
    role?: string;
    value: boolean;
} | {
    type: "i128" | "u64";
    role?: string;
    value: string | bigint;
} | {
    type: "string";
    role?: string;
    value: string;
} | {
    type: "u32";
    role?: string;
    value: number;
};
export type CordyStellarContractCallOptions = {
    /** Stellar Soroban contract call (the default network for backwards compatibility). */
    network?: "stellar";
    /** Soroban contract ID. Defaults to stellarNetwork.contractId when configured. */
    contractId?: string;
    /** Public contract method to invoke. */
    method: string;
    /** Typed Soroban values in the method's declared argument order. */
    args?: Array<CordySorobanArgument | xdr.ScVal>;
    /** Simulate and decode the return value without signing or submitting a transaction. */
    readOnly?: boolean;
    /** Seconds before the signed transaction expires. Defaults to 120. */
    timeoutSeconds?: number;
};
export type CordyEvmContractCallOptions = {
    network: "evm";
    /** Configured EVM chain ID or network name. Defaults to the connected wallet's network. */
    chainId?: CordyEvmNetworkSelector;
    contractAddress: string;
    abi: InterfaceAbi;
    method: string;
    args?: unknown[];
    /** Simulate using the configured RPC without prompting the wallet. */
    readOnly?: boolean;
    /** Native currency value for payable methods, in wei. */
    value?: string | bigint;
};
export type CordySolanaContractAccount = {
    address: string;
    isSigner?: boolean;
    isWritable?: boolean;
};
export type CordySolanaContractCallOptions = {
    network: "solana";
    /** Program address. Solana programs need an IDL/ABI to encode method arguments. */
    programId: string;
    /** Human-readable method label used in transaction history. */
    method: string;
    /** Instruction data encoded as an even-length 0x-prefixed hex string. */
    instructionData: string;
    accounts?: CordySolanaContractAccount[];
    /** Simulate the instruction without signing or submitting it. */
    readOnly?: boolean;
};
export type CordyContractCallOptions = CordyStellarContractCallOptions | CordyEvmContractCallOptions | CordySolanaContractCallOptions;
export type CordyContractCallResult = {
    success: boolean;
    network?: "stellar" | "evm" | "solana";
    contractId?: string;
    contractAddress?: string;
    programId?: string;
    method?: string;
    transactionHash?: string;
    status?: "simulated" | "submitted" | "confirmed";
    returnValue?: unknown;
    warning?: string;
    error?: string;
};
export type CordyBridgeSide = "internal" | "external";
export type CordyBridgeOptions = {
    /** Select a configured route. Required when assets.bridge.routes contains multiple routes. */
    routeId?: string;
};
export type CordyBurnRecoveryOptions = {
    burnTransactionHash: string;
    routeId: string;
};
export type CordyBridgeResult = {
    success: boolean;
    asset?: string;
    from?: CordyBridgeSide;
    to?: CordyBridgeSide;
    fromNetwork?: string;
    toNetwork?: string;
    routeId?: string;
    routeName?: string;
    amount?: string;
    recipient?: string;
    /** Connected Cordy wallet address used to partition this local recovery record. */
    ownerAddress?: string;
    approvalTransactionHash?: string;
    transactionHash?: string;
    status?: "submitted" | "pending" | "burned";
    burnTransactionHash?: string;
    error?: string;
    errorDetail?: string;
    warning?: string;
};
export declare function configureCordyAssets(input: CordyConfigInput): void;
/** Bridge a configured asset using the connected wallet for the destination network. */
export declare function cordy_bridge(amount: number | string, from: CordyBridgeSide, to: CordyBridgeSide, recipientOrOptions?: string | CordyBridgeOptions, legacyOptions?: CordyBridgeOptions): Promise<CordyBridgeResult>;
/** Verify a burn, restore its local record, and continue its supported destination claim/resume step. */
export declare function cordy_burn_recovery(options: CordyBurnRecoveryOptions): Promise<CordyBridgeResult>;
/** Read the full-precision balance for the active wallet and selected asset. */
export declare function cordy_balance(options?: CordyBalanceOptions): Promise<CordyBalanceResult>;
export declare function cordy_balance(asset: string, network: CordyEvmNetworkSelector): Promise<CordyBalanceResult>;
/** Call a Soroban contract, EVM contract, or Solana program through the active wallet. */
export declare function cordy_contracts(options: CordyContractCallOptions): Promise<CordyContractCallResult>;
/** Swap configured assets using the active wallet; EVM calls may select a configured network. */
export declare function cordy_swap(amount: number | string, from: string, to: string, tolerancePercent?: number, options?: CordySwapOptions): Promise<CordySwapResult>;
export declare function cordy_swap(amount: number | string, network: CordyEvmNetworkSelector, from: string, to: string, tolerancePercent?: number, options?: CordySwapOptions): Promise<CordySwapResult>;
/** Configure a caller-owned JSON asset registry (unified or separated) before requesting transfers. */
export declare function cordy_configure(options: CordyConfigInput): void;
/** Send a configured asset using the active wallet; EVM calls may select a configured network. */
export declare function cordy_transfer(amount: number | string, recipient: string, options?: CordyTransferOptions): Promise<CordyTransferResult>;
export declare function cordy_transfer(amount: number | string, recipient: string, network: CordyEvmNetworkSelector, options?: CordyTransferOptions): Promise<CordyTransferResult>;
//# sourceMappingURL=transfer.d.ts.map