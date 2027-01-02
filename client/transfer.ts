"use client";

import { Asset, BASE_FEE, Contract as StellarContract, Horizon, Memo, nativeToScVal, Operation, rpc, scValToNative, StrKey, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import { getNetworkDetails, requestAccess, signTransaction as freighterSignTransaction } from "@stellar/varial-sdk";
import { BrowserProvider, Contract, formatUnits, isAddress, JsonRpcProvider, parseUnits, type Eip1193Provider, type InterfaceAbi } from "ethers";
import { address as toSolanaAddress, createSolanaRpc } from "@solana/kit";
import { getWallets } from "@wallet-standard/app";
import { Connection, PublicKey, SystemProgram, Transaction, TransactionInstruction, VersionedTransaction } from "@solana/web3.js";
import { TransactionStatus } from "@tuwaio/pulsar-core";
import { getActiveWagmiConfig } from "../config/walletConfig";
import { readTokenBalance } from "../controllers/Get_Balance";
import loadStellarBalance from "../controllers/loadStellarBalance";
import { cctpBridge, cctpIsEvmBurnFailed, cctpIsEvmToEvmAttestationReady, cctpIsSolanaBurnFailed, cctpIsStellarBurnFailed, cctpIsStellarToEvmAttestationReady, cctpRecoverBurn, cctpResumeEvmToEvm, cctpResumeEvmToSolana, cctpResumeEvmToStellar, cctpResumeStellarToEvm, disconnectCctpEvmWallets, getStellarCctpRecoveryRecords, removeStellarCctpRecoveryRecord } from "../controllers/cctpBridge";
import { trackEvmTransactionWithPulsar } from "../controllers/pulsarEvmTracker";
import { trackSolanaTransactionWithPulsar } from "../controllers/pulsarSolanaTracker";
import { recordStellarTransactionInHistory } from "../controllers/pulsarTxHistory";
import tokenAbi from "../config/ERC20_ABI.json";
import { setCordyRuntimeConfig } from "./runtimeConfig";
import { cordy_findBridgeVaultRecord, cordy_removeBridgeVaultRecord } from "./bridgeVaultApi";
import type { CordyBridgeVaultRecord } from "./bridgeVaultTypes";
import { waitForBridgeEvmWallet } from "../controllers/bridgeWalletSession";
import { getActiveSolanaAddress, getConfiguredEvmAssets, isCordyWalletEnabled, mergeCordyConfig, requireConfiguredEvmNetwork } from "./runtimeConfig";
import type { CordyAssetsConfig, CordyBridgeFileConfig, CordyBridgeRouteConfig, CordyConfigInput, CordyEvmConfig, CordyNonEvmConfig, CordyWalletConfig, EvmAssetConfig, EvmNetworkConfig, SolanaAssetConfig, StellarAssetConfig } from "./runtimeConfig";

export type { CordyAssetsConfig, CordyBridgeConfig, CordyBridgeFileConfig, CordyBridgeNetworkConfig, CordyBridgeRouteConfig, CordyConfigInput, CordyEvmConfig, CordyNonEvmConfig, CordyWalletConfig, CordyWalletFamilies, EvmAssetConfig, EvmAssetRegistry, EvmNetworkConfig, SolanaAssetConfig, SolanaNetworkConfig, StellarAssetConfig, StellarNetworkConfig } from "./runtimeConfig";
export { mergeCordyConfig } from "./runtimeConfig";

const ACTIVE_WALLET_SESSION_KEY = "cordy_minikit_active_wallet_session";
const STELLAR_WALLET_STORAGE_KEY = "cordy_minikit_stellar_wallet";
const MOBILE_STELLAR_SOURCE_KEY = "cordy_minikit_stellar_wallet_source";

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

export type CordySorobanArgument =
  | { type: "address"; role?: string; value: string }
  | { type: "bool"; role?: string; value: boolean }
  | { type: "i128" | "u64"; role?: string; value: string | bigint }
  | { type: "string"; role?: string; value: string }
  | { type: "u32"; role?: string; value: number };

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

function encodeSorobanArgument(argument: CordySorobanArgument | xdr.ScVal): xdr.ScVal {
  if (typeof argument === "object" && argument !== null && "value" in argument && typeof argument.type === "string") {
    switch (argument.type) {
      case "address":
      case "bool":
      case "string":
        return nativeToScVal(argument.value, { type: argument.type });
      case "i128":
      case "u64":
        return nativeToScVal(BigInt(argument.value), { type: argument.type });
      case "u32":
        if (!Number.isInteger(argument.value) || argument.value < 0 || argument.value > 0xffffffff) {
          throw new Error("Soroban u32 arguments must be an integer from 0 through 4294967295.");
        }
        return nativeToScVal(argument.value, { type: argument.type });
    }
  }
  return argument as xdr.ScVal;
}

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

// Bridge deployments and tokens are supplied through the app's bridge configuration.
const BRIDGE_ERC20_ABI = [
  "function allowance(address owner,address spender) view returns (uint256)",
  "function approve(address spender,uint256 amount) returns (bool)",
  "function balanceOf(address owner) view returns (uint256)",
  "function decimals() view returns (uint8)",
];
const BOT_BRIDGE_ABI = [
  "function deposit(uint256 destinationChainId,bytes32 resourceId,address recipient,uint256 amount) payable",
];

let configuredAssets: CordyAssetsConfig | undefined;

export function configureCordyAssets(input: CordyConfigInput): void {
  const assets = mergeCordyConfig(input);
  if (
    (assets.networks !== undefined && !Array.isArray(assets.networks)) ||
    (assets.evm !== undefined && (assets.evm === null || Array.isArray(assets.evm) || typeof assets.evm !== "object")) ||
    (assets.stellar !== undefined && !Array.isArray(assets.stellar)) ||
    (assets.solana !== undefined && !Array.isArray(assets.solana))
  ) {
    throw new Error('Cordy Minikit: "networks", "stellar", and "solana" must be arrays; "evm" must be grouped by chain ID.');
  }
  configuredAssets = {
    networks: (assets.networks ?? []).map((network) => ({ ...network, nativeCurrency: { ...network.nativeCurrency } })),
    evm: Object.fromEntries(Object.entries(assets.evm ?? {}).map(([chainId, entries]) => [
      chainId,
      entries.map((asset) => ({ ...asset })),
    ])),
    bridge: assets.bridge ? {
      ...assets.bridge,
      internal: assets.bridge.internal ? { ...assets.bridge.internal } : undefined,
      external: assets.bridge.external ? { ...assets.bridge.external } : undefined,
      routes: assets.bridge.routes?.map((route) => ({
        ...route,
        internal: { ...route.internal },
        external: { ...route.external },
      })),
    } : undefined,
    stellar: (assets.stellar ?? []).map((asset) => ({ ...asset })),
    solanaNetwork: assets.solanaNetwork ? { ...assets.solanaNetwork } : undefined,
    solana: (assets.solana ?? []).map((asset) => ({ ...asset })),
    walletConnectProjectId: assets.walletConnectProjectId,
    googleClientId: assets.googleClientId,
    stellarWalletConnectProjectId: assets.stellarWalletConnectProjectId,
    walletTheme: assets.walletTheme,
    wallets: assets.wallets ? { ...assets.wallets } : undefined,
    stellarNetwork: assets.stellarNetwork ? { ...assets.stellarNetwork } : undefined,
  };
  setCordyRuntimeConfig(configuredAssets);
}

function requireStellarNetwork() {
  const network = configuredAssets?.stellarNetwork;
  if (!network?.horizonUrl || !network.networkPassphrase || !configuredAssets?.stellar?.length) {
    throw new Error("Stellar is not configured. Add stellarNetwork and Stellar assets to the JSON passed to ProvidersClientWrapper.");
  }
  return network;
}

async function getMobileStellarWalletSelection() {
  const mobileWallet = await import("../controllers/useMobileWalletPairing");
  let mobileAddress: string | null = mobileWallet.getPairedStellarMobileAddress();
  const mobileSelected = window.localStorage.getItem(MOBILE_STELLAR_SOURCE_KEY) === "walletconnect";
  if (mobileSelected && !mobileAddress) {
    mobileAddress = await mobileWallet.restorePairedStellarMobileSession();
  }
  if (mobileSelected && !mobileAddress) {
    throw new Error("The saved Stellar WalletConnect session could not be restored. Reopen the wallet picker and reconnect Varial Mobile.");
  }
  return { mobileWallet, mobileAddress, mobileSelected };
}

function normalizedAmount(amount: number | string): string {
  const value = String(amount).trim();
  if (!/^\d+(\.\d+)?$/.test(value) || !Number.isFinite(Number(value)) || Number(value) <= 0) {
    throw new Error("Amount must be a positive decimal number.");
  }
  return value;
}

function resolveEvmAsset(requestedSymbol: string | undefined, chainId: number, networkName: string): EvmAssetConfig | undefined {
  const network = configuredAssets?.networks?.find((candidate) => candidate.chainId === chainId);
  const chainAssets = getConfiguredEvmAssets(configuredAssets).filter((asset) =>
    asset.chainId === chainId,
  ) ?? [];
  if (requestedSymbol && network?.nativeCurrency.symbol.toLowerCase() === requestedSymbol.toLowerCase()) {
    return {
      symbol: network.nativeCurrency.symbol,
      type: "native",
      decimals: network.nativeCurrency.decimals,
    };
  }
  const symbol = requestedSymbol || chainAssets.find((asset) => asset.contractAddress)?.symbol || chainAssets[0]?.symbol;
  if (!symbol) return undefined;
  const sameSymbol = getConfiguredEvmAssets(configuredAssets).filter(
    (asset) => asset.symbol.toLowerCase() === symbol.toLowerCase(),
  );
  const matchingNetwork = sameSymbol.find((asset) => asset.chainId === chainId);
  if (sameSymbol.length > 0 && !matchingNetwork) {
    const chainIds = [...new Set(sameSymbol.map((asset) => asset.chainId))].join(", ");
    throw new Error(`${symbol} is configured for chain ID ${chainIds}, but the connected wallet is on ${networkName} (chain ID ${chainId}). Switch networks or add an asset entry for this chain.`);
  }
  return matchingNetwork;
}

function resolveEvmNetworkSelector(selector: CordyEvmNetworkSelector): EvmNetworkConfig {
  const networks = configuredAssets?.networks ?? [];
  const text = typeof selector === "string" ? selector.trim() : "";
  const chainId = typeof selector === "number"
    ? selector
    : /^\d+$/.test(text) ? Number(text) : undefined;
  if (chainId !== undefined) {
    if (!Number.isSafeInteger(chainId) || chainId < 0) throw new Error("Choose a valid configured EVM chain ID.");
    const network = networks.find((candidate) => candidate.chainId === chainId);
    if (!network) throw new Error(`EVM chain ID ${chainId} is not configured in networks[].`);
    return network;
  }
  if (!text) throw new Error("Choose a configured EVM network name or chain ID.");
  const normalizedName = text.toLowerCase();
  const exactMatches = networks.filter((network) => network.name.toLowerCase() === normalizedName);
  if (exactMatches.length === 1) return exactMatches[0];
  if (exactMatches.length > 1) {
    throw new Error(`More than one EVM network is named "${text}". Select its chain ID instead.`);
  }
  const partialMatches = networks.filter((network) => network.name.toLowerCase().includes(normalizedName));
  if (partialMatches.length > 1) {
    throw new Error(`"${text}" matches multiple configured EVM networks. Select the network's chain ID or full name.`);
  }
  if (partialMatches.length === 1) return partialMatches[0];
  throw new Error(`EVM network "${text}" is not configured in networks[].`);
}

async function getEvmProviderForNetwork(
  rawProvider: Eip1193Provider,
  selectedNetwork?: EvmNetworkConfig,
): Promise<BrowserProvider> {
  let provider = new BrowserProvider(rawProvider);
  const currentNetwork = await provider.getNetwork();
  if (!selectedNetwork || Number(currentNetwork.chainId) === selectedNetwork.chainId) return provider;

  try {
    await rawProvider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: `0x${selectedNetwork.chainId.toString(16)}` }],
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "The wallet rejected the network switch.";
    throw new Error(`Switch MetaMask to ${selectedNetwork.name} to continue. ${detail}`);
  }

  provider = new BrowserProvider(rawProvider);
  const switchedNetwork = await provider.getNetwork();
  if (Number(switchedNetwork.chainId) !== selectedNetwork.chainId) {
    throw new Error(`MetaMask is not connected to ${selectedNetwork.name} (chain ID ${selectedNetwork.chainId}).`);
  }
  return provider;
}

function resolveConfiguredEvmSwapAsset(symbol: string, chainId: number): EvmAssetConfig {
  const network = configuredAssets?.networks?.find((candidate) => candidate.chainId === chainId);
  if (network?.nativeCurrency.symbol.toLowerCase() === symbol.toLowerCase()) {
    return {
      symbol: network.nativeCurrency.symbol,
      type: "native",
      decimals: network.nativeCurrency.decimals,
    };
  }
  const matches = getConfiguredEvmAssets(configuredAssets).filter(
    (asset) => asset.symbol.toLowerCase() === symbol.toLowerCase() &&
      asset.chainId === chainId,
  );
  if (matches.length > 1) {
    throw new Error(`More than one ${symbol} asset is configured for chain ID ${chainId}. Keep one entry per asset and network.`);
  }
  if (matches.length === 1) return matches[0];

  throw new Error(`${symbol} is not configured for EVM chain ID ${chainId}. Add it to the assets JSON.`);
}

function resolveConfiguredStellarSwapAsset(symbol: string, networkPassphrase: string): StellarAssetConfig {
  const matches = (configuredAssets?.stellar ?? []).filter(
    (asset) => asset.symbol.toLowerCase() === symbol.toLowerCase() &&
      (!asset.networkPassphrase || asset.networkPassphrase === networkPassphrase),
  );
  if (matches.length !== 1) {
    throw new Error(matches.length > 1
      ? `More than one ${symbol} asset is configured for this Stellar network. Keep one entry per asset and network.`
      : `${symbol} is not configured for this Stellar network. Add it to the assets JSON before swapping.`);
  }
  return matches[0];
}

type MobileStellarWallet = Awaited<ReturnType<typeof getMobileStellarWalletSelection>>["mobileWallet"];

async function ensureStellarTrustline(
  server: Horizon.Server,
  sourceAddress: string,
  asset: StellarAssetConfig,
  networkPassphrase: string,
  mobileSelected: boolean,
  mobileWallet: MobileStellarWallet,
): Promise<void> {
  if (asset.type === "native" || sourceAddress === asset.issuer) return;
  const currentAccount = await server.loadAccount(sourceAddress);
  const alreadyTrusted = currentAccount.balances.some((balance) =>
    (balance.asset_type === "credit_alphanum4" || balance.asset_type === "credit_alphanum12") &&
    balance.asset_code === asset.code &&
    balance.asset_issuer === asset.issuer,
  );
  if (alreadyTrusted) return;

  const transaction = new TransactionBuilder(currentAccount, { fee: BASE_FEE, networkPassphrase })
    .addOperation(Operation.changeTrust({ asset: stellarAssetFromConfig(asset) }))
    .setTimeout(180)
    .build();
  const signedTxXdr = mobileSelected
    ? await mobileWallet.signWithPairedStellarMobileWallet(transaction.toXDR(), networkPassphrase, sourceAddress)
    : (await freighterSignTransaction(transaction.toXDR(), { networkPassphrase, address: sourceAddress })).signedTxXdr;
  if (!signedTxXdr) throw new Error(`The ${asset.symbol} trustline request was rejected by the Stellar wallet.`);

  const receipt = await server.submitTransaction(TransactionBuilder.fromXDR(signedTxXdr, networkPassphrase));
  if (!receipt.successful) throw new Error(`Could not establish the ${asset.symbol} trustline.`);
}

const V2_SWAP_ROUTER_ABI = [
  "function getAmountsOut(uint amountIn, address[] calldata path) external view returns (uint[] memory amounts)",
  "function swapExactTokensForTokens(uint amountIn,uint amountOutMin,address[] calldata path,address to,uint deadline) external returns (uint[] memory amounts)",
  "function swapExactETHForTokens(uint amountOutMin,address[] calldata path,address to,uint deadline) external payable returns (uint[] memory amounts)",
  "function swapExactTokensForETH(uint amountIn,uint amountOutMin,address[] calldata path,address to,uint deadline) external returns (uint[] memory amounts)",
];
const V3_QUOTER_V2_ABI = [
  "function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96) params) returns (uint256 amountOut,uint160 sqrtPriceX96After,uint32 initializedTicksCrossed,uint256 gasEstimate)",
];
const V3_ROUTER_ABI = [
  "function exactInputSingle((address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96) params) payable returns (uint256 amountOut)",
  "function multicall(bytes[] data) payable returns (bytes[] results)",
  "function unwrapWETH9(uint256 amountMinimum,address recipient) payable",
];
const V3_ROUTER_02_ABI = [
  "function exactInputSingle((address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96) params) payable returns (uint256 amountOut)",
  "function multicall(bytes[] data) payable returns (bytes[] results)",
  "function unwrapWETH9(uint256 amountMinimum,address recipient) payable",
];
const ERC20_SWAP_ABI = [
  "function approve(address spender,uint256 amount) returns (bool)",
  "function allowance(address owner,address spender) view returns (uint256)",
  "function decimals() view returns (uint8)",
];
const SWAP_BPS_DENOMINATOR = 10000n;
const DEFAULT_SWAP_TOLERANCE_PERCENT = 1;

function swapMinimumOutputBps(tolerancePercent = DEFAULT_SWAP_TOLERANCE_PERCENT): bigint {
  if (!Number.isFinite(tolerancePercent) || tolerancePercent < 0 || tolerancePercent >= 100) {
    throw new Error("Swap tolerance must be a number from 0% up to, but not including, 100%.");
  }
  return BigInt(Math.round((100 - tolerancePercent) * 100));
}

type EvmSwapNetworkConfig = EvmNetworkConfig;

function resolveEvmSwapNetworkConfig(chainId: number): EvmSwapNetworkConfig | undefined {
  const registered = configuredAssets?.networks?.find((network) => network.chainId === chainId);
  if (registered) return registered;

  return undefined;
}

async function getEvmReadProvider(
  walletProvider: BrowserProvider,
  chainId: number,
  networkName: string,
  assetRpcUrl?: string,
): Promise<BrowserProvider | JsonRpcProvider> {
  const rpcUrl = assetRpcUrl || configuredAssets?.networks?.find((network) => network.chainId === chainId)?.rpcUrl;
  if (!rpcUrl) return walletProvider;

  const rpcProvider = new JsonRpcProvider(rpcUrl);
  let rpcNetwork;
  try {
    rpcNetwork = await rpcProvider.getNetwork();
  } catch {
    throw new Error(`Could not reach the configured EVM RPC endpoint for ${networkName}. Check its URL and availability.`);
  }
  if (Number(rpcNetwork.chainId) !== chainId) {
    throw new Error(`The configured EVM RPC is on chain ID ${rpcNetwork.chainId}, but the wallet is on ${networkName} (chain ID ${chainId}). Use an RPC for the connected network.`);
  }
  return rpcProvider;
}

function getActiveWallet(): "evm" | "stellar" | "solana" {
  if (typeof window === "undefined") throw new Error("Transfers must be started in the browser.");
  const selected = window.localStorage.getItem(ACTIVE_WALLET_SESSION_KEY);

  const walletConfig = getActiveWagmiConfig();
  const current = walletConfig.state.current;
  const evmConnected = Boolean(current && walletConfig.state.connections.has(current));
  if (selected === "evm" && evmConnected) return "evm";

  let stellarAddress: string | undefined;
  try {
    const stored = JSON.parse(window.localStorage.getItem(STELLAR_WALLET_STORAGE_KEY) || "null") as { address?: string } | null;
    stellarAddress = stored?.address;
  } catch {
    // Ignore invalid stale wallet state and report that no wallet is active below.
  }
  const mobileStellarSelected = window.localStorage.getItem(MOBILE_STELLAR_SOURCE_KEY) === "walletconnect";
  if (selected === "stellar" && (stellarAddress || mobileStellarSelected)) return "stellar";
  if (selected === "solana" && getActiveSolanaAddress()) return "solana";
  if (stellarAddress) return "stellar";
  if (getActiveSolanaAddress()) return "solana";
  if (evmConnected) return "evm";
  throw new Error("Connect an EVM, Stellar, or Solana wallet first.");
}

function requireWalletFamilyEnabled(family: "evm" | "stellar" | "solana"): void {
  if (!isCordyWalletEnabled(family)) throw new Error(`${family === "evm" ? "EVM" : family === "stellar" ? "Stellar" : "Solana"} wallets are disabled in the Cordy wallet configuration.`);
}

function resolveBridgeRoute(
  bridgeConfig: CordyAssetsConfig["bridge"],
  routeId?: string,
): CordyBridgeRouteConfig {
  if (!bridgeConfig) throw new Error("Bridge is not configured. Add bridge routes to the assets JSON.");

  if (bridgeConfig.routes?.length) {
    const routeIds = bridgeConfig.routes.map((route) => route.id);
    if (routeIds.some((id) => !id) || new Set(routeIds).size !== routeIds.length) {
      throw new Error("Bridge route IDs must be present and unique in assets.bridge.routes.");
    }
    if (!routeId && bridgeConfig.routes.length > 1) {
      throw new Error(`Choose a bridge route. Available route IDs: ${bridgeConfig.routes.map((route) => route.id).join(", ")}.`);
    }
    const route = routeId
      ? bridgeConfig.routes.find((candidate) => candidate.id === routeId)
      : bridgeConfig.routes[0];
    if (!route) throw new Error(`Bridge route "${routeId}" is not configured.`);
    return route;
  }

  if (bridgeConfig.resourceId && bridgeConfig.internal && bridgeConfig.external) {
    if (routeId && routeId !== "default") throw new Error(`Bridge route "${routeId}" is not configured.`);
    return {
      id: "default",
      name: `${bridgeConfig.internal.networkName} ↔ ${bridgeConfig.external.networkName}`,
      resourceId: bridgeConfig.resourceId,
      internal: bridgeConfig.internal,
      external: bridgeConfig.external,
    };
  }

  throw new Error("Add at least one complete route to assets.bridge.routes.");
}

async function bridgeEvm(
  amount: string,
  from: CordyBridgeSide,
  to: CordyBridgeSide,
  recipient: string,
  options: CordyBridgeOptions = {},
): Promise<CordyBridgeResult> {
  if (from !== "internal" && from !== "external") throw new Error("Source must be internal or external.");
  if (to !== "internal" && to !== "external") throw new Error("Destination must be internal or external.");
  if (from === to) throw new Error("Choose different source and destination sides.");
  if (!isAddress(recipient)) throw new Error("Recipient must be a valid EVM address.");

  const walletConfig = getActiveWagmiConfig();
  const current = walletConfig.state.current;
  const connection = current ? walletConfig.state.connections.get(current) : undefined;
  if (!connection) throw new Error("No EVM wallet is currently connected.");

  const rawProvider = await connection.connector.getProvider();
  const provider = new BrowserProvider(rawProvider as Eip1193Provider);
  const chain = await provider.getNetwork();
  const chainId = Number(chain.chainId);
  const route = resolveBridgeRoute(configuredAssets?.bridge, options.routeId);
  if (!route.id || !route.name) throw new Error("Each bridge route must have an id and name.");
  if (!route.resourceId || !/^0x[\da-fA-F]{64}$/.test(route.resourceId)) {
    throw new Error("The configured bridge resourceId must be a 32-byte hex value.");
  }
  const sourceConfig = route[from];
  const destinationConfig = route[to];
  if (!sourceConfig || !destinationConfig || !Number.isInteger(sourceConfig.chainId) || !Number.isInteger(destinationConfig.chainId)) {
    throw new Error("Bridge internal and external settings must include valid chain IDs.");
  }
  for (const [side, networkConfig] of [[from, sourceConfig], [to, destinationConfig]] as const) {
    const bridgeAddress = networkConfig.bridgeAddress;
    const tokenAddress = networkConfig.tokenAddress;
    if (!networkConfig.networkName || !networkConfig.assetSymbol ||
      !bridgeAddress || !tokenAddress || !isAddress(bridgeAddress) || !isAddress(tokenAddress)) {
      throw new Error(`Configure a networkName, assetSymbol, valid bridgeAddress, and valid tokenAddress for the ${side} bridge side.`);
    }
    if (!walletConfig.chains.some((network) => network.id === networkConfig.chainId)) {
      throw new Error(`Configure ${networkConfig.networkName} (chain ID ${networkConfig.chainId}) in the provider's EVM networks.`);
    }
  }
  if (sourceConfig.assetSymbol.toLowerCase() !== destinationConfig.assetSymbol.toLowerCase()) {
    throw new Error("The bridge asset symbols must match on the internal and external networks.");
  }
  if (sourceConfig.chainId === destinationConfig.chainId) {
    throw new Error("The internal and external bridge sides must use different chain IDs.");
  }
  const expectedSourceChainId = sourceConfig.chainId;
  const destinationChainId = destinationConfig.chainId;
  if (chainId !== expectedSourceChainId) {
    const expectedNetwork = sourceConfig.networkName;
    throw new Error(`Connect your wallet to ${expectedNetwork} (chain ID ${expectedSourceChainId}) to bridge from ${from}. The connected wallet is on ${chain.name} (chain ID ${chainId}).`);
  }

  const inputAmount = normalizedAmount(amount);
  const signer = await provider.getSigner(connection.accounts[0]);
  const sender = await signer.getAddress();
  const bridgeAddress = sourceConfig.bridgeAddress;
  const tokenAddress = sourceConfig.tokenAddress;
  if (!bridgeAddress || !tokenAddress) throw new Error("The EVM bridge route is missing bridge and token addresses.");
  const token = new Contract(tokenAddress, BRIDGE_ERC20_ABI, signer);
  const code = await provider.getCode(bridgeAddress);
  if (code === "0x") throw new Error(`No bridge contract is deployed at the configured ${sourceConfig.networkName} address.`);
  const decimals = Number(await token.decimals());
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) throw new Error(`The configured ${sourceConfig.assetSymbol} token returned invalid decimals.`);
  const amountIn = parseUnits(inputAmount, decimals);
  if (sourceConfig.minimumAmountExclusive !== undefined) {
    let minimumAmount: bigint;
    try {
      minimumAmount = parseUnits(normalizedAmount(sourceConfig.minimumAmountExclusive), decimals);
    } catch {
      throw new Error(`The configured minimumAmountExclusive for ${sourceConfig.networkName} is invalid.`);
    }
    if (amountIn <= minimumAmount) {
      throw new Error(`${sourceConfig.networkName} bridge-out requires more than ${sourceConfig.minimumAmountExclusive} ${sourceConfig.assetSymbol}.`);
    }
  }
  const tokenBalance = BigInt((await token.balanceOf(sender)).toString());
  if (tokenBalance < amountIn) throw new Error(`Insufficient ${sourceConfig.assetSymbol} on ${sourceConfig.networkName}.`);
  const allowance = BigInt((await token.allowance(sender, bridgeAddress)).toString());
  let approvalTransactionHash: string | undefined;

  if (allowance < amountIn) {
    if (allowance > 0n) {
      const reset = await token.approve(bridgeAddress, 0n);
      const resetReceipt = await reset.wait();
      if (!resetReceipt || resetReceipt.status !== 1) throw new Error(`Could not reset the ${sourceConfig.assetSymbol} bridge allowance.`);
    }
    const approval = await token.approve(bridgeAddress, amountIn);
    const approvalReceipt = await approval.wait();
    if (!approvalReceipt || approvalReceipt.status !== 1) throw new Error(`Could not approve ${sourceConfig.assetSymbol} for the bridge.`);
    approvalTransactionHash = approvalReceipt.hash || approval.hash;
  }

  const bridge = new Contract(bridgeAddress, BOT_BRIDGE_ABI, signer);
  const transaction = await bridge.deposit(destinationChainId, route.resourceId!, recipient, amountIn);
  const receipt = await trackEvmTransactionWithPulsar({
    hash: transaction.hash,
    chainId,
    label: "EVM bridge deposit",
    receiptAttempts: Infinity,
  });
  if (receipt.status !== "success") throw new Error("The source-chain bridge deposit failed.");
  return {
    success: true,
    asset: sourceConfig.assetSymbol,
    from,
    to,
    fromNetwork: sourceConfig.networkName,
    toNetwork: destinationConfig.networkName,
    routeId: route.id,
    routeName: route.name,
    amount: inputAmount,
    ...(approvalTransactionHash ? { approvalTransactionHash } : {}),
    transactionHash: receipt.hash || transaction.hash,
    status: "submitted",
  };
}

async function bridgeStellar(
  amount: string,
  from: CordyBridgeSide,
  to: CordyBridgeSide,
  recipient: string,
  options: CordyBridgeOptions = {},
): Promise<CordyBridgeResult> {
  if (from !== "internal" && from !== "external") throw new Error("Source must be internal or external.");
  if (to !== "internal" && to !== "external") throw new Error("Destination must be internal or external.");
  if (from === to) throw new Error("Choose different source and destination sides.");
  if (!StrKey.isValidEd25519PublicKey(recipient)) throw new Error("Recipient must be a valid Stellar public address.");
  if (!/^\d+(\.\d{1,7})?$/.test(amount)) throw new Error("Stellar amounts support up to 7 decimal places.");

  const stellarConfig = requireStellarNetwork();
  const { mobileWallet, mobileAddress, mobileSelected } = await getMobileStellarWalletSelection();
  const access = mobileSelected ? undefined : await requestAccess();
  const sourceAddress = mobileSelected ? mobileAddress : access?.address;
  if (!sourceAddress) throw new Error("Could not access the connected Stellar wallet.");

  const networkDetails = mobileSelected ? undefined : await getNetworkDetails();
  const networkPassphrase = networkDetails?.networkPassphrase || stellarConfig.networkPassphrase;
  if (networkDetails?.networkPassphrase && networkDetails.networkPassphrase !== stellarConfig.networkPassphrase) {
    throw new Error(`Stellar network mismatch. Expected ${stellarConfig.networkPassphrase}, got ${networkDetails.networkPassphrase}.`);
  }

  const route = resolveBridgeRoute(configuredAssets?.bridge, options.routeId);
  if (!route.id || !route.name) throw new Error("Each bridge route must have an id and name.");
  if (!route.resourceId || !/^0x[\da-fA-F]{64}$/.test(route.resourceId)) {
    throw new Error("The configured bridge resourceId must be a 32-byte hex value.");
  }

  const sourceConfig = route[from];
  const destinationConfig = route[to];

  if (!sourceConfig || !destinationConfig || sourceConfig.networkType !== "stellar" || destinationConfig.networkType !== "stellar") {
    throw new Error("Bridge internal and external settings must include valid Stellar network types.");
  }
  if (!sourceConfig.networkName || !sourceConfig.assetSymbol || !sourceConfig.bridgeAddress || !StrKey.isValidEd25519PublicKey(sourceConfig.bridgeAddress)) {
    throw new Error(`Configure a networkName, assetSymbol, and valid bridgeAddress for the ${from} bridge side.`);
  }
  if (!destinationConfig.networkName || !destinationConfig.assetSymbol) {
    throw new Error(`Configure a networkName and assetSymbol for the ${to} bridge side.`);
  }

  if (sourceConfig.assetSymbol.toLowerCase() !== destinationConfig.assetSymbol.toLowerCase()) {
    throw new Error("The bridge asset symbols must match on the internal and external networks.");
  }

  const server = new Horizon.Server(stellarConfig.horizonUrl);

  const assetConfig: StellarAssetConfig = (configuredAssets?.stellar ?? []).find(
    (asset) => asset.symbol.toLowerCase() === sourceConfig.assetSymbol.toLowerCase() &&
      (!asset.networkPassphrase || asset.networkPassphrase === networkPassphrase),
  ) ?? (sourceConfig.assetSymbol.toLowerCase() === "xlm" ? { symbol: "XLM", type: "native" } : undefined)!;

  if (!assetConfig) throw new Error(`No ${sourceConfig.assetSymbol} asset is configured for this Stellar network.`);

  await ensureStellarTrustline(server, sourceAddress, assetConfig, networkPassphrase, mobileSelected, mobileWallet);
  const sourceAccount = await server.loadAccount(sourceAddress);

  const stellarAsset = assetConfig.type === "native"
    ? Asset.native()
    : new Asset(assetConfig.code, assetConfig.issuer);

  const assetBalance = assetConfig.type === "native"
    ? sourceAccount.balances.find((item) => item.asset_type === "native")
    : sourceAccount.balances.find((item) =>
      (item.asset_type === "credit_alphanum4" || item.asset_type === "credit_alphanum12") &&
      item.asset_code === assetConfig.code &&
      item.asset_issuer === assetConfig.issuer,
    );
  if (!assetBalance) {
    throw new Error(assetConfig.type === "native"
      ? `The connected Stellar account has no ${sourceConfig.assetSymbol} balance.`
      : `The connected Stellar account has no ${sourceConfig.assetSymbol} trustline from the configured issuer.`);
  }
  const requiredBalance = Number(amount) + (assetConfig.type === "native" ? 0.00001 : 0);
  if (Number(assetBalance.balance) < requiredBalance) throw new Error(`Insufficient ${sourceConfig.assetSymbol} balance for this transfer.`);

  const builder = new TransactionBuilder(sourceAccount, { fee: BASE_FEE, networkPassphrase })
    .addOperation(Operation.payment({
      destination: sourceConfig.bridgeAddress,
      asset: stellarAsset,
      amount: Number(amount).toFixed(7),
    }));
  if (sourceConfig.stellarMemo) builder.addMemo(Memo.text(sourceConfig.stellarMemo));
  builder.setTimeout(180);

  const unsignedTx = builder.build();
  let signedTxXdr: string | null | undefined;
  if (mobileSelected) {
    signedTxXdr = await mobileWallet.signWithPairedStellarMobileWallet(unsignedTx.toXDR(), networkPassphrase, sourceAddress);
  } else {
    const signed = await freighterSignTransaction(unsignedTx.toXDR(), { networkPassphrase, address: sourceAddress });
    if (signed.error) throw new Error(signed.error.message || "Stellar wallet signing was rejected.");
    signedTxXdr = signed.signedTxXdr;
  }
  if (!signedTxXdr) throw new Error("Stellar wallet signing was rejected.");

  const signedTx = TransactionBuilder.fromXDR(signedTxXdr, networkPassphrase);
  const receipt = await server.submitTransaction(signedTx);
  if (!receipt.successful || !receipt.hash) throw new Error("Stellar bridge deposit did not complete successfully.");
  await recordStellarTransactionInHistory({ hash: receipt.hash, from: sourceAddress, networkPassphrase, title: "Stellar bridge deposit", type: "BRIDGE" });

  return {
    success: true,
    asset: sourceConfig.assetSymbol,
    from,
    to,
    fromNetwork: sourceConfig.networkName,
    toNetwork: destinationConfig.networkName,
    routeId: route.id,
    routeName: route.name,
    amount: amount,
    transactionHash: receipt.hash,
    status: "submitted",
  };
}

/** Bridge a configured asset using the connected wallet for the destination network. */
export async function cordy_bridge(
  amount: number | string,
  from: CordyBridgeSide,
  to: CordyBridgeSide,
  recipientOrOptions: string | CordyBridgeOptions = {},
  legacyOptions: CordyBridgeOptions = {},
): Promise<CordyBridgeResult> {
  let recipient = typeof recipientOrOptions === "string" ? recipientOrOptions.trim() : "";
  const options = typeof recipientOrOptions === "string" ? legacyOptions : recipientOrOptions;
  try {
    const normalized = normalizedAmount(amount);
    const route = resolveBridgeRoute(configuredAssets?.bridge, options.routeId);
    const sourceConfig = route[from];

    if (!sourceConfig) {
      throw new Error(`Bridge source configuration for '${from}' is missing.`);
    }

    const destinationConfig = route[to];
    if (!destinationConfig) {
      throw new Error(`Bridge destination configuration for '${to}' is missing.`);
    }
    if (sourceConfig.networkType === "evm" || destinationConfig.networkType === "evm") requireWalletFamilyEnabled("evm");
    if (sourceConfig.networkType === "stellar" || destinationConfig.networkType === "stellar") requireWalletFamilyEnabled("stellar");
    if (sourceConfig.networkType === "solana" || destinationConfig.networkType === "solana") requireWalletFamilyEnabled("solana");
    const needsEvmWallet = sourceConfig.networkType === "evm"
      || (route.protocol === "cctp" && (sourceConfig.networkType === "stellar" || sourceConfig.networkType === "solana") && destinationConfig.networkType === "evm");
    if (needsEvmWallet) {
      const walletConfig = getActiveWagmiConfig();
      const current = walletConfig.state.current;
      const connection = current ? walletConfig.state.connections.get(current) : undefined;
      let connectedAddress: string | undefined = connection?.accounts[0];
      if (!connectedAddress) {
        connectedAddress = await waitForBridgeEvmWallet({
          routeId: route.id,
          amount: normalized,
          from,
          to,
          recipient,
          sourceChainId: sourceConfig.networkType === "evm" ? sourceConfig.chainId : destinationConfig.chainId,
          sourceNetworkType: sourceConfig.networkType,
          destinationNetworkType: destinationConfig.networkType,
        });
      }
      if (destinationConfig.networkType === "evm") {
        if (!connectedAddress) throw new Error(`Connect the destination EVM wallet for ${destinationConfig.networkName}.`);
        recipient = resolveRecipientOverride(recipient, connectedAddress, destinationConfig.networkName, destinationConfig.networkType);
      }
    }
    if (destinationConfig.networkType === "solana") {
      const connectedAddress = getActiveSolanaAddress();
      if (!connectedAddress) throw new Error("Connect the destination Solana wallet before starting the bridge.");
      recipient = resolveRecipientOverride(recipient, connectedAddress, destinationConfig.networkName, destinationConfig.networkType);
    } else if (destinationConfig.networkType === "stellar") {
      const { mobileWallet, mobileAddress, mobileSelected } = await getMobileStellarWalletSelection();
      const access = mobileSelected ? undefined : await requestAccess();
      const connectedAddress = mobileSelected ? mobileAddress : access?.address;
      if (!connectedAddress) throw new Error("Connect the destination Stellar wallet before starting the bridge.");
      if (route.protocol === "cctp") {
        const stellarConfig = requireStellarNetwork();
        const networkDetails = mobileSelected ? undefined : await getNetworkDetails();
        const networkPassphrase = networkDetails?.networkPassphrase || stellarConfig.networkPassphrase;
        if (networkDetails?.networkPassphrase && networkPassphrase !== stellarConfig.networkPassphrase) {
          throw new Error(`Stellar network mismatch. Expected ${stellarConfig.networkPassphrase}, got ${networkPassphrase}.`);
        }
        const destinationAsset = (configuredAssets?.stellar ?? []).find((asset) =>
          asset.symbol.toLowerCase() === destinationConfig.assetSymbol.toLowerCase() &&
          (!asset.networkPassphrase || asset.networkPassphrase === networkPassphrase),
        );
        if (!destinationAsset) throw new Error(`No ${destinationConfig.assetSymbol} asset is configured for this Stellar network.`);
        await ensureStellarTrustline(
          new Horizon.Server(stellarConfig.horizonUrl),
          connectedAddress,
          destinationAsset,
          networkPassphrase,
          mobileSelected,
          mobileWallet,
        );
      }
      recipient = resolveRecipientOverride(recipient, connectedAddress, destinationConfig.networkName, destinationConfig.networkType);
    }

    if (route.protocol === "cctp") {
      return await cctpBridge(normalized, from, to, recipient, route);
    } else if (sourceConfig.networkType === "stellar") {
      return await bridgeStellar(normalized, from, to, recipient, options);
    } else if (sourceConfig.networkType === "evm") {
      return await bridgeEvm(normalized, from, to, recipient, options);
    } else {
      throw new Error(`Unsupported network type for bridging: ${sourceConfig.networkType}.`);
    }
  } catch (error) {
    const errorDetail = error instanceof Error ? error.message : String(error);
    return {
      success: false,
      error: errorDetail,
      errorDetail,
    };
  }
}

function resolveRecipientOverride(requested: string, connected: string, networkName: string, networkType: "evm" | "stellar" | "solana"): string {
  const matches = networkType === "evm"
    ? requested.toLowerCase() === connected.toLowerCase()
    : requested === connected;
  if (requested && !matches) {
    throw new Error(`The bridge recipient must be the connected wallet for ${networkName}.`);
  }
  return connected;
}

async function resumeNonEvmToEvmCctpBurn(
  burnTransactionHash: string,
  restoredRecord?: CordyBridgeVaultRecord,
): Promise<CordyBridgeResult> {
  let disconnectEvmAfterResume = false;
  try {
    const vaultRecord = restoredRecord ?? await cordy_findBridgeVaultRecord(burnTransactionHash);
    const localRecovery = getStellarCctpRecoveryRecords().find((candidate) => {
      return candidate.burnTransactionHash.toLowerCase() === burnTransactionHash.toLowerCase();
    });
    if (!vaultRecord && !localRecovery) throw new Error("This burn was not found in this browser's pending bridge recovery records.");
    const recovery = vaultRecord ?? localRecovery;
    if (!recovery) throw new Error("No recoverable Stellar CCTP burn was found in this browser.");
    const route = resolveBridgeRoute(configuredAssets?.bridge, recovery.routeId);
    const source = route[recovery.from];
    const destination = route[recovery.to];
    if (!source || (source.networkType !== "stellar" && source.networkType !== "solana") || !destination || destination.networkType !== "evm") {
      throw new Error("The saved recovery record does not match a non-EVM-to-EVM CCTP route.");
    }
    requireWalletFamilyEnabled(source.networkType);
    requireWalletFamilyEnabled("evm");
    if (!await cctpIsStellarToEvmAttestationReady(recovery.burnTransactionHash, route, recovery.from, recovery.to)) {
      return {
        success: true,
        from: recovery.from,
        to: recovery.to,
        routeId: route.id,
        routeName: route.name,
        asset: recovery.asset,
        amount: recovery.amount,
        recipient: recovery.recipient,
        ownerAddress: recovery.ownerAddress,
        fromNetwork: recovery.fromNetwork,
        toNetwork: recovery.toNetwork,
        burnTransactionHash: recovery.burnTransactionHash,
        status: "pending",
        warning: "The burn was verified and saved. Circle attestation is not ready yet; run cordy.burn_recovery() again later to continue the EVM mint.",
      };
    }
    disconnectEvmAfterResume = true;
    const walletConfig = getActiveWagmiConfig();
    const current = walletConfig.state.current;
    const connection = current ? walletConfig.state.connections.get(current) : undefined;
    if (!connection) {
      await waitForBridgeEvmWallet({
        routeId: route.id,
        amount: recovery.amount ?? "",
        from: recovery.from,
        to: recovery.to,
        recipient: recovery.recipient ?? "",
        sourceChainId: destination.chainId,
        sourceNetworkType: source.networkType,
        destinationNetworkType: "evm",
      });
    }
    const resumed = await cctpResumeStellarToEvm(recovery.burnTransactionHash, route, recovery.from, recovery.to);
    removeStellarCctpRecoveryRecord(recovery.burnTransactionHash);
    try { await cordy_removeBridgeVaultRecord(recovery.burnTransactionHash); } catch { /* Keep the successful on-chain delivery result. */ }
    return { success: true, from: recovery.from, to: recovery.to, routeId: route.id, routeName: route.name, amount: recovery.amount, asset: recovery.asset, fromNetwork: recovery.fromNetwork, toNetwork: recovery.toNetwork, burnTransactionHash: recovery.burnTransactionHash, transactionHash: resumed.transactionHash, status: "submitted", ...(resumed.alreadyReceived ? { warning: "This CCTP message was already received on the destination. No additional mint was submitted." } : {}) };
  } catch (error) {
    const errorDetail = error instanceof Error ? error.message : String(error);
    if (error instanceof Error && error.name === "CctpMintPendingError") {
      const pendingError = error as Error & { burnTransactionHash?: string; mintTransactionHash?: string };
      return { success: false, status: "pending", burnTransactionHash: pendingError.burnTransactionHash, transactionHash: pendingError.mintTransactionHash, error: errorDetail, errorDetail };
    }
    return { success: false, status: "burned", error: errorDetail, errorDetail };
  } finally {
    if (disconnectEvmAfterResume) await disconnectCctpEvmWallets();
  }
}

async function resumeEvmToEvmCctpBurn(
  burnTransactionHash: string,
  restoredRecord: CordyBridgeVaultRecord,
): Promise<CordyBridgeResult> {
  try {
    const route = resolveBridgeRoute(configuredAssets?.bridge, restoredRecord.routeId);
    const source = route[restoredRecord.from];
    const destination = route[restoredRecord.to];
    if (source?.networkType !== "evm" || destination?.networkType !== "evm") {
      throw new Error("The saved recovery record does not match an EVM-to-EVM CCTP route.");
    }
    requireWalletFamilyEnabled("evm");
    const resultFields = {
      from: restoredRecord.from,
      to: restoredRecord.to,
      routeId: route.id,
      routeName: restoredRecord.routeName ?? route.name,
      amount: restoredRecord.amount,
      asset: restoredRecord.asset,
      ownerAddress: restoredRecord.ownerAddress,
      fromNetwork: restoredRecord.fromNetwork,
      toNetwork: restoredRecord.toNetwork,
      burnTransactionHash: restoredRecord.burnTransactionHash,
    };
    if (!await cctpIsEvmToEvmAttestationReady(burnTransactionHash, route, restoredRecord.from, restoredRecord.to)) {
      return {
        success: true,
        ...resultFields,
        status: "pending",
        warning: "The burn was verified and saved. Circle attestation is not ready yet; retry later to submit the destination EVM mint.",
      };
    }

    const walletConfig = getActiveWagmiConfig();
    const current = walletConfig.state.current;
    const connection = current ? walletConfig.state.connections.get(current) : undefined;
    if (!connection) {
      await waitForBridgeEvmWallet({
        routeId: route.id,
        amount: restoredRecord.amount,
        from: restoredRecord.from,
        to: restoredRecord.to,
        recipient: restoredRecord.recipient,
        sourceChainId: destination.chainId,
        sourceNetworkType: "evm",
        destinationNetworkType: "evm",
      });
    }

    const resumed = await cctpResumeEvmToEvm(
      burnTransactionHash,
      route,
      restoredRecord.from,
      restoredRecord.to,
    );
    if (resumed.attestationPending) {
      return {
        success: true,
        ...resultFields,
        status: "pending",
        warning: "Circle attestation is not ready yet; retry later to submit the destination EVM mint.",
      };
    }
    if (!resumed.alreadyReceived && !resumed.transactionHash) {
      throw new Error("The destination EVM mint did not return a transaction hash.");
    }
    try { await cordy_removeBridgeVaultRecord(burnTransactionHash); } catch { /* Keep the successful on-chain mint result. */ }
    return {
      success: true,
      ...resultFields,
      ...(resumed.transactionHash ? { transactionHash: resumed.transactionHash } : {}),
      status: "submitted",
      ...(resumed.alreadyReceived ? { warning: "This CCTP message was already received on the destination. No additional mint was submitted." } : {}),
    };
  } catch (error) {
    const errorDetail = error instanceof Error ? error.message : String(error);
    if (error instanceof Error && error.name === "CctpMintPendingError") {
      const pendingError = error as Error & { burnTransactionHash?: string; mintTransactionHash?: string };
      return {
        success: false,
        status: "pending",
        burnTransactionHash: pendingError.burnTransactionHash ?? burnTransactionHash,
        ...(pendingError.mintTransactionHash ? { transactionHash: pendingError.mintTransactionHash } : {}),
        error: errorDetail,
        errorDetail,
      };
    }
    return { success: false, status: "pending", burnTransactionHash, error: errorDetail, errorDetail };
  }
}

/** Claim a pending EVM-to-Solana CCTP transfer by signing receiveMessage in the connected Solana wallet. */
async function cordy_claimBridge(burnTransactionHash: string, restoredRecord?: CordyBridgeVaultRecord): Promise<CordyBridgeResult> {
  try {
    if (typeof burnTransactionHash !== "string" || !burnTransactionHash.trim()) throw new Error("Provide the burn transaction hash to claim.");
    const record = restoredRecord ?? await cordy_findBridgeVaultRecord(burnTransactionHash);
    if (!record) throw new Error("This burn was not found in this browser's pending bridge recovery records.");
    if (record.fromNetworkType !== "evm" || record.toNetworkType !== "solana") {
      throw new Error("Claim is currently supported for pending EVM-to-Solana CCTP transfers.");
    }
    const route = resolveBridgeRoute(configuredAssets?.bridge, record.routeId);
    const source = route[record.from];
    const destination = route[record.to];
    if (source?.networkType !== "evm" || destination?.networkType !== "solana") {
      throw new Error("The saved bridge record does not match its configured EVM-to-Solana route.");
    }
    requireWalletFamilyEnabled("solana");
    const resumed = await cctpResumeEvmToSolana(
      record.burnTransactionHash,
      route,
      record.from,
      record.to,
      record.recipient,
    );
    if (!resumed.transactionHash && !resumed.alreadyReceived) {
      return {
        success: true,
        asset: record.asset,
        from: record.from,
        to: record.to,
        fromNetwork: record.fromNetwork,
        toNetwork: record.toNetwork,
        routeId: record.routeId,
        routeName: record.routeName,
        amount: record.amount,
        burnTransactionHash: record.burnTransactionHash,
        status: "pending",
        warning: "Circle attestation is still pending. No Solana transaction was sent; check again later to claim.",
      };
    }
    removeStellarCctpRecoveryRecord(record.burnTransactionHash);
    try { await cordy_removeBridgeVaultRecord(record.burnTransactionHash); } catch { /* Keep the successful on-chain claim result. */ }
    return {
      success: true,
      asset: record.asset,
      from: record.from,
      to: record.to,
      fromNetwork: record.fromNetwork,
      toNetwork: record.toNetwork,
      routeId: record.routeId,
      routeName: record.routeName,
      amount: record.amount,
      burnTransactionHash: record.burnTransactionHash,
      ...(resumed.transactionHash ? { transactionHash: resumed.transactionHash } : {}),
      status: "submitted",
      ...(resumed.alreadyReceived ? { warning: "This CCTP message was already received on Solana. Its stale recovery record was removed; no additional mint was submitted." } : {}),
    };
  } catch (error) {
    const errorDetail = error instanceof Error ? error.message : String(error);
    return { success: false, status: "burned", burnTransactionHash, error: errorDetail, errorDetail };
  }
}

/** Verify a burn, restore its local record, and continue its supported destination claim/resume step. */
export async function cordy_burn_recovery(options: CordyBurnRecoveryOptions): Promise<CordyBridgeResult> {
  try {
    if (!options || typeof options !== "object") throw new Error("Provide the burn hash and configured route ID.");
    if (typeof options.routeId !== "string" || !options.routeId.trim()) throw new Error("Choose the bridge route used for this burn.");
    const route = resolveBridgeRoute(configuredAssets?.bridge, options.routeId);
    const savedRecord = await cordy_findBridgeVaultRecord(options.burnTransactionHash);
    const savedSource = savedRecord?.routeId === route.id ? route[savedRecord.from] : undefined;
    const savedDestination = savedRecord?.routeId === route.id ? route[savedRecord.to] : undefined;
    let savedBurnFailed = false;
    if (savedRecord && savedSource?.networkType === "evm") {
      savedBurnFailed = await cctpIsEvmBurnFailed(options.burnTransactionHash, route, savedRecord.from);
    } else if (savedRecord && savedDestination?.networkType === "evm" && savedSource?.networkType === "stellar") {
      savedBurnFailed = await cctpIsStellarBurnFailed(options.burnTransactionHash);
    } else if (savedRecord && savedDestination?.networkType === "evm" && savedSource?.networkType === "solana") {
      savedBurnFailed = await cctpIsSolanaBurnFailed(options.burnTransactionHash, route, savedRecord.from);
    }
    if (savedRecord && savedSource && savedBurnFailed) {
      const error = `This ${savedSource.networkName} CCTP burn failed on-chain. Its stale recovery record was removed; no destination delivery can be recovered.`;
      const failedResult: CordyBridgeResult = {
        success: false,
        from: savedRecord.from,
        to: savedRecord.to,
        routeId: savedRecord.routeId,
        ...(savedRecord.routeName ? { routeName: savedRecord.routeName } : {}),
        amount: savedRecord.amount,
        asset: savedRecord.asset,
        fromNetwork: savedRecord.fromNetwork,
        toNetwork: savedRecord.toNetwork,
        ...(savedRecord.ownerAddress ? { ownerAddress: savedRecord.ownerAddress } : {}),
        burnTransactionHash: savedRecord.burnTransactionHash,
        status: "burned",
        error,
        errorDetail: error,
      };
      try {
        await cordy_removeBridgeVaultRecord(options.burnTransactionHash);
      } catch (cleanupError) {
        const detail = cleanupError instanceof Error ? cleanupError.message : String(cleanupError);
        const message = `${error} The local record could not be removed: ${detail}`;
        return { ...failedResult, error: message, errorDetail: message };
      }
      removeStellarCctpRecoveryRecord(options.burnTransactionHash);
      return failedResult;
    }
    const recovered = await cctpRecoverBurn(options.burnTransactionHash, route);
    if (!recovered.success || !recovered.from || !recovered.to || !recovered.burnTransactionHash) return recovered;
    const source = route[recovered.from];
    const destination = route[recovered.to];
    if (!source || !destination || !recovered.recipient) {
      throw new Error("Circle recovery did not return the destination wallet details for this burn.");
    }
    const restoredRecord: CordyBridgeVaultRecord = {
      ...(recovered.ownerAddress ? { ownerAddress: recovered.ownerAddress } : {}),
      burnTransactionHash: recovered.burnTransactionHash,
      from: recovered.from,
      to: recovered.to,
      routeId: recovered.routeId ?? route.id,
      ...(recovered.routeName ? { routeName: recovered.routeName } : {}),
      amount: recovered.amount ?? "",
      recipient: recovered.recipient,
      asset: recovered.asset ?? source.assetSymbol,
      fromNetwork: recovered.fromNetwork ?? source.networkName,
      toNetwork: recovered.toNetwork ?? destination.networkName,
      fromNetworkType: source.networkType,
      toNetworkType: destination.networkType,
      status: "pending",
      ...(savedRecord?.mintTransactionHash ? { mintTransactionHash: savedRecord.mintTransactionHash } : {}),
    };
    if (source?.networkType === "evm" && destination?.networkType === "solana") {
      const claimed = await cordy_claimBridge(recovered.burnTransactionHash, restoredRecord);
      return { ...claimed, ownerAddress: recovered.ownerAddress };
    }
    if (source?.networkType === "evm" && destination?.networkType === "stellar") {
      const resumed = await cctpResumeEvmToStellar(recovered.burnTransactionHash, route, recovered.from, recovered.to, restoredRecord);
      if (resumed.attestationPending) {
        return {
          ...recovered,
          status: "pending",
          warning: "The burn was verified and saved. Circle attestation is not ready yet; retry this call later to sign the Stellar destination transaction.",
        };
      }
      if (resumed.transactionPending) {
        return {
          ...recovered,
          status: "pending",
          ...(resumed.transactionHash ? { transactionHash: resumed.transactionHash } : {}),
          warning: resumed.transactionHash
            ? "The Stellar destination transaction was submitted and is still unconfirmed. Retry this call to check its status before submitting another claim."
            : "A Stellar destination claim is already in progress. Retry this call to check its status.",
        };
      }
      removeStellarCctpRecoveryRecord(recovered.burnTransactionHash);
      try { await cordy_removeBridgeVaultRecord(recovered.burnTransactionHash); } catch { /* Keep the successful on-chain delivery result. */ }
      return {
        ...recovered,
        status: "submitted",
        ...(resumed.transactionHash ? { transactionHash: resumed.transactionHash } : {}),
        warning: resumed.alreadyReceived
          ? "This CCTP message was already received on Stellar. No additional destination transaction was submitted."
          : undefined,
      };
    }
    if ((source?.networkType === "solana" || source?.networkType === "stellar") && destination?.networkType === "evm") {
      const resumed = await resumeNonEvmToEvmCctpBurn(recovered.burnTransactionHash, restoredRecord);
      return { ...resumed, ownerAddress: recovered.ownerAddress };
    }
    if (source?.networkType === "evm" && destination?.networkType === "evm") {
      return resumeEvmToEvmCctpBurn(recovered.burnTransactionHash, restoredRecord);
    }
    return recovered;
  } catch (error) {
    const errorDetail = error instanceof Error ? error.message : String(error);
    return { success: false, status: "burned", burnTransactionHash: options?.burnTransactionHash, error: errorDetail, errorDetail };
  }
}

async function transferEvm(
  amount: string,
  recipient: string,
  requestedSymbol?: string,
  networkSelector?: CordyEvmNetworkSelector,
): Promise<CordyTransferResult> {
  if (!isAddress(recipient)) throw new Error("Recipient must be a valid EVM address.");

  const walletConfig = getActiveWagmiConfig();
  const current = walletConfig.state.current;
  const connection = current ? walletConfig.state.connections.get(current) : undefined;
  if (!connection) throw new Error("No EVM wallet is currently connected.");

  const rawProvider = await connection.connector.getProvider();
  const selectedNetwork = networkSelector === undefined ? undefined : resolveEvmNetworkSelector(networkSelector);
  const provider = await getEvmProviderForNetwork(rawProvider as Eip1193Provider, selectedNetwork);
  const chain = await provider.getNetwork();
  const chainId = Number(chain.chainId);
  const networkName = selectedNetwork?.name ?? chain.name;
  requireConfiguredEvmNetwork(configuredAssets, chainId, networkName);
  const tokenConfig = resolveEvmAsset(requestedSymbol, chainId, networkName);
  if (tokenConfig?.type === "native") {
    const signer = await provider.getSigner(connection.accounts[0]);
    const transaction = await signer.sendTransaction({
      to: recipient,
      value: parseUnits(amount, tokenConfig.decimals),
    });
    const receipt = await trackEvmTransactionWithPulsar({
      hash: transaction.hash,
      chainId,
      label: "Native EVM transfer",
      // A submitted transfer can remain in the mempool for longer than Pulsar's default 435-second wait.
      // Keep tracking until it is mined or replaced so a pending transaction is never reported as a failed transfer.
      receiptAttempts: Infinity,
    });
    if (receipt.status !== "success") throw new Error("Native EVM transfer did not complete successfully.");
    return { success: true, asset: tokenConfig.symbol, network: "evm", transactionHash: receipt.hash || transaction.hash };
  }

  const contractAddress = tokenConfig?.contractAddress || "";
  if (!contractAddress) {
    throw new Error(`No ${requestedSymbol || "default"} EVM token configured. Add it to the asset JSON.`);
  }
  if (!isAddress(contractAddress)) throw new Error("The configured EVM token contract address is invalid.");
  const readProvider = await getEvmReadProvider(provider, chainId, chain.name, tokenConfig?.rpcUrl);

  const signer = await provider.getSigner(connection.accounts[0]);
  const from = await signer.getAddress();
  const balance = await readTokenBalance(from, {
    tokenAddress: contractAddress,
    rpcUrl: tokenConfig?.rpcUrl || configuredAssets?.networks?.find((network) => network.chainId === chainId)?.rpcUrl,
    provider: readProvider,
    fallbackProvider: provider,
    expectedChainId: chainId,
    networkName: chain.name,
    symbol: tokenConfig?.symbol,
    decimals: tokenConfig?.decimals,
  });
  if (requestedSymbol && balance.symbol.toLowerCase() !== requestedSymbol.toLowerCase()) {
    throw new Error(`The configured token is ${balance.symbol}, not ${requestedSymbol}. Add ${requestedSymbol} to the asset JSON.`);
  }
  const value = parseUnits(amount, balance.decimals);
  if (BigInt(balance.rawBalance) < value) throw new Error(`Insufficient ${balance.symbol} balance for this transfer.`);

  const writeToken = new Contract(contractAddress, tokenAbi, signer);
  const transaction = await writeToken.transfer(recipient, value);
  const receipt = await trackEvmTransactionWithPulsar({
    hash: transaction.hash,
    chainId,
    label: "EVM token transfer",
    // A submitted transfer can remain in the mempool for longer than Pulsar's default 435-second wait.
    receiptAttempts: Infinity,
  });
  if (receipt.status !== "success") throw new Error("EVM transfer did not complete successfully.");

  return { success: true, asset: balance.symbol, network: "evm", transactionHash: receipt.hash || transaction.hash };
}

async function readEvmBalance(requestedSymbol?: string, networkSelector?: CordyEvmNetworkSelector): Promise<CordyBalanceResult> {
  const walletConfig = getActiveWagmiConfig();
  const current = walletConfig.state.current;
  const connection = current ? walletConfig.state.connections.get(current) : undefined;
  if (!connection) throw new Error("No EVM wallet is currently connected.");

  const walletAddress = connection.accounts[0];
  if (!walletAddress) throw new Error("No EVM wallet account is currently connected.");

  const rawProvider = await connection.connector.getProvider();
  const provider = new BrowserProvider(rawProvider as Eip1193Provider);
  const connectedChain = await provider.getNetwork();
  const connectedChainId = Number(connectedChain.chainId);

  let targetChainId = connectedChainId;
  let targetNetworkName = connectedChain.name;
  let targetRpcUrl: string | undefined;
  let nativeDecimals = 18;
  let forceDirectRpc = false;

  if (networkSelector !== undefined) {
    const normalizedSelector = typeof networkSelector === "string"
      ? networkSelector.trim().toLowerCase()
      : networkSelector;
    const matched = configuredAssets?.networks?.find((network) =>
      typeof normalizedSelector === "number"
        ? network.chainId === normalizedSelector
        : network.name.trim().toLowerCase() === normalizedSelector,
    );
    if (!matched) {
      throw new Error(`EVM network "${networkSelector}" is not configured. Add it to the asset JSON.`);
    }
    targetChainId = matched.chainId;
    targetNetworkName = matched.name;
    targetRpcUrl = matched.rpcUrl;
    nativeDecimals = matched.nativeCurrency.decimals ?? 18;
    forceDirectRpc = connectedChainId !== targetChainId;
  } else {
    requireConfiguredEvmNetwork(configuredAssets, connectedChainId, connectedChain.name);
    const configured = configuredAssets?.networks?.find((network) => network.chainId === connectedChainId);
    targetNetworkName = configured?.name || connectedChain.name;
    targetRpcUrl = configured?.rpcUrl;
    nativeDecimals = configured?.nativeCurrency.decimals ?? 18;
  }

  const tokenConfig = resolveEvmAsset(requestedSymbol, targetChainId, targetNetworkName);
  const effectiveRpcUrl = tokenConfig?.rpcUrl || targetRpcUrl;
  const readProvider = forceDirectRpc
    ? (() => {
        if (!effectiveRpcUrl) {
          throw new Error(`No RPC URL is configured for ${targetNetworkName} (${targetChainId}).`);
        }
        return new JsonRpcProvider(effectiveRpcUrl);
      })()
    : await getEvmReadProvider(provider, targetChainId, targetNetworkName, effectiveRpcUrl);

  if (tokenConfig?.type === "native") {
    return {
      success: true,
      network: targetNetworkName,
      balance: formatUnits(await readProvider.getBalance(walletAddress), nativeDecimals),
      asset: tokenConfig.symbol,
      postQuantum: false,
    };
  }

  const contractAddress = tokenConfig?.contractAddress || "";
  if (!contractAddress) {
    throw new Error(`No ${requestedSymbol || "default"} EVM token configured. Add it to the asset JSON.`);
  }
  if (!isAddress(contractAddress)) throw new Error("The configured EVM token contract address is invalid.");
  const balance = await readTokenBalance(walletAddress, {
    tokenAddress: contractAddress,
    rpcUrl: effectiveRpcUrl,
    provider: readProvider,
    fallbackProvider: connectedChainId === targetChainId ? provider : undefined,
    expectedChainId: targetChainId,
    networkName: targetNetworkName,
    symbol: tokenConfig?.symbol,
    decimals: tokenConfig?.decimals,
  });
  if (requestedSymbol && balance.symbol.toLowerCase() !== requestedSymbol.toLowerCase()) {
    throw new Error(`The configured token is ${balance.symbol}, not ${requestedSymbol}. Add ${requestedSymbol} to the asset JSON.`);
  }

  return {
    success: true,
    network: targetNetworkName,
    balance: balance.balance,
    asset: balance.symbol,
    postQuantum: false,
  };
}

async function readStellarBalance(requestedSymbol?: string): Promise<CordyBalanceResult> {
  const symbol = requestedSymbol || "XLM";
  const stellarConfig = requireStellarNetwork();
  const { mobileAddress, mobileSelected } = await getMobileStellarWalletSelection();
  const access = mobileSelected ? undefined : await requestAccess();
  const address = mobileSelected ? mobileAddress : access?.address;
  if (!address) throw new Error("Could not access the connected Stellar wallet.");

  const balance = await loadStellarBalance(address, {
    assetSymbol: symbol,
    assets: configuredAssets?.stellar,
    horizonUrl: stellarConfig.horizonUrl,
    networkPassphrase: stellarConfig.networkPassphrase,
    checkWalletNetwork: !mobileSelected,
  });

  return {
    success: true,
    network: balance.network,
    balance: balance.balance,
    asset: balance.asset,
    trustline: balance.trustline,
    postQuantum: false,
  };
}

const DEFAULT_SOLANA_RPC_URLS: Record<"mainnet" | "devnet" | "testnet", string> = {
  mainnet: "https://api.mainnet-beta.solana.com",
  devnet: "https://api.devnet.solana.com",
  testnet: "https://api.testnet.solana.com",
};

const SOLANA_WALLET_STORAGE_KEY = "cordy_minikit_solana_wallet";
const SOLANA_WRAPPED_NATIVE_MINT = "So11111111111111111111111111111111111111112";

function resolveSolanaSwapAsset(symbol: string, cluster: "mainnet" | "devnet" | "testnet"): SolanaAssetConfig {
  const matches = (configuredAssets?.solana ?? []).filter((asset) =>
    asset.symbol.toLowerCase() === symbol.toLowerCase() && (!asset.cluster || asset.cluster === cluster),
  );
  if (matches.length > 1) throw new Error(`More than one ${symbol} asset matches Solana (${cluster}); make the JSON entries unique.`);
  const asset = matches[0] ?? (symbol.toLowerCase() === "sol" ? { symbol: "SOL", type: "native" as const, decimals: 9 } : undefined);
  if (!asset) throw new Error(`No ${symbol} asset is configured for Solana (${cluster}).`);
  return asset;
}

function solanaMint(asset: SolanaAssetConfig): string {
  return asset.type === "native" ? SOLANA_WRAPPED_NATIVE_MINT : asset.mint;
}

function base64ToBytes(encoded: string): Uint8Array {
  const binary = atob(encoded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function getSolanaWalletForSigning(cluster: "mainnet" | "devnet" | "testnet") {
  const address = getActiveSolanaAddress();
  if (!address || typeof window === "undefined") throw new Error("No Solana wallet is currently connected.");
  const walletName = window.localStorage.getItem(SOLANA_WALLET_STORAGE_KEY);
  const wallet = getWallets().get().find((candidate) => candidate.name === walletName);
  const account = wallet?.accounts.find((candidate) => candidate.address === address && candidate.chains.includes(`solana:${cluster}`));
  const feature = wallet?.features["solana:signTransaction"] as {
    signTransaction: (...inputs: { account: typeof account; transaction: Uint8Array; chain: string }[]) => Promise<readonly { signedTransaction: Uint8Array }[]>;
  } | undefined;
  if (!wallet || !account || !feature) throw new Error(`The connected Solana wallet cannot sign transactions for ${cluster}. Reconnect it on that network.`);

  const publicKey = new PublicKey(address);
  const sign = async <T extends Transaction | VersionedTransaction>(transaction: T): Promise<T> => {
    const serialized = transaction instanceof VersionedTransaction
      ? transaction.serialize()
      : transaction.serialize({ requireAllSignatures: false, verifySignatures: false });
    const [result] = await feature.signTransaction({ account, transaction: new Uint8Array(serialized), chain: `solana:${cluster}` });
    if (!result?.signedTransaction) throw new Error("The Solana wallet did not return a signed transaction.");
    return (transaction instanceof VersionedTransaction
      ? VersionedTransaction.deserialize(result.signedTransaction)
      : Transaction.from(result.signedTransaction)) as T;
  };

  return {
    address,
    publicKey,
    signTransaction: sign,
    signAllTransactions: async <T extends Transaction | VersionedTransaction>(transactions: T[]) => Promise.all(transactions.map(sign)),
  };
}

async function swapSolanaJupiter(
  amount: string,
  fromSymbol: string,
  toSymbol: string,
  tolerancePercent: number,
  cluster: "mainnet" | "devnet" | "testnet",
): Promise<CordySwapResult> {
  if (cluster !== "mainnet") throw new Error("Jupiter swaps are available on Solana Mainnet only. Devnet swaps use configured Orca pools.");
  const fromAsset = resolveSolanaSwapAsset(fromSymbol, cluster);
  const toAsset = resolveSolanaSwapAsset(toSymbol, cluster);
  const inputMint = solanaMint(fromAsset);
  const outputMint = solanaMint(toAsset);
  if (inputMint === outputMint) throw new Error("Choose two different Solana assets to swap.");
  const rawAmount = parseUnits(amount, fromAsset.decimals ?? 9).toString();
  const toleranceBps = Math.round(tolerancePercent * 100);
  const params = new URLSearchParams({
    inputMint,
    outputMint,
    amount: rawAmount,
    taker: getActiveSolanaAddress() ?? "",
    slippageBps: String(toleranceBps),
    maxSupportedTransactionVersion: "0",
  });
  const orderResponse = await fetch(`https://api.jup.ag/swap/v2/order?${params.toString()}`);
  const order = await orderResponse.json() as { transaction?: string | null; requestId?: string; outAmount?: string; error?: string; errorMessage?: string };
  if (!orderResponse.ok || !order.transaction || !order.requestId) {
    throw new Error(order.errorMessage || order.error || "Jupiter could not find a route for this Solana token pair.");
  }

  const wallet = getSolanaWalletForSigning(cluster);
  const unsigned = VersionedTransaction.deserialize(base64ToBytes(order.transaction));
  const signed = await wallet.signTransaction(unsigned);
  const executeResponse = await fetch("https://api.jup.ag/swap/v2/execute", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ signedTransaction: bytesToBase64(signed.serialize()), requestId: order.requestId }),
  });
  const execution = await executeResponse.json() as { status?: string; signature?: string; error?: string; errorMessage?: string; outputAmountResult?: string };
  if (!executeResponse.ok || execution.status !== "Success" || !execution.signature) {
    throw new Error(execution.errorMessage || execution.error || "Jupiter could not complete the Solana swap.");
  }
  await trackSolanaTransactionWithPulsar({
    signature: execution.signature,
    rpcUrl: configuredAssets?.solanaNetwork?.rpcUrl || DEFAULT_SOLANA_RPC_URLS[cluster],
    cluster,
    label: `Solana ${fromAsset.symbol} → ${toAsset.symbol} swap`,
  });

  return {
    success: true,
    network: "solana",
    from: fromAsset.symbol,
    to: toAsset.symbol,
    amountIn: amount,
    estimatedAmountOut: formatUnits(execution.outputAmountResult ?? order.outAmount ?? "0", toAsset.decimals ?? 9),
    transactionHash: execution.signature,
  };
}

async function swapSolanaOrca(
  amount: string,
  fromSymbol: string,
  toSymbol: string,
  tolerancePercent: number,
  cluster: "mainnet" | "devnet" | "testnet",
): Promise<CordySwapResult> {
  if (cluster !== "devnet") throw new Error("Orca swap routing is configured for Solana Devnet only.");
  const fromAsset = resolveSolanaSwapAsset(fromSymbol, cluster);
  const toAsset = resolveSolanaSwapAsset(toSymbol, cluster);
  const inputMint = solanaMint(fromAsset);
  const outputMint = solanaMint(toAsset);
  if (inputMint === outputMint) throw new Error("Choose two different Solana assets to swap.");
  const configuredPools = configuredAssets?.solanaNetwork?.orcaPools ?? [];
  if (!configuredPools.length) throw new Error("No Orca Devnet pools are configured.");

  const wallet = getSolanaWalletForSigning(cluster);
  const rpcUrl = configuredAssets?.solanaNetwork?.rpcUrl || DEFAULT_SOLANA_RPC_URLS.devnet;
  const [{ WhirlpoolContext, buildWhirlpoolClient, swapQuoteByInputToken, ORCA_WHIRLPOOL_PROGRAM_ID }, { Percentage }, { default: BN }] = await Promise.all([
    import("@orca-so/whirlpools-sdk"),
    import("@orca-so/common-sdk"),
    import("bn.js"),
  ]);
  const connection = new Connection(rpcUrl, "confirmed");
  const context = WhirlpoolContext.from(connection, wallet, undefined, undefined, {
    accountResolverOptions: { createWrappedSolAccountMethod: "keypair", allowPDAOwnerAddress: false, createAtaMethod: "createIdempotent" },
  });
  const client = buildWhirlpoolClient(context);
  let pool: Awaited<ReturnType<typeof client.getPool>> | undefined;
  for (const poolAddress of configuredPools) {
    const candidate = await client.getPool(new PublicKey(poolAddress));
    const { tokenMintA, tokenMintB } = candidate.getData();
    const matchesPair =
      (tokenMintA.toBase58() === inputMint && tokenMintB.toBase58() === outputMint) ||
      (tokenMintA.toBase58() === outputMint && tokenMintB.toBase58() === inputMint);
    if (matchesPair) {
      pool = candidate;
      break;
    }
  }
  if (!pool) throw new Error(`No configured Orca Devnet pool contains ${fromAsset.symbol} and ${toAsset.symbol}.`);
  const inputAmount = new BN(parseUnits(amount, fromAsset.decimals ?? 9).toString());
  const slippage = Percentage.fromFraction(Math.round(tolerancePercent * 100), 10000);
  const quote = await swapQuoteByInputToken(
    pool,
    inputMint,
    inputAmount,
    slippage,
    ORCA_WHIRLPOOL_PROGRAM_ID.toBase58(),
    context.fetcher,
  );
  const transaction = await pool.swap(quote, wallet.publicKey);
  const signature = await transaction.buildAndExecute();
  await trackSolanaTransactionWithPulsar({
    signature,
    rpcUrl: configuredAssets?.solanaNetwork?.rpcUrl || DEFAULT_SOLANA_RPC_URLS[cluster],
    cluster,
    label: `Solana ${fromAsset.symbol} → ${toAsset.symbol} swap`,
  });

  return {
    success: true,
    network: "solana",
    from: fromAsset.symbol,
    to: toAsset.symbol,
    amountIn: amount,
    estimatedAmountOut: formatUnits(quote.estimatedAmountOut.toString(), toAsset.decimals ?? 9),
    transactionHash: signature,
  };
}

async function swapSolana(amount: string, from: string, to: string, tolerancePercent: number): Promise<CordySwapResult> {
  const cluster = configuredAssets?.solanaNetwork?.cluster ?? "mainnet";
  if (cluster === "mainnet") return swapSolanaJupiter(amount, from, to, tolerancePercent, cluster);
  if (cluster === "devnet") return swapSolanaOrca(amount, from, to, tolerancePercent, cluster);
  throw new Error("Solana swaps are configured for Mainnet (Jupiter) and Devnet (Orca); Solana Testnet has no configured swap route.");
}

async function readSolanaBalance(requestedSymbol?: string): Promise<CordyBalanceResult> {
  const cluster = configuredAssets?.solanaNetwork?.cluster ?? "mainnet";
  const rpcUrl = configuredAssets?.solanaNetwork?.rpcUrl || DEFAULT_SOLANA_RPC_URLS[cluster];
  const ownerAddress = getActiveSolanaAddress();
  if (!ownerAddress) throw new Error("No Solana wallet is currently connected.");

  const clusterAssets = (configuredAssets?.solana ?? []).filter(
    (item) => !item.cluster || item.cluster === cluster,
  );
  let asset: SolanaAssetConfig | undefined;
  if (requestedSymbol) {
    const matches = clusterAssets.filter(
      (item) => item.symbol.toLowerCase() === requestedSymbol.toLowerCase(),
    );
    if (matches.length > 1) {
      throw new Error(`More than one ${requestedSymbol} asset matches Solana (${cluster}); make the JSON entries unique.`);
    }
    asset = matches[0] ?? (requestedSymbol.toLowerCase() === "sol"
      ? { symbol: "SOL", type: "native", decimals: 9 }
      : undefined);
    if (!asset) throw new Error(`No ${requestedSymbol} asset is configured for Solana (${cluster}).`);
  } else {
    asset = clusterAssets[0] ?? { symbol: "SOL", type: "native", decimals: 9 };
  }

  const rpc = createSolanaRpc(rpcUrl);
  const owner = toSolanaAddress(ownerAddress);
  if (asset.type === "native") {
    const response = await rpc.getBalance(owner).send();
    return {
      success: true,
      network: `Solana ${cluster}`,
      balance: formatUnits(response.value, asset.decimals ?? 9),
      asset: asset.symbol,
      postQuantum: false,
    };
  }

  const response = await rpc
    .getTokenAccountsByOwner(owner, { mint: toSolanaAddress(asset.mint) }, { encoding: "jsonParsed" })
    .send();
  const rawTotal = response.value.reduce(
    (sum, entry) => sum + BigInt(entry.account.data.parsed.info.tokenAmount.amount),
    0n,
  );
  return {
    success: true,
    network: `Solana ${cluster}`,
    balance: formatUnits(rawTotal, asset.decimals),
    asset: asset.symbol,
    postQuantum: false,
  };
}

async function transferSolana(amount: string, recipient: string, requestedSymbol?: string): Promise<CordyTransferResult> {
  const cluster = configuredAssets?.solanaNetwork?.cluster ?? "mainnet";
  const clusterAssets = (configuredAssets?.solana ?? []).filter((asset) => !asset.cluster || asset.cluster === cluster);
  const asset = requestedSymbol
    ? resolveSolanaSwapAsset(requestedSymbol, cluster)
    : clusterAssets[0] ?? { symbol: "SOL", type: "native" as const, decimals: 9 };
  const decimals = asset.type === "native" ? asset.decimals ?? 9 : asset.decimals;
  const rawAmount = parseUnits(amount, decimals);
  if (rawAmount <= 0n) throw new Error("Transfer amount must be greater than zero.");

  let recipientKey: PublicKey;
  try {
    recipientKey = new PublicKey(recipient);
  } catch {
    throw new Error("Recipient must be a valid Solana address.");
  }

  const wallet = getSolanaWalletForSigning(cluster);
  const rpcUrl = configuredAssets?.solanaNetwork?.rpcUrl || DEFAULT_SOLANA_RPC_URLS[cluster];
  const connection = new Connection(rpcUrl, "confirmed");
  const latestBlockhash = await connection.getLatestBlockhash("confirmed");
  const transaction = new Transaction({
    feePayer: wallet.publicKey,
    recentBlockhash: latestBlockhash.blockhash,
  });

  if (asset.type === "native") {
    if (rawAmount > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("SOL amount exceeds the supported transfer range.");
    transaction.add(SystemProgram.transfer({
      fromPubkey: wallet.publicKey,
      toPubkey: recipientKey,
      lamports: Number(rawAmount),
    }));
  } else {
    const {
      ASSOCIATED_TOKEN_PROGRAM_ID,
      TOKEN_PROGRAM_ID,
      TOKEN_2022_PROGRAM_ID,
      createAssociatedTokenAccountInstruction,
      createTransferCheckedInstruction,
      getAssociatedTokenAddress,
      getAccount,
    } = await import("@solana/spl-token");
    const mint = new PublicKey(asset.mint);
    const tokenProgramId = asset.programId ? new PublicKey(asset.programId) : TOKEN_PROGRAM_ID;
    if (!tokenProgramId.equals(TOKEN_PROGRAM_ID) && !tokenProgramId.equals(TOKEN_2022_PROGRAM_ID)) {
      throw new Error("The configured SPL token program is not supported for transfers.");
    }
    const sourceTokenAccount = await getAssociatedTokenAddress(mint, wallet.publicKey, false, tokenProgramId, ASSOCIATED_TOKEN_PROGRAM_ID);
    const destinationTokenAccount = await getAssociatedTokenAddress(mint, recipientKey, false, tokenProgramId, ASSOCIATED_TOKEN_PROGRAM_ID);
    let sourceAccount;
    try {
      sourceAccount = await getAccount(connection, sourceTokenAccount, "confirmed", tokenProgramId);
    } catch {
      throw new Error(`The connected wallet has no ${asset.symbol} token account.`);
    }
    if (sourceAccount.amount < rawAmount) throw new Error(`Insufficient ${asset.symbol} balance for this transfer.`);

    const destinationInfo = await connection.getAccountInfo(destinationTokenAccount, "confirmed");
    if (!destinationInfo) {
      transaction.add(createAssociatedTokenAccountInstruction(
        wallet.publicKey,
        destinationTokenAccount,
        recipientKey,
        mint,
        tokenProgramId,
        ASSOCIATED_TOKEN_PROGRAM_ID,
      ));
    }
    transaction.add(createTransferCheckedInstruction(
      sourceTokenAccount,
      mint,
      destinationTokenAccount,
      wallet.publicKey,
      rawAmount,
      asset.decimals,
      [],
      tokenProgramId,
    ));
  }

  const signed = await wallet.signTransaction(transaction);
  const signature = await connection.sendRawTransaction(signed.serialize());
  await trackSolanaTransactionWithPulsar({
    signature,
    rpcUrl,
    cluster,
    label: `Solana ${asset.symbol} transfer`,
  });
  return { success: true, asset: asset.symbol, network: "solana", transactionHash: signature };
}

/** Read the full-precision balance for the active wallet and selected asset. */
export function cordy_balance(options?: CordyBalanceOptions): Promise<CordyBalanceResult>;
export function cordy_balance(asset: string, network: CordyEvmNetworkSelector): Promise<CordyBalanceResult>;
export async function cordy_balance(
  optionsOrAsset?: CordyBalanceOptions | string,
  networkArg?: CordyEvmNetworkSelector,
): Promise<CordyBalanceResult> {
  
  try {
    const requestedAsset = typeof optionsOrAsset === "string" ? optionsOrAsset : optionsOrAsset?.asset;
    const networkSelector = typeof optionsOrAsset === "string" ? networkArg : optionsOrAsset?.network;
    const config = getActiveWagmiConfig();
    if (!config.state.current) {
      const { reconnect } = await import("wagmi/actions");
      await reconnect(config);
    }
    const activeWallet = getActiveWallet();
    requireWalletFamilyEnabled(activeWallet);
    if (networkSelector !== undefined && activeWallet !== "evm") {
      throw new Error("An EVM network can only be selected when an EVM wallet is connected.");
    }
    if (activeWallet === "solana") return await readSolanaBalance(requestedAsset);
    return activeWallet === "stellar"
      ? await readStellarBalance(requestedAsset)
      : await readEvmBalance(requestedAsset, networkSelector);
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Could not read wallet balance.",
    };
  }
}

async function transferStellar(amount: string, recipient: string, requestedSymbol?: string, memo?: string): Promise<CordyTransferResult> {
  const stellarConfig = requireStellarNetwork();
  if (!StrKey.isValidEd25519PublicKey(recipient)) throw new Error("Recipient must be a valid Stellar public address.");
  if (!/^\d+(\.\d{1,7})?$/.test(amount)) throw new Error("Stellar amounts support up to 7 decimal places.");
  const symbol = requestedSymbol || "XLM";

  const { mobileWallet, mobileAddress, mobileSelected } = await getMobileStellarWalletSelection();
  const access = mobileSelected ? undefined : await requestAccess();
  const sourceAddress = mobileSelected ? mobileAddress : access?.address;
  if (!sourceAddress) throw new Error("Could not access the connected Stellar wallet.");

  const networkDetails = mobileSelected ? undefined : await getNetworkDetails();
  const networkPassphrase = networkDetails?.networkPassphrase || stellarConfig.networkPassphrase;
  if (networkDetails?.networkPassphrase && networkDetails.networkPassphrase !== stellarConfig.networkPassphrase) {
    throw new Error(`Stellar network mismatch. Expected ${stellarConfig.networkPassphrase}, got ${networkDetails.networkPassphrase}.`);
  }
  const candidates = (configuredAssets?.stellar ?? []).filter(
    (asset) => asset.symbol.toLowerCase() === symbol.toLowerCase() &&
      (!asset.networkPassphrase || asset.networkPassphrase === networkPassphrase),
  );
  if (candidates.length > 1) throw new Error(`More than one ${symbol} asset matches this Stellar network; make the JSON entries unique.`);
  const assetConfig: StellarAssetConfig = candidates[0] ??
    (symbol.toLowerCase() === "xlm" ? { symbol: "XLM", type: "native" } : undefined)!;
  if (!assetConfig) throw new Error(`No ${symbol} asset is configured for this Stellar network.`);

  const stellarAsset = assetConfig.type === "native"
    ? Asset.native()
    : new Asset(assetConfig.code, assetConfig.issuer);
  const server = new Horizon.Server(stellarConfig.horizonUrl);
  await ensureStellarTrustline(server, sourceAddress, assetConfig, networkPassphrase, mobileSelected, mobileWallet);
  const sourceAccount = await server.loadAccount(sourceAddress);
  const assetBalance = assetConfig.type === "native"
    ? sourceAccount.balances.find((item) => item.asset_type === "native")
    : sourceAccount.balances.find((item) =>
      (item.asset_type === "credit_alphanum4" || item.asset_type === "credit_alphanum12") &&
      item.asset_code === assetConfig.code &&
      item.asset_issuer === assetConfig.issuer,
    );
  if (!assetBalance) {
    throw new Error(assetConfig.type === "native"
      ? `The connected Stellar account has no ${symbol} balance.`
      : `The connected Stellar account has no ${symbol} trustline from the configured issuer.`);
  }
  const requiredBalance = Number(amount) + (assetConfig.type === "native" ? 0.00001 : 0);
  if (Number(assetBalance.balance) < requiredBalance) throw new Error(`Insufficient ${symbol} balance for this transfer.`);

  const builder = new TransactionBuilder(sourceAccount, { fee: BASE_FEE, networkPassphrase })
    .addOperation(Operation.payment({ destination: recipient, asset: stellarAsset, amount: Number(amount).toFixed(7) }))
    .setTimeout(180);

  const memoText = memo?.trim();
  if (memoText) {
    if (new TextEncoder().encode(memoText).length > 28) throw new Error("Stellar text memos must be 28 bytes or fewer.");
    builder.addMemo(Memo.text(memoText));
  }

  const unsignedTx = builder.build();
  const signedTxXdr = mobileSelected
    ? await mobileWallet.signWithPairedStellarMobileWallet(unsignedTx.toXDR(), networkPassphrase, sourceAddress)
    : (await freighterSignTransaction(unsignedTx.toXDR(), { networkPassphrase, address: sourceAddress })).signedTxXdr;
  if (!signedTxXdr) throw new Error("Stellar wallet signing was rejected.");

  const signedTx = TransactionBuilder.fromXDR(signedTxXdr, networkPassphrase);
  const receipt = await server.submitTransaction(signedTx);
  if (!receipt.successful || !receipt.hash) throw new Error("Stellar transfer did not complete successfully.");
  recordStellarTransactionInHistory({ hash: receipt.hash, from: sourceAddress, networkPassphrase, title: "Stellar transfer", type: "TRANSFER", description: `${amount} ${symbol} to ${recipient}` });

  return { success: true, asset: symbol, network: "stellar", transactionHash: receipt.hash };
}

async function swapEvm(
  amount: string,
  fromSymbol: string,
  toSymbol: string,
  tolerancePercent: number,
  options: CordySwapOptions = {},
  networkSelector?: CordyEvmNetworkSelector,
): Promise<CordySwapResult> {
  const walletConfig = getActiveWagmiConfig();
  const current = walletConfig.state.current;
  const connection = current ? walletConfig.state.connections.get(current) : undefined;
  if (!connection) throw new Error("No EVM wallet is currently connected.");

  const rawProvider = await connection.connector.getProvider();
  const selectedNetwork = networkSelector === undefined ? undefined : resolveEvmNetworkSelector(networkSelector);
  const provider = await getEvmProviderForNetwork(rawProvider as Eip1193Provider, selectedNetwork);
  const chain = await provider.getNetwork();
  const chainId = Number(chain.chainId);
  requireConfiguredEvmNetwork(configuredAssets, chainId, selectedNetwork?.name ?? chain.name);
  const networkConfig = resolveEvmSwapNetworkConfig(chainId);
  const networkName = networkConfig?.name || chain.name;
  const fromAsset = resolveConfiguredEvmSwapAsset(fromSymbol, chainId);
  const toAsset = resolveConfiguredEvmSwapAsset(toSymbol, chainId);
  if (fromSymbol.toLowerCase() === toSymbol.toLowerCase()) throw new Error("Choose two different assets to swap.");

  if (!networkConfig) throw new Error(`No swap network configuration found for ${networkName} (chain ID ${chainId}).`);
  const isNative = (asset: EvmAssetConfig) => asset.type === "native" || !asset.contractAddress;
  const fromNative = isNative(fromAsset);
  const toNative = isNative(toAsset);
  const wrappedNative = networkConfig.wrappedNativeTokenAddress;
  if ((fromNative || toNative) && (!wrappedNative || !isAddress(wrappedNative))) {
    throw new Error(`Configure wrappedNativeTokenAddress for ${networkName} in assets JSON to swap its native currency.`);
  }
  const fromAddress = fromNative ? wrappedNative! : fromAsset.contractAddress!;
  const toAddress = toNative ? wrappedNative! : toAsset.contractAddress!;
  if (!isAddress(fromAddress) || !isAddress(toAddress)) throw new Error("A configured swap asset has an invalid token contract address.");
  if (fromAddress.toLowerCase() === toAddress.toLowerCase()) throw new Error("These assets resolve to the same token contract and cannot be swapped.");

  const signer = await provider.getSigner(connection.accounts[0]);
  const sender = await signer.getAddress();
  const inputAmount = normalizedAmount(amount);
  const inputDecimals = fromNative ? 18 : fromAsset.decimals ?? Number(await new Contract(fromAddress, ERC20_SWAP_ABI, provider).decimals());
  const outputDecimals = toNative ? 18 : toAsset.decimals ?? Number(await new Contract(toAddress, ERC20_SWAP_ABI, provider).decimals());
  const amountIn = parseUnits(inputAmount, inputDecimals);
  const version = options.version ?? "auto";
  if (version !== "auto" && version !== "v2" && version !== "v3") throw new Error("Swap version must be auto, v2, or v3.");
  const candidates: Array<{ version: "v2" | "v3"; quotedOut: bigint; feeTier?: number }> = [];
  const v2RouterAddress = networkConfig.swapRouterAddress;
  if ((version === "auto" || version === "v2") && v2RouterAddress && isAddress(v2RouterAddress)) {
    try {
      const router = new Contract(v2RouterAddress, V2_SWAP_ROUTER_ABI, provider);
      const amounts = await router.getFunction("getAmountsOut").staticCall(amountIn, [fromAddress, toAddress]);
      const quotedOut = BigInt(amounts[amounts.length - 1].toString());
      if (quotedOut > 0n) candidates.push({ version: "v2", quotedOut });
    } catch {
      // A missing pool or unsupported route should not prevent trying V3 in auto mode.
    }
  }

  const v3 = networkConfig.swapV3;
  if ((version === "auto" || version === "v3") && v3 && isAddress(v3.routerAddress) && isAddress(v3.quoterAddress)) {
    const feeTiers = options.feeTiers ?? (v3.feeTiers?.length ? v3.feeTiers : [500, 3000, 10000]);
    if (options.feeTiers && (!options.feeTiers.length || options.feeTiers.some((feeTier) =>
      !Number.isInteger(feeTier) || feeTier <= 0 || feeTier >= 1_000_000,
    ))) {
      throw new Error("Per-swap feeTiers must be a non-empty array of integer pool fee values between 1 and 999999.");
    }
    const quoter = new Contract(v3.quoterAddress, V3_QUOTER_V2_ABI, provider);
    for (const feeTier of feeTiers) {
      if (!Number.isInteger(feeTier) || feeTier <= 0 || feeTier >= 1_000_000) continue;
      try {
        const quote = await quoter.getFunction("quoteExactInputSingle").staticCall({
          tokenIn: fromAddress,
          tokenOut: toAddress,
          amountIn,
          fee: feeTier,
          sqrtPriceLimitX96: 0,
        });
        const quotedOut = BigInt(quote[0].toString());
        if (quotedOut > 0n) candidates.push({ version: "v3", quotedOut, feeTier });
      } catch {
        // This fee tier may not have a pool or may not be enabled on this deployment.
      }
    }
  }

  const candidate = candidates
    .filter((item) => version === "auto" || item.version === version)
    .sort((a, b) => a.quotedOut === b.quotedOut ? 0 : a.quotedOut > b.quotedOut ? -1 : 1)[0];
  if (!candidate) {
    if (version === "v2" && (!v2RouterAddress || !isAddress(v2RouterAddress))) {
      throw new Error(`No valid V2 swap router is configured for ${networkName}. Add swapRouterAddress to its network entry.`);
    }
    if (version === "v3" && (!v3 || !isAddress(v3.routerAddress) || !isAddress(v3.quoterAddress))) {
      throw new Error(`No valid V3 router and QuoterV2 are configured for ${networkName}. Add swapV3 to its network entry.`);
    }
    throw new Error(`No V2 or V3 quote is available for ${fromSymbol} to ${toSymbol} on ${networkName}. Check the router configuration, fee tiers, and pool liquidity.`);
  }

  const quotedOut = candidate.quotedOut;
  const minOut = quotedOut * swapMinimumOutputBps(tolerancePercent) / SWAP_BPS_DENOMINATOR;
  const deadline = Math.floor(Date.now() / 1000) + 20 * 60;

  let transaction;
  let selectedRouterAddress: string;
  if (candidate.version === "v2") {
    selectedRouterAddress = v2RouterAddress!;
    const router = new Contract(selectedRouterAddress, V2_SWAP_ROUTER_ABI, signer);
    const path = [fromAddress, toAddress];
    if (fromNative) {
      transaction = await router.getFunction("swapExactETHForTokens").send(minOut, path, sender, deadline, { value: amountIn });
    } else {
      const token = new Contract(fromAddress, ERC20_SWAP_ABI, signer);
      const allowance = BigInt((await token.allowance(sender, selectedRouterAddress)).toString());
      if (allowance < amountIn) {
        if (allowance > 0n) {
          const reset = await token.approve(selectedRouterAddress, 0n);
          const resetReceipt = await reset.wait();
          if (!resetReceipt || resetReceipt.status !== 1) throw new Error(`Could not reset the ${fromSymbol} swap allowance.`);
        }
        const approval = await token.approve(selectedRouterAddress, amountIn);
        const approvalReceipt = await approval.wait();
        if (!approvalReceipt || approvalReceipt.status !== 1) throw new Error(`Could not approve ${fromSymbol} for the swap.`);
      }
      transaction = toNative
        ? await router.getFunction("swapExactTokensForETH").send(amountIn, minOut, path, sender, deadline)
        : await router.getFunction("swapExactTokensForTokens").send(amountIn, minOut, path, sender, deadline);
    }
  } else {
    selectedRouterAddress = v3!.routerAddress;
    const routerAbi = v3!.routerType === "swapRouter02" ? V3_ROUTER_02_ABI : V3_ROUTER_ABI;
    const router = new Contract(selectedRouterAddress, routerAbi, signer);
    if (!fromNative) {
      const token = new Contract(fromAddress, ERC20_SWAP_ABI, signer);
      const allowance = BigInt((await token.allowance(sender, selectedRouterAddress)).toString());
      if (allowance < amountIn) {
        if (allowance > 0n) {
          const reset = await token.approve(selectedRouterAddress, 0n);
          const resetReceipt = await reset.wait();
          if (!resetReceipt || resetReceipt.status !== 1) throw new Error(`Could not reset the ${fromSymbol} swap allowance.`);
        }
        const approval = await token.approve(selectedRouterAddress, amountIn);
        const approvalReceipt = await approval.wait();
        if (!approvalReceipt || approvalReceipt.status !== 1) throw new Error(`Could not approve ${fromSymbol} for the swap.`);
      }
    }
    const routerRecipient = toNative ? selectedRouterAddress : sender;
    const params = v3!.routerType === "swapRouter02"
      ? [fromAddress, toAddress, candidate.feeTier!, routerRecipient, amountIn, minOut, 0n]
      : [fromAddress, toAddress, candidate.feeTier!, routerRecipient, deadline, amountIn, minOut, 0n];
    const swapData = router.interface.encodeFunctionData("exactInputSingle", [params]);
    const overrides = fromNative ? { value: amountIn } : {};
    transaction = toNative
      ? await router.getFunction("multicall").send([
        swapData,
        router.interface.encodeFunctionData("unwrapWETH9", [minOut, sender]),
      ], overrides)
      : await router.getFunction("exactInputSingle").send(params, overrides);
  }
  const receipt = await trackEvmTransactionWithPulsar({
    hash: transaction.hash,
    chainId,
    label: `${fromSymbol} to ${toSymbol} swap`,
    receiptAttempts: Infinity,
  });
  if (receipt.status !== "success") throw new Error(`The ${fromSymbol} to ${toSymbol} swap failed on ${networkName}.`);

  return {
    success: true,
    network: "evm",
    from: fromAsset.symbol,
    to: toAsset.symbol,
    amountIn: inputAmount,
    estimatedAmountOut: formatUnits(quotedOut, outputDecimals),
    version: candidate.version,
    ...(candidate.feeTier ? { feeTier: candidate.feeTier } : {}),
    transactionHash: receipt.hash || transaction.hash,
  };
}

function stellarAssetFromConfig(asset: StellarAssetConfig): Asset {
  return asset.type === "native" ? Asset.native() : new Asset(asset.code, asset.issuer);
}

function normalizeContractReturnValue(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return value.map(normalizeContractReturnValue);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).filter((key) => !/^\d+$/.test(key));
    if (keys.length) return Object.fromEntries(keys.map((key) => [key, normalizeContractReturnValue(record[key])]));
  }
  return value;
}

async function cordyEvmContracts(options: CordyEvmContractCallOptions): Promise<CordyContractCallResult> {
  let transactionHash: string | undefined;
  try {
    if (typeof window === "undefined") throw new Error("EVM contract calls must be started in the browser.");
    requireWalletFamilyEnabled("evm");
    if (getActiveWallet() !== "evm") throw new Error("Connect and select an EVM wallet before invoking an EVM contract.");
    if (!isAddress(options.contractAddress)) throw new Error("Provide a valid EVM contract address.");
    const method = options.method?.trim();
    if (!method) throw new Error("Provide an EVM contract method name.");
    if (options.args !== undefined && !Array.isArray(options.args)) throw new Error("EVM contract args must be an array.");
    if (!Array.isArray(options.abi) && typeof options.abi !== "string") throw new Error("Provide a valid EVM contract ABI.");
    if (options.value !== undefined && (typeof options.value === "string" && !/^\d+$/.test(options.value))) {
      throw new Error("EVM payable value must be a non-negative integer amount in wei.");
    }

    const walletConfig = getActiveWagmiConfig();
    const current = walletConfig.state.current;
    const connection = current ? walletConfig.state.connections.get(current) : undefined;
    if (!connection) throw new Error("No EVM wallet is currently connected.");
    const rawProvider = await connection.connector.getProvider();
    const browserProvider = new BrowserProvider(rawProvider as Eip1193Provider);
    const walletNetwork = await browserProvider.getNetwork();
    const selectedNetwork = options.chainId === undefined
      ? undefined
      : resolveEvmNetworkSelector(options.chainId);
    const chainId = selectedNetwork?.chainId ?? Number(walletNetwork.chainId);
    const networkName = selectedNetwork?.name ?? walletNetwork.name;
    requireConfiguredEvmNetwork(configuredAssets, chainId, networkName);

    if (options.readOnly) {
      const rpcUrl = selectedNetwork?.rpcUrl ?? configuredAssets?.networks?.find((network) => network.chainId === chainId)?.rpcUrl;
      const provider = await getEvmReadProvider(browserProvider, chainId, networkName, rpcUrl);
      const contract = new Contract(options.contractAddress, options.abi, provider);
      const returnValue = await contract.getFunction(method).staticCall(...(options.args ?? []));
      return { success: true, network: "evm", contractAddress: options.contractAddress, method, status: "simulated", returnValue: normalizeContractReturnValue(returnValue) };
    }

    const provider = await getEvmProviderForNetwork(rawProvider as Eip1193Provider, selectedNetwork);
    const signer = await provider.getSigner(connection.accounts[0]);
    const contract = new Contract(options.contractAddress, options.abi, signer);
    const overrides = options.value === undefined ? undefined : { value: BigInt(options.value) };
    const transaction = overrides
      ? await contract.getFunction(method).send(...(options.args ?? []), overrides)
      : await contract.getFunction(method).send(...(options.args ?? []));
    transactionHash = transaction.hash;
    const tracked = await trackEvmTransactionWithPulsar({ hash: transactionHash, chainId, label: `Contract ${method}`, receiptAttempts: Infinity });
    return {
      success: true,
      network: "evm",
      contractAddress: options.contractAddress,
      method,
      transactionHash: tracked.hash,
      status: tracked.status === "success" ? "confirmed" : "submitted",
    };
  } catch (error) {
    return {
      success: false,
      network: "evm",
      ...(options.contractAddress ? { contractAddress: options.contractAddress } : {}),
      ...(options.method ? { method: options.method } : {}),
      ...(transactionHash ? { transactionHash } : {}),
      error: error instanceof Error ? error.message : "EVM contract invocation failed.",
    };
  }
}

async function cordySolanaContracts(options: CordySolanaContractCallOptions): Promise<CordyContractCallResult> {
  let transactionHash: string | undefined;
  try {
    if (typeof window === "undefined") throw new Error("Solana contract calls must be started in the browser.");
    requireWalletFamilyEnabled("solana");
    if (getActiveWallet() !== "solana") throw new Error("Connect and select a Solana wallet before invoking a Solana program.");
    const method = options.method?.trim();
    if (!method) throw new Error("Provide a Solana instruction method label.");
    if (!/^0x(?:[0-9a-fA-F]{2})*$/.test(options.instructionData)) throw new Error("instructionData must be an even-length 0x-prefixed hex string.");
    const cluster = configuredAssets?.solanaNetwork?.cluster ?? "mainnet";
    const rpcUrl = configuredAssets?.solanaNetwork?.rpcUrl || DEFAULT_SOLANA_RPC_URLS[cluster];
    const wallet = getSolanaWalletForSigning(cluster);
    const programId = new PublicKey(options.programId);
    const keys = (options.accounts ?? []).map((account) => ({
      pubkey: new PublicKey(account.address),
      isSigner: account.isSigner ?? false,
      isWritable: account.isWritable ?? false,
    }));
    const data = Uint8Array.from((options.instructionData.slice(2).match(/.{2}/g) ?? []).map((byte) => Number.parseInt(byte, 16)));
    const connection = new Connection(rpcUrl, "confirmed");
    const latestBlockhash = await connection.getLatestBlockhash("confirmed");
    const transaction = new Transaction({ feePayer: wallet.publicKey, recentBlockhash: latestBlockhash.blockhash });
    transaction.add(new TransactionInstruction({
      programId,
      keys,
      data: data as unknown as ConstructorParameters<typeof TransactionInstruction>[0]["data"],
    }));
    if (options.readOnly) {
      const simulation = await connection.simulateTransaction(transaction, [], false);
      if (simulation.value.err) throw new Error(`Solana program simulation failed: ${JSON.stringify(simulation.value.err)}`);
      return {
        success: true,
        network: "solana",
        programId: programId.toBase58(),
        method,
        status: "simulated",
        returnValue: { logs: simulation.value.logs ?? [], returnData: simulation.value.returnData ?? null, unitsConsumed: simulation.value.unitsConsumed ?? null },
      };
    }

    const signed = await wallet.signTransaction(transaction);
    transactionHash = await connection.sendRawTransaction(signed.serialize());
    await trackSolanaTransactionWithPulsar({ signature: transactionHash, rpcUrl, cluster, label: `Program ${method}` });
    return { success: true, network: "solana", programId: programId.toBase58(), method, transactionHash, status: "confirmed" };
  } catch (error) {
    return {
      success: false,
      network: "solana",
      ...(options.programId ? { programId: options.programId } : {}),
      ...(options.method ? { method: options.method } : {}),
      ...(transactionHash ? { transactionHash } : {}),
      error: error instanceof Error ? error.message : "Solana program invocation failed.",
    };
  }
}

/** Call a Soroban contract, EVM contract, or Solana program through the active wallet. */
export async function cordy_contracts(options: CordyContractCallOptions): Promise<CordyContractCallResult> {
  if (options.network === "evm") return cordyEvmContracts(options);
  if (options.network === "solana") return cordySolanaContracts(options);
  return cordyStellarContracts(options);
}

/** Simulate, sign, and submit a Soroban contract invocation with the active Stellar wallet. */
async function cordyStellarContracts(options: CordyStellarContractCallOptions): Promise<CordyContractCallResult> {
  let transactionHash: string | undefined;
  let sourceAddress: string | undefined;
  let networkPassphrase: string | undefined;
  try {
    if (typeof window === "undefined") throw new Error("Soroban contract calls must be started in the browser.");
    requireWalletFamilyEnabled("stellar");
    if (getActiveWallet() !== "stellar") throw new Error("Connect and select a Stellar wallet before invoking a Soroban contract.");

    const stellarConfig = requireStellarNetwork();
    if (!stellarConfig.sorobanRpcUrl) throw new Error("Configure stellarNetwork.sorobanRpcUrl to invoke Soroban contracts.");
    const contractId = options.contractId?.trim() || stellarConfig.contractId;
    const method = options.method?.trim();
    if (!contractId) throw new Error("Provide a Soroban contractId or configure stellarNetwork.contractId.");
    if (!StrKey.isValidContract(contractId)) throw new Error("Provide a valid Stellar Soroban contract ID.");
    if (!method || !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(method)) throw new Error("Provide a valid Soroban contract method name.");
    if (options.args && !Array.isArray(options.args)) throw new Error("Soroban contract args must be an array of typed values.");
    const timeoutSeconds = options.timeoutSeconds ?? 120;
    if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > 3600) throw new Error("timeoutSeconds must be an integer from 1 to 3600.");

    const { mobileWallet, mobileAddress, mobileSelected } = await getMobileStellarWalletSelection();
    const access = mobileSelected ? undefined : await requestAccess();
    sourceAddress = mobileSelected ? mobileAddress ?? undefined : access?.address;
    if (!sourceAddress) throw new Error("Could not access the connected Stellar wallet.");
    const walletNetwork = mobileSelected ? undefined : await getNetworkDetails();
    networkPassphrase = walletNetwork?.networkPassphrase || stellarConfig.networkPassphrase;
    if (networkPassphrase !== stellarConfig.networkPassphrase) {
      throw new Error(`Stellar network mismatch. Expected ${stellarConfig.networkPassphrase}, got ${networkPassphrase}.`);
    }

    const server = new rpc.Server(stellarConfig.sorobanRpcUrl);
    const account = await server.getAccount(sourceAddress);
    const transaction = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase })
      .addOperation(new StellarContract(contractId).call(method, ...(options.args ?? []).map(encodeSorobanArgument)))
      .setTimeout(timeoutSeconds)
      .build();
    const simulation = await server.simulateTransaction(transaction);
    if (rpc.Api.isSimulationError(simulation)) {
      throw new Error(`Soroban simulation failed: ${JSON.stringify(simulation)}`);
    }
    if (options.readOnly) {
      return {
        success: true,
        network: "stellar",
        contractId,
        method,
        status: "simulated",
        ...(rpc.Api.isSimulationSuccess(simulation) && simulation.result?.retval
          ? { returnValue: scValToNative(simulation.result.retval) }
          : {}),
      };
    }
    const prepared = rpc.assembleTransaction(transaction, simulation).build();
    const signedTxXdr = mobileSelected
      ? await mobileWallet.signWithPairedStellarMobileWallet(prepared.toXDR(), networkPassphrase, sourceAddress)
      : (await freighterSignTransaction(prepared.toXDR(), { networkPassphrase, address: sourceAddress })).signedTxXdr;
    if (!signedTxXdr) throw new Error("Stellar wallet signing was rejected.");

    const submission = await server.sendTransaction(TransactionBuilder.fromXDR(signedTxXdr, networkPassphrase));
    if (submission.status === "ERROR") throw new Error(`Soroban transaction submission failed: ${JSON.stringify(submission)}`);
    transactionHash = submission.hash;
    recordStellarTransactionInHistory({ hash: transactionHash, from: sourceAddress, networkPassphrase, title: `Soroban ${method}`, type: "CONTRACT", pending: true });

    let completed: Awaited<ReturnType<typeof server.getTransaction>>;
    try {
      completed = await server.getTransaction(transactionHash);
      for (let poll = 0; completed.status === "NOT_FOUND" && poll < 30; poll += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        completed = await server.getTransaction(transactionHash);
      }
    } catch (error) {
      return {
        success: true,
        network: "stellar",
        contractId,
        method,
        transactionHash,
        status: "submitted",
        warning: `The transaction was submitted, but confirmation could not be checked: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
    if (completed.status === "SUCCESS") {
      recordStellarTransactionInHistory({ hash: transactionHash, from: sourceAddress, networkPassphrase, title: `Soroban ${method}`, type: "CONTRACT" });
      return {
        success: true,
        network: "stellar",
        contractId,
        method,
        transactionHash,
        status: "confirmed",
        ...(completed.returnValue ? { returnValue: scValToNative(completed.returnValue) } : {}),
      };
    }
    if (completed.status === "FAILED") {
      recordStellarTransactionInHistory({ hash: transactionHash, from: sourceAddress, networkPassphrase, title: `Soroban ${method}`, type: "CONTRACT", status: TransactionStatus.Failed });
      throw new Error(`Soroban contract call failed: ${JSON.stringify(completed)}`);
    }
    return { success: true, network: "stellar", contractId, method, transactionHash, status: "submitted" };
  } catch (error) {
    return {
      success: false,
      network: "stellar",
      ...(options.contractId ? { contractId: options.contractId } : {}),
      ...(options.method ? { method: options.method } : {}),
      ...(transactionHash ? { transactionHash } : {}),
      error: error instanceof Error ? error.message : "Soroban contract invocation failed.",
    };
  }
}

async function swapStellar(amount: string, fromSymbol: string, toSymbol: string, tolerancePercent: number): Promise<CordySwapResult> {
  const stellarConfig = requireStellarNetwork();
  if (fromSymbol.toLowerCase() === toSymbol.toLowerCase()) throw new Error("Choose two different assets to swap.");
  if (!/^\d+(\.\d{1,7})?$/.test(amount)) throw new Error("Stellar swap amounts support up to 7 decimal places.");

  const { mobileWallet, mobileAddress, mobileSelected } = await getMobileStellarWalletSelection();
  const access = mobileSelected ? undefined : await requestAccess();
  const source = mobileSelected ? mobileAddress : access?.address;
  if (!source) throw new Error("Could not access the connected Stellar wallet.");
  const networkDetails = mobileSelected ? undefined : await getNetworkDetails();
  const passphrase = networkDetails?.networkPassphrase || stellarConfig.networkPassphrase;
  if (networkDetails?.networkPassphrase && passphrase !== stellarConfig.networkPassphrase) throw new Error(`Stellar network mismatch. Expected ${stellarConfig.networkPassphrase}, got ${passphrase}.`);
  const fromAsset = resolveConfiguredStellarSwapAsset(fromSymbol, passphrase);
  const toAsset = resolveConfiguredStellarSwapAsset(toSymbol, passphrase);
  const server = new Horizon.Server(stellarConfig.horizonUrl);
  await ensureStellarTrustline(server, source, fromAsset, passphrase, mobileSelected, mobileWallet);
  await ensureStellarTrustline(server, source, toAsset, passphrase, mobileSelected, mobileWallet);
  const stellarFrom = stellarAssetFromConfig(fromAsset);
  const stellarTo = stellarAssetFromConfig(toAsset);
  const sourceAccount = await server.loadAccount(source);
  const paths = await server.strictSendPaths(stellarFrom, amount, [stellarTo]).call();
  const route = paths.records[0];
  if (!route) throw new Error(`No Stellar path is available to swap ${fromSymbol} to ${toSymbol}.`);
  const minOut = (Number(route.destination_amount) * Number(swapMinimumOutputBps(tolerancePercent)) / Number(SWAP_BPS_DENOMINATOR)).toFixed(7);
  const routeAssets = route.path.map((item) => item.asset_type === "native"
    ? Asset.native()
    : new Asset(item.asset_code, item.asset_issuer));
  const transaction = new TransactionBuilder(sourceAccount, { fee: BASE_FEE, networkPassphrase: passphrase })
    .addOperation(Operation.pathPaymentStrictSend({
      sendAsset: stellarFrom,
      sendAmount: amount,
      destination: source,
      destAsset: stellarTo,
      destMin: minOut,
      path: routeAssets,
    }))
    .setTimeout(180)
    .build();
  const signedTxXdr = mobileSelected
    ? await mobileWallet.signWithPairedStellarMobileWallet(transaction.toXDR(), passphrase, source)
    : (await freighterSignTransaction(transaction.toXDR(), { networkPassphrase: passphrase, address: source })).signedTxXdr;
  if (!signedTxXdr) throw new Error("Stellar wallet signing was rejected.");
  const receipt = await server.submitTransaction(TransactionBuilder.fromXDR(signedTxXdr, passphrase));
  if (!receipt.successful || !receipt.hash) throw new Error("The Stellar swap did not complete successfully.");
  await recordStellarTransactionInHistory({ hash: receipt.hash, from: source, networkPassphrase: passphrase, title: "Stellar swap", type: "SWAP", description: `${amount} ${fromAsset.symbol} to ${toAsset.symbol}` });
  return {
    success: true,
    network: "stellar",
    from: fromAsset.symbol,
    to: toAsset.symbol,
    amountIn: amount,
    estimatedAmountOut: route.destination_amount,
    transactionHash: receipt.hash,
  };
}

/** Swap configured assets using the active wallet; EVM calls may select a configured network. */
export function cordy_swap(
  amount: number | string,
  from: string,
  to: string,
  tolerancePercent?: number,
  options?: CordySwapOptions,
): Promise<CordySwapResult>;
export function cordy_swap(
  amount: number | string,
  network: CordyEvmNetworkSelector,
  from: string,
  to: string,
  tolerancePercent?: number,
  options?: CordySwapOptions,
): Promise<CordySwapResult>;
export async function cordy_swap(
  amount: number | string,
  fromOrNetwork: string | number,
  toOrFrom: string,
  toleranceOrTo?: number | string,
  optionsOrTolerance?: CordySwapOptions | number,
  networkOptions?: CordySwapOptions,
): Promise<CordySwapResult> {
  try {
    const usesNetworkSelector = typeof fromOrNetwork === "number" || typeof toleranceOrTo === "string";
    let networkSelector: CordyEvmNetworkSelector | undefined;
    let from: string;
    let to: string;
    let tolerancePercent = DEFAULT_SWAP_TOLERANCE_PERCENT;
    let options: CordySwapOptions = {};
    if (usesNetworkSelector) {
      if (typeof toleranceOrTo !== "string") {
        throw new Error("Specify the source and destination assets after the selected EVM network.");
      }
      networkSelector = fromOrNetwork;
      from = toOrFrom;
      to = toleranceOrTo;
      if (typeof optionsOrTolerance === "number") tolerancePercent = optionsOrTolerance;
      else if (optionsOrTolerance && typeof optionsOrTolerance === "object") options = optionsOrTolerance;
      if (networkOptions !== undefined) options = networkOptions;
    } else {
      from = fromOrNetwork;
      to = toOrFrom;
      if (typeof toleranceOrTo === "number") tolerancePercent = toleranceOrTo;
      if (optionsOrTolerance && typeof optionsOrTolerance === "object") options = optionsOrTolerance;
    }
    swapMinimumOutputBps(tolerancePercent);
    const normalized = normalizedAmount(amount);
    const activeWallet = getActiveWallet();
    requireWalletFamilyEnabled(activeWallet);
    if (networkSelector !== undefined && activeWallet !== "evm") {
      throw new Error("An EVM network can only be selected when an EVM wallet is connected.");
    }
    if (activeWallet === "solana") return await swapSolana(normalized, from, to, tolerancePercent);
    return activeWallet === "stellar"
      ? await swapStellar(normalized, from, to, tolerancePercent)
      : await swapEvm(normalized, from, to, tolerancePercent, options, networkSelector);
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "Could not swap the selected assets." };
  }
}

/** Configure a caller-owned JSON asset registry (unified or separated) before requesting transfers. */
export function cordy_configure(options: CordyConfigInput): void {
  configureCordyAssets(options);
}

/** Send a configured asset using the active wallet; EVM calls may select a configured network. */
export function cordy_transfer(
  amount: number | string,
  recipient: string,
  options?: CordyTransferOptions,
): Promise<CordyTransferResult>;
export function cordy_transfer(
  amount: number | string,
  recipient: string,
  network: CordyEvmNetworkSelector,
  options?: CordyTransferOptions,
): Promise<CordyTransferResult>;
export async function cordy_transfer(
  amount: number | string,
  recipient: string,
  networkOrOptions?: CordyTransferOptions | CordyEvmNetworkSelector,
  networkOptions?: CordyTransferOptions,
): Promise<CordyTransferResult> {
  try {
    const normalized = normalizedAmount(amount);
    const networkSelector = typeof networkOrOptions === "number" || typeof networkOrOptions === "string"
      ? networkOrOptions
      : undefined;
    const options = networkOrOptions && typeof networkOrOptions === "object"
      ? networkOrOptions
      : networkOptions ?? {};
    const activeWallet = getActiveWallet();
    requireWalletFamilyEnabled(activeWallet);
    if (networkSelector !== undefined && activeWallet !== "evm") {
      throw new Error("An EVM network can only be selected when an EVM wallet is connected.");
    }
    if (activeWallet === "solana") return await transferSolana(normalized, recipient, options.asset);
    return activeWallet === "stellar"
      ? await transferStellar(normalized, recipient, options.asset, options.memo)
      : await transferEvm(normalized, recipient, options.asset, networkSelector);
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Transfer failed.",
    };
  }
}
