import type { CordyBridgeVaultRecord } from "./bridgeVaultTypes";
/**
 * Inspect pending Bridge Vault records via `cordy_fetch_bridge_vault()`, check
 * Circle Iris attestation readiness using existing route-specific CCTP helpers,
 * and persist `status: "ready_to_mint"` through the existing Vault storage
 * implementation when ready.
 */
export declare function checkBridgeVaultAttestations(): Promise<CordyBridgeVaultRecord[]>;
/**
 * Start periodic attestation monitoring separate from `cordy.fetch_bridge_vault()`.
 * Returns a stop function to cancel polling.
 */
export declare function startBridgeVaultAttestationMonitor(options?: {
    intervalMs?: number;
    onUpdated?: (records: CordyBridgeVaultRecord[]) => void;
}): () => void;
//# sourceMappingURL=bridgeVaultMonitor.d.ts.map