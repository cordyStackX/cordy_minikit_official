import type { CordyBridgeVaultRecord } from "./bridgeVaultTypes";
/**
 * Start periodic attestation monitoring separate from `cordy.fetch_bridge_vault()`.
 * Returns a stop function to cancel polling.
 */
export declare function startBridgeVaultAttestationMonitor(options?: {
    intervalMs?: number;
    onUpdated?: (records: CordyBridgeVaultRecord[]) => void;
}): () => void;
//# sourceMappingURL=bridgeVaultMonitor.d.ts.map