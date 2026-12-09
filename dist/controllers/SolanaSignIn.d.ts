import type { SolanaWalletControllerValue } from "./useSolanaWalletController";
import type { ConsSignedResult } from "../client/authTypes";
type SolanaSignedResult = Extract<ConsSignedResult, {
    chain: "solana";
}>;
/** Runs the Solana challenge and wallet-signing step for Cons sign-in. */
export declare function signInWithSolana({ account, network, consPath, signIn }: {
    account: string;
    network: "mainnet" | "devnet" | "testnet";
    consPath: string;
    signIn: SolanaWalletControllerValue["signIn"];
}): Promise<SolanaSignedResult>;
export {};
//# sourceMappingURL=SolanaSignIn.d.ts.map