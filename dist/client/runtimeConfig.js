export const DEFAULT_CORDY_WALLETS = {
    evm: true,
    solana: true,
    stellar: true,
};
function unwrapBridgeConfig(input) {
    if (!input)
        return undefined;
    if ("bridge" in input && input.bridge && typeof input.bridge === "object") {
        return input.bridge;
    }
    return input;
}
/** Merge separated config files (`config`, `evm`, `nonEvm`, `bridge`) or a unified `assets` object. */
export function mergeCordyConfig(input) {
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
export function isCordyWalletEnabled(family) {
    return getCordyRuntimeConfig()?.wallets?.[family] ?? DEFAULT_CORDY_WALLETS[family];
}
let activeConfig;
let activeSolanaAddress = null;
let activeConsWallet = null;
export function setActiveConsWallet(wallet) {
    activeConsWallet = wallet;
}
export function getActiveConsWallet() {
    return activeConsWallet;
}
export function setActiveSolanaAddress(address) {
    activeSolanaAddress = address;
}
export function getActiveSolanaAddress() {
    return activeSolanaAddress;
}
export function setCordyRuntimeConfig(config) {
    activeConfig = config;
}
export function getCordyRuntimeConfig() {
    return activeConfig;
}
export function isEvmConfigReady() {
    return Boolean(activeConfig?.networks?.length &&
        activeConfig.evm &&
        Object.keys(activeConfig.evm).length > 0);
}
export function getConfiguredEvmAssets(assets) {
    return Object.entries(assets?.evm ?? {}).flatMap(([chainId, entries]) => entries.map((asset) => ({ ...asset, chainId: Number(chainId) })));
}
export function requireConfiguredEvmNetwork(assets, chainId, networkName) {
    const network = assets?.networks?.find((candidate) => candidate.chainId === chainId);
    if (!network) {
        const configured = (assets?.networks ?? []).map((candidate) => `${candidate.name} (${candidate.chainId})`).join(", ");
        throw new Error(`${networkName} (chain ID ${chainId}) is not configured in Cordy Minikit. ` +
            `Add it to assets.networks before using EVM assets. Configured networks: ${configured || "none"}.`);
    }
    return network;
}
export function isStellarConfigReady() {
    return Boolean(activeConfig?.stellarNetwork?.horizonUrl &&
        activeConfig.stellarNetwork.networkPassphrase &&
        activeConfig.stellar?.length);
}
