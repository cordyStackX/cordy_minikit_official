import type { SolanaSignInInput } from "@solana/wallet-standard-features";
import type { CordyBridgeVaultStore } from "../client/bridgeVaultTypes";
export type CreateCordyServerOptions = {
    signingSecret?: string;
    jwtKey?: string | Uint8Array;
    allowedDomains?: string[];
    /** Server-side RPC endpoints keyed by EVM chain ID, used to verify EIP-1271 contract-wallet signatures. */
    evmRpcUrls?: Record<number, string>;
    /** Public Google OAuth web client ID accepted as the audience of Google ID tokens. */
    googleClientId?: string;
    /** Set true only when a trusted ingress overwrites x-forwarded-host/proto. */
    trustedProxyHeaders?: boolean;
    /** Atomic, shared one-time challenge store for serverless or multi-instance deployments. */
    challengeNonceStore?: CordyChallengeNonceStore;
    /** Durable storage for signed-in users' pending Stellar/Solana CCTP transfers. */
    bridgeVaultStore?: CordyBridgeVaultStore;
};
export type CordyChallengeNonceStore = {
    /** Atomically reserve a challenge ID until expiresAt (Unix milliseconds); false means it was already used. */
    consume(challengeId: string, expiresAt: number): Promise<boolean>;
};
export type ConsResult = {
    success: true;
    address?: string;
    chain?: "evm" | "stellar" | "solana";
    provider?: "google";
    subject?: string;
    email?: string;
    name?: string;
    network?: string;
    nonce?: string;
    transaction?: string;
    network_passphrase?: string;
    server_account?: string;
    home_domain?: string;
    web_auth_domain?: string;
    signInInput?: SolanaSignInInput;
    _setCookies?: string[];
} | {
    success: false;
    message?: string;
    address?: undefined;
    chain?: undefined;
    _setCookies?: string[];
};
export declare function createCordyServer(options: CreateCordyServerOptions): {
    handler: () => {
        GET: (request: Request, context: {
            params: Promise<{
                action: string;
            }>;
        }) => Promise<Response>;
        POST: (request: Request, context: {
            params: Promise<{
                action: string;
            }>;
        }) => Promise<Response>;
        PUT: (request: Request, context: {
            params: Promise<{
                action: string;
            }>;
        }) => Promise<Response>;
        PATCH: (request: Request, context: {
            params: Promise<{
                action: string;
            }>;
        }) => Promise<Response>;
        DELETE: (request: Request, context: {
            params: Promise<{
                action: string;
            }>;
        }) => Promise<Response>;
        OPTIONS: (request: Request, context: {
            params: Promise<{
                action: string;
            }>;
        }) => Promise<Response>;
        HEAD: (request: Request, context: {
            params: Promise<{
                action: string;
            }>;
        }) => Promise<Response>;
    };
    session: (request: Request) => Promise<ConsResult>;
    challenge: (request: Request) => Promise<ConsResult>;
    verify: (request: Request) => Promise<ConsResult>;
    disconnect: (request: Request) => Promise<ConsResult>;
};
//# sourceMappingURL=cons.d.ts.map