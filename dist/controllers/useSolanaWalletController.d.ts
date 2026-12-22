import type { Wallet, WalletAccount } from "@wallet-standard/base";
import type { SolanaSignInInput, SolanaSignInOutput } from "@solana/wallet-standard-features";
export type SolanaWalletControllerValue = {
    wallets: readonly Wallet[];
    connected: boolean;
    address: string | null;
    account: WalletAccount | null;
    connect: (name: string) => Promise<void>;
    disconnect: () => Promise<void>;
    signIn: (input: SolanaSignInInput) => Promise<SolanaSignInOutput | undefined>;
};
type PhantomSolanaProvider = {
    isPhantom?: boolean;
    isConnected?: boolean;
    disconnect: () => Promise<void> | void;
};
declare global {
    interface Window {
        phantom?: {
            solana?: PhantomSolanaProvider;
        };
        solana?: PhantomSolanaProvider;
    }
}
/** Disconnect the stored Wallet Standard wallet during SDK logout. */
export declare function disconnectActiveSolanaWallet(): Promise<void>;
/** Owns Wallet Standard discovery, connection state, reconnect, events, and signing. */
export declare function useSolanaWalletController(solanaChain: `solana:${"mainnet" | "devnet" | "testnet"}`): SolanaWalletControllerValue;
export {};
//# sourceMappingURL=useSolanaWalletController.d.ts.map