import { Horizon } from "@stellar/stellar-sdk";
import { getNetworkDetails } from "@stellar/varial-sdk";
import { getCordyRuntimeConfig, isStellarConfigReady } from "../client/runtimeConfig";

export function isStellarEnvironmentConfigured(): boolean {
  return isStellarConfigReady();
}

export type StellarBalanceAsset =
  | { symbol: string; type: "native"; networkPassphrase?: string }
  | { symbol: string; type: "credit"; code: string; issuer: string; networkPassphrase?: string };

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
export default async function loadStellarBalance(
  accountId: string,
  options: StellarBalanceOptions = {},
): Promise<StellarBalanceResult> {
  const runtimeConfig = getCordyRuntimeConfig();
  const stellarConfig = runtimeConfig?.stellarNetwork;
  const horizonUrl = options.horizonUrl || stellarConfig?.horizonUrl;
  const configuredPassphrase = options.networkPassphrase || stellarConfig?.networkPassphrase;
  if (!isStellarEnvironmentConfigured() || !horizonUrl || !configuredPassphrase) {
    throw new Error("Stellar is not configured. Add stellarNetwork and Stellar assets to the JSON passed to ProvidersClientWrapper.");
  }
  const networkDetails = options.checkWalletNetwork === false ? undefined : await getNetworkDetails();
  const expectedPassphrase = configuredPassphrase;
  const freighterPassphrase = networkDetails?.networkPassphrase;

  if (freighterPassphrase && freighterPassphrase !== expectedPassphrase) {
    throw new Error(`Freighter network mismatch. Expected ${expectedPassphrase}, got ${freighterPassphrase}.`);
  }

  const networkPassphrase = freighterPassphrase || expectedPassphrase;
  const requestedSymbol = options.asset?.symbol || options.assetSymbol || "XLM";
  let asset = options.asset;

  if (!asset) {
    const candidates = (options.assets ?? runtimeConfig?.stellar ?? []).filter((candidate) =>
      candidate.symbol.toLowerCase() === requestedSymbol.toLowerCase() &&
      (!candidate.networkPassphrase || candidate.networkPassphrase === networkPassphrase),
    );
    if (candidates.length > 1) {
      throw new Error(`More than one ${requestedSymbol} asset matches this Stellar network; make the JSON entries unique.`);
    }
    asset = candidates[0];
  }

  if (!asset && requestedSymbol.toLowerCase() === "xlm") {
    asset = { symbol: "XLM", type: "native" };
  }
  if (!asset) throw new Error(`No ${requestedSymbol} asset is configured for this Stellar network.`);
  if (asset.networkPassphrase && asset.networkPassphrase !== networkPassphrase) {
    throw new Error(`The ${asset.symbol} asset is not configured for the connected Stellar network.`);
  }

  const server = new Horizon.Server(horizonUrl);
  let account: Awaited<ReturnType<typeof server.loadAccount>> | undefined;
  try {
    account = await server.loadAccount(accountId);
  } catch (error) {
    // Horizon returns 404 for a valid Stellar address that has never been
    // funded. That account has no balances yet, so represent it as zero XLM.
    const status = typeof error === "object" && error !== null && "response" in error
      ? (error as { response?: { status?: unknown } }).response?.status
      : undefined;
    if (status !== 404) throw error;
  }
  const balance = asset.type === "native"
    ? account?.balances.find((item) => item.asset_type === "native")
    : account?.balances.find((item) =>
      (item.asset_type === "credit_alphanum4" || item.asset_type === "credit_alphanum12") &&
      item.asset_code === asset.code &&
      item.asset_issuer === asset.issuer,
    );

  return {
    address: accountId,
    network: networkDetails?.network || (expectedPassphrase.toLowerCase().includes("test") ? "TESTNET" : "PUBLIC"),
    networkPassphrase,
    balance: balance?.balance ?? "0",
    asset: asset.symbol,
    trustline: asset.type === "native" || Boolean(balance),
  };
}
