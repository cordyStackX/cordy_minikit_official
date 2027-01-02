export const CORDY_CONS_NETWORK_STORAGE_KEY = "cordy_minikit_google_network";
export function parseConsNetwork(value) {
    if (typeof value !== "string")
        return undefined;
    const evm = /^(?:evm:)?(\d{1,10})$/.exec(value);
    if (evm) {
        const chainId = Number(evm[1]);
        if (Number.isSafeInteger(chainId) && chainId > 0)
            return { network: `evm:${chainId}`, chain: "evm", chainId };
    }
    const stellar = /^stellar:(testnet|public)$/.exec(value);
    if (stellar)
        return { network: value, chain: "stellar", chainId: stellar[1] };
    const solana = /^solana:(mainnet|devnet|testnet)$/.exec(value);
    if (solana)
        return { network: value, chain: "solana", chainId: solana[1] };
    return undefined;
}
export function readConsNetworkPreference() {
    try {
        const value = window.localStorage.getItem(CORDY_CONS_NETWORK_STORAGE_KEY);
        return parseConsNetwork(value);
    }
    catch {
        return undefined;
    }
}
export function writeConsNetworkPreference(selection) {
    try {
        window.localStorage.setItem(CORDY_CONS_NETWORK_STORAGE_KEY, selection.network);
    }
    catch {
        // Session verification still works when browser storage is unavailable.
    }
}
