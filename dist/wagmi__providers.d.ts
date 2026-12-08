import { ReactNode, Dispatch, SetStateAction } from "react";
import { type Config } from "wagmi";
import type { ConsSignedResult } from "./client/authTypes";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import type { SolanaSignInInput, SolanaSignInOutput } from "@solana/wallet-standard-features";
type WalletContextType = {
    openModal: (options?: {
        consSession?: boolean;
        navigate?: string;
    }) => void;
    closeModal: () => void;
    consSession: boolean;
    consSessionEnabled: boolean;
    consPath: string;
    navigate?: string;
    signedResult?: ConsSignedResult;
    setSignedResult: Dispatch<SetStateAction<ConsSignedResult | undefined>>;
    authError?: string;
    setAuthError: Dispatch<SetStateAction<string | undefined>>;
};
type StellarWalletState = {
    address: string | null;
    network?: string;
    balance?: string;
    manuallyDisconnected?: boolean;
};
type SolanaWalletContextValue = {
    wallets: readonly Wallet[];
    connected: boolean;
    address: string | null;
    account: WalletAccount | null;
    connect: (name: string) => Promise<void>;
    disconnect: () => Promise<void>;
    signIn: (input: SolanaSignInInput) => Promise<SolanaSignInOutput | undefined>;
};
export default function WalletProviders({ children, config: walletConfig, consPath, solanaChain }: {
    children: ReactNode;
    config?: Config;
    consPath?: string;
    solanaChain?: `solana:${"mainnet" | "devnet" | "testnet"}`;
}): import("react").JSX.Element;
export declare function useWalletModal(): WalletContextType;
export declare function useStellarWallet(): {
    stellarWallet: StellarWalletState;
    setStellarWallet: Dispatch<SetStateAction<StellarWalletState>>;
    clearStellarWallet: () => void;
};
export declare function useSolanaWallet(): SolanaWalletContextValue;
export {};
//# sourceMappingURL=wagmi__providers.d.ts.map