export type MobilePairingState = "idle" | "starting" | "waiting" | "paired" | "error";
export declare function useMobileWalletPairing(enabled: boolean): {
    state: MobilePairingState;
    qrImage: string | undefined;
    pairingUri: string | undefined;
    address: string | undefined;
    error: string | undefined;
    retry: () => void;
    signStellarChallenge: (xdr: string, networkPassphrase: string) => Promise<string>;
};
//# sourceMappingURL=useMobileWalletPairing.d.ts.map