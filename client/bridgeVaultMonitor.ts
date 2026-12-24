"use client";

import { cordy_fetch_bridge_vault, cordy_storeBridgeVaultRecord } from "./bridgeVaultApi";
import type { CordyBridgeVaultRecord } from "./bridgeVaultTypes";
import { getCordyRuntimeConfig } from "./runtimeConfig";
import {
  cctpIsAttestationReady,
  cctpIsEvmToEvmAttestationReady,
  cctpIsStellarToEvmAttestationReady,
} from "../controllers/cctpBridge";
import type { CordyBridgeRouteConfig } from "./runtimeConfig";

type CordyBridgeSide = "internal" | "external";

const DEFAULT_MONITOR_INTERVAL_MS = 15_000;
const CORDY_BRIDGE_VAULT_UPDATED_EVENT = "cordy:bridge-vault-updated";

let activeCheck: Promise<CordyBridgeVaultRecord[]> | null = null;

function isSupportedCctpDirection(
  route: CordyBridgeRouteConfig,
  from: CordyBridgeSide,
  to: CordyBridgeSide,
): boolean {
  if (from === to) return false;
  const source = route[from];
  const destination = route[to];
  if (!source || !destination || source.domain === undefined || destination.domain === undefined) {
    return false;
  }
  if (source.networkType === "evm") {
    return destination.networkType === "evm"
      || destination.networkType === "solana"
      || destination.networkType === "stellar";
  }
  return (source.networkType === "stellar" || source.networkType === "solana")
    && destination.networkType === "evm";
}

function checkRouteAttestationReady(
  burnHash: string,
  route: CordyBridgeRouteConfig,
  from: CordyBridgeSide,
  to: CordyBridgeSide,
): Promise<boolean> {
  const source = route[from];
  const destination = route[to];
  if (source.networkType === "evm" && destination.networkType === "evm") {
    return cctpIsEvmToEvmAttestationReady(burnHash, route, from, to);
  }
  if ((source.networkType === "stellar" || source.networkType === "solana") && destination.networkType === "evm") {
    return cctpIsStellarToEvmAttestationReady(burnHash, route, from, to);
  }
  return cctpIsAttestationReady(burnHash, route, from);
}

/**
 * Inspect pending Bridge Vault records via `cordy_fetch_bridge_vault()`, check
 * Circle Iris attestation readiness using existing route-specific CCTP helpers,
 * and persist `status: "ready_to_mint"` through the existing Vault storage
 * implementation when ready.
 */
async function checkBridgeVaultAttestations(): Promise<CordyBridgeVaultRecord[]> {
  if (activeCheck) return activeCheck;

  const run = async (): Promise<CordyBridgeVaultRecord[]> => {
    const records = await cordy_fetch_bridge_vault();
    const routes = getCordyRuntimeConfig()?.bridge?.routes ?? [];
    const updated: CordyBridgeVaultRecord[] = [];

    for (const record of records) {
      if (record.status !== "pending" || !record.burnTransactionHash?.trim()) continue;
      const route = routes.find((candidate) => candidate.id === record.routeId);
      if (!route || route.protocol !== "cctp") continue;
      if (!isSupportedCctpDirection(route, record.from, record.to)) continue;

      try {
        const ready = await checkRouteAttestationReady(record.burnTransactionHash, route, record.from, record.to);
        if (!ready) continue;
        const nextRecord: CordyBridgeVaultRecord = { ...record, status: "ready_to_mint" };
        await cordy_storeBridgeVaultRecord(nextRecord);
        updated.push(nextRecord);
      } catch {
        // Keep the record pending if Circle Iris is temporarily unreachable.
      }
    }

    return updated;
  };

  activeCheck = run().finally(() => {
    activeCheck = null;
  });
  return activeCheck;
}

/**
 * Start periodic attestation monitoring separate from `cordy.fetch_bridge_vault()`.
 * Returns a stop function to cancel polling.
 */
export function startBridgeVaultAttestationMonitor(options?: {
  intervalMs?: number;
  onUpdated?: (records: CordyBridgeVaultRecord[]) => void;
}): () => void {
  const intervalMs = options?.intervalMs ?? DEFAULT_MONITOR_INTERVAL_MS;
  let stopped = false;

  const tick = () => {
    if (stopped) return;
    void checkBridgeVaultAttestations()
      .then((updated) => {
        if (!stopped && updated.length > 0) {
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent(CORDY_BRIDGE_VAULT_UPDATED_EVENT, { detail: updated }));
          }
          options?.onUpdated?.(updated);
        }
      })
      .catch(() => {
        // Ignore transient monitor errors (e.g. no active wallet yet).
      });
  };

  tick();
  const timer = setInterval(tick, intervalMs);
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
