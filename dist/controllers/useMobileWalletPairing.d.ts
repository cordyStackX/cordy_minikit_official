export declare const MOBILE_STELLAR_SOURCE_KEY = "cordy_minikit_stellar_wallet_source";
export declare const MOBILE_STELLAR_PAIRING_EVENT = "cordy:mobile-stellar-pairing-changed";
export declare function getPairedStellarMobileAddress(): string | null;
export declare function signWithPairedStellarMobileWallet(xdr: string, networkPassphrase: string, address: string, requestLabel?: "sep10" | "stellar"): Promise<string | null>;
export declare function signMessageWithPairedStellarMobileWallet(message: string, address: string): Promise<string | null>;
export declare function disconnectPairedStellarMobileWallet(): Promise<void>;
export type MobilePairingState = "idle" | "starting" | "waiting" | "paired" | "error";
/** Rehydrate the WalletConnect session from its persisted SignClient storage after a page reload. */
export declare function restorePairedStellarMobileSession(): Promise<string | null>;
export declare function useMobileWalletPairing(enabled: boolean, autoStart?: boolean): {
    state: MobilePairingState;
    qrImage: string | undefined;
    pairingUri: string | undefined;
    address: string | undefined;
    error: string | undefined;
    signStellarChallenge: (xdr: string, networkPassphrase: string) => Promise<string>;
    connect: () => void;
};
//# sourceMappingURL=useMobileWalletPairing.d.ts.map