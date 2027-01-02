export type CordyConsChain = "evm" | "stellar" | "solana";
export type CordyConsNetworkSelection = {
    network: string;
    chain: CordyConsChain;
    chainId: number | string;
};
export declare const CORDY_CONS_NETWORK_STORAGE_KEY = "cordy_minikit_google_network";
export declare function parseConsNetwork(value: unknown): CordyConsNetworkSelection | undefined;
export declare function readConsNetworkPreference(): CordyConsNetworkSelection | undefined;
export declare function writeConsNetworkPreference(selection: CordyConsNetworkSelection): void;
//# sourceMappingURL=consNetwork.d.ts.map