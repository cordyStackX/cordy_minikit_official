import type { CordyBridgeRouteConfig } from "../client/runtimeConfig";
import type { CordyBridgeResult } from "../client/transfer";
import type { CordyBridgeVaultRecord } from "../client/bridgeVaultTypes";
type CordyBridgeSide = "internal" | "external";
export declare function disconnectCctpEvmWallets(): Promise<void>;
export type StellarCctpRecoveryRecord = {
    ownerAddress?: string;
    burnTransactionHash: string;
    from: CordyBridgeSide;
    to: CordyBridgeSide;
    routeId: string;
    routeName?: string;
    amount?: string;
    recipient?: string;
    asset?: string;
    fromNetwork?: string;
    toNetwork?: string;
    mintTransactionHash?: string;
};
export declare function getStellarCctpRecoveryRecords(): StellarCctpRecoveryRecord[];
export declare function removeStellarCctpRecoveryRecord(burnHash: string): void;
export declare function cctpIsStellarBurnFailed(transactionHash: string): Promise<boolean>;
export declare function cctpIsEvmBurnFailed(transactionHash: string, route: CordyBridgeRouteConfig, from: CordyBridgeSide): Promise<boolean>;
export declare function cctpIsSolanaBurnFailed(transactionHash: string, route: CordyBridgeRouteConfig, from: CordyBridgeSide): Promise<boolean>;
/** Rebuild local recovery metadata from a Circle message after browser data was cleared. */
export declare function cctpRecoverBurn(burnTransactionHash: string, route: CordyBridgeRouteConfig): Promise<CordyBridgeResult>;
export declare function cctpResumeStellarToEvm(burnHash: string, route: CordyBridgeRouteConfig, from: CordyBridgeSide, to: CordyBridgeSide): Promise<{
    transactionHash?: string;
    alreadyReceived?: boolean;
}>;
export declare function cctpIsAttestationReady(burnHash: string, route: CordyBridgeRouteConfig, from: CordyBridgeSide): Promise<boolean>;
export declare function cctpIsEvmToEvmAttestationReady(burnHash: string, route: CordyBridgeRouteConfig, from: CordyBridgeSide, to: CordyBridgeSide): Promise<boolean>;
export declare function cctpResumeEvmToEvm(burnHash: string, route: CordyBridgeRouteConfig, from: CordyBridgeSide, to: CordyBridgeSide): Promise<{
    transactionHash?: string;
    attestationPending?: boolean;
    alreadyReceived?: boolean;
}>;
export declare function cctpIsStellarToEvmAttestationReady(burnHash: string, route: CordyBridgeRouteConfig, from: CordyBridgeSide, to: CordyBridgeSide): Promise<boolean>;
export declare function cctpResumeEvmToSolana(burnHash: string, route: CordyBridgeRouteConfig, from: CordyBridgeSide, to: CordyBridgeSide, recipient: string): Promise<{
    transactionHash?: string;
    alreadyReceived?: boolean;
}>;
export declare function cctpResumeEvmToStellar(burnHash: string, route: CordyBridgeRouteConfig, from: CordyBridgeSide, to: CordyBridgeSide, record: CordyBridgeVaultRecord): Promise<{
    transactionHash?: string;
    attestationPending?: boolean;
    transactionPending?: boolean;
    alreadyReceived?: boolean;
}>;
export declare function cctpBridge(amount: string, from: CordyBridgeSide, to: CordyBridgeSide, recipient: string, route: CordyBridgeRouteConfig): Promise<CordyBridgeResult>;
export {};
//# sourceMappingURL=cctpBridge.d.ts.map