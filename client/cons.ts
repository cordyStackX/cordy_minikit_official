"use client";

import { configureCordyAssets, cordy_balance, cordy_bridge, cordy_burn_recovery, cordy_contracts, cordy_swap, cordy_transfer } from "./transfer";
import { getConsUrl } from "./consRuntime";
import { cordy_fetch_bridge_vault } from "./bridgeVaultApi";
import { clearCordyTxHistory, getCordyTxHistory } from "../controllers/pulsarTxHistory";
import { disconnectAllWallets, reloadBrowserAfterDisconnect } from "../controllers/DisConnect";

export type ConsVerifyResult = {
  success: boolean;
  authenticated: boolean;
  address?: string;
  chain?: "evm" | "stellar" | "solana";
  message?: string;
};

export type ConsSessionResult = {
  loading: boolean;
  authenticated: boolean;
  address?: string;
  chain?: "evm" | "stellar" | "solana";
};

export type ConsDisconnectResult = {
  success: boolean;
  walletDisconnected: boolean;
  error?: string;
};

export async function cons_verify(): Promise<ConsVerifyResult> {
  try {
    const response = await fetch(getConsUrl("session"), { credentials: "same-origin", cache: "no-store" });
    const body = await response.json();
    return {
      success: response.ok && body?.success === true,
      authenticated: response.ok && body?.success === true,
      ...(typeof body?.address === "string" ? { address: body.address } : {}),
      ...(body?.chain === "evm" || body?.chain === "stellar" || body?.chain === "solana" ? { chain: body.chain } : {}),
      ...(typeof body?.message === "string" ? { message: body.message } : {}),
    };
  } catch {
    return { success: false, authenticated: false, message: "Could not check the authentication session." };
  }
}

export async function cons_disconnect(): Promise<ConsDisconnectResult> {
  let serverCleared = false;
  let walletDisconnected = false;
  let message: string | undefined;

  const serverCleanup = (async () => {
    try {
      const response = await fetch(getConsUrl("disconnect"), { method: "POST", credentials: "same-origin" });
      const body = await response.json().catch(() => null);
      serverCleared = response.ok && body?.success === true;
      if (!serverCleared) message = typeof body?.message === "string" ? body.message : "Could not clear the server session.";
      else if (typeof window !== "undefined") window.dispatchEvent(new Event("cordy:cons-session-cleared"));
    } catch {
      message = "Could not reach the server to clear the session.";
    }
  })();
  const walletCleanup = disconnectAllWallets()
    .then((result) => { walletDisconnected = result; })
    .catch(() => { walletDisconnected = false; });
  await Promise.all([serverCleanup, walletCleanup]);
  if (!walletDisconnected) message = message ?? "Wallet disconnect failed.";
  reloadBrowserAfterDisconnect();

  return { success: serverCleared && walletDisconnected, walletDisconnected, ...(message ? { error: message } : {}) };
}

export const cordy = {
  configure: configureCordyAssets,
  cons_verify,
  cons_disconnect,
  balance: cordy_balance,
  transfer: cordy_transfer,
  contracts: cordy_contracts,
  swap: cordy_swap,
  bridge: cordy_bridge,
  burn_recovery: cordy_burn_recovery,
  fetch_bridge_vault: cordy_fetch_bridge_vault,
  tx_history: getCordyTxHistory,
  tx_clearHistory: clearCordyTxHistory,
};
