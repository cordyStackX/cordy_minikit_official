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
  nativeCurrency: { name: string; symbol: string; decimals: number };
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

export type StellarAssetConfig =
  | { symbol: string; type: "native"; networkPassphrase?: string }
  | { symbol: string; type: "credit"; code: string; issuer: string; networkPassphrase?: string };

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

export type SolanaAssetConfig =
  | { symbol: string; type: "native"; decimals?: number; cluster?: "mainnet" | "devnet" | "testnet" }
  | { symbol: string; type: "spl"; mint: string; decimals: number; cluster?: "mainnet" | "devnet" | "testnet"; programId?: string };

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

export const DEFAULT_CORDY_WALLETS: CordyWalletFamilies = {
  evm: true,
  solana: true,
  stellar: true,
};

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

export type CordyBridgeFileConfig = CordyBridgeConfig | { bridge?: CordyBridgeConfig };

export type CordyAssetsConfig = CordyWalletConfig &
  CordyEvmConfig &
  CordyNonEvmConfig & {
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

function unwrapBridgeConfig(input: CordyBridgeFileConfig | undefined): CordyBridgeConfig | undefined {
  if (!input) return undefined;
  if ("bridge" in input && input.bridge && typeof input.bridge === "object") {
    return input.bridge;
  }
  return input as CordyBridgeConfig;
}

/** Merge separated config files (`config`, `evm`, `nonEvm`, `bridge`) or a unified `assets` object. */
export function mergeCordyConfig(input: CordyConfigInput): CordyAssetsConfig {
  const base = input.assets ?? {};
  const nonEvm = input.nonEvm ?? input.non_evm;
  const bridge = unwrapBridgeConfig(input.bridge) ?? base.bridge;

  return {
    ...base,
    ...input.config,
    ...(input.wallets !== undefined ? { wallets: input.wallets } : {}),
    ...(input.walletTheme !== undefined ? { walletTheme: input.walletTheme } : {}),
    ...(input.postQuantum !== undefined ? { postQuantum: input.postQuantum } : {}),
    ...input.evm,
    ...nonEvm,
    ...(bridge !== undefined ? { bridge } : {}),
  };
}

export function isCordyWalletEnabled(family: keyof CordyWalletFamilies): boolean {
  return getCordyRuntimeConfig()?.wallets?.[family] ?? DEFAULT_CORDY_WALLETS[family];
}

let activeConfig: CordyAssetsConfig | undefined;
let activeSolanaAddress: string | null = null;
let activeConsWallet: { address: string; chain: "evm" | "stellar" | "solana" } | null = null;

export function setActiveConsWallet(wallet: { address: string; chain: "evm" | "stellar" | "solana" } | null): void {
  activeConsWallet = wallet;
}

export function getActiveConsWallet(): { address: string; chain: "evm" | "stellar" | "solana" } | null {
  return activeConsWallet;
}

export function setActiveSolanaAddress(address: string | null): void {
  activeSolanaAddress = address;
}

export function getActiveSolanaAddress(): string | null {
  return activeSolanaAddress;
}

export function setCordyRuntimeConfig(config: CordyAssetsConfig): void {
  activeConfig = config;
}

export function getCordyRuntimeConfig(): CordyAssetsConfig | undefined {
  return activeConfig;
}

export function isEvmConfigReady(): boolean {
  return Boolean(
    activeConfig?.networks?.length &&
    activeConfig.evm &&
    Object.keys(activeConfig.evm).length > 0,
  );
}

export function getConfiguredEvmAssets(
  assets: CordyAssetsConfig | undefined,
): Array<EvmAssetConfig & { chainId: number }> {
  return Object.entries(assets?.evm ?? {}).flatMap(([chainId, entries]) =>
    entries.map((asset) => ({ ...asset, chainId: Number(chainId) })),
  );
}

export function requireConfiguredEvmNetwork(
  assets: CordyAssetsConfig | undefined,
  chainId: number,
  networkName: string,
): EvmNetworkConfig {
  const network = assets?.networks?.find((candidate) => candidate.chainId === chainId);
  if (!network) {
    const configured = (assets?.networks ?? []).map((candidate) => `${candidate.name} (${candidate.chainId})`).join(", ");
    throw new Error(
      `${networkName} (chain ID ${chainId}) is not configured in Cordy Minikit. ` +
      `Add it to assets.networks before using EVM assets. Configured networks: ${configured || "none"}.`,
    );
  }
  return network;
}

export function isStellarConfigReady(): boolean {
  return Boolean(
    activeConfig?.stellarNetwork?.horizonUrl &&
    activeConfig.stellarNetwork.networkPassphrase &&
    activeConfig.stellar?.length,
  );
}
