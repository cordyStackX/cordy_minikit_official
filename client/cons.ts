"use client";

import { configureCordyAssets, cordy_balance, cordy_bridge, cordy_burn_recovery, cordy_contracts, cordy_swap, cordy_transfer } from "./transfer";
import { getConsUrl } from "./consRuntime";
import { cordy_fetch_bridge_vault } from "./bridgeVaultApi";
import { clearCordyTxHistory, getCordyTxHistory } from "../controllers/pulsarTxHistory";
import { disconnectAllWallets, reloadBrowserAfterDisconnect } from "../controllers/DisConnect";
import { parseConsNetwork, readConsNetworkPreference, writeConsNetworkPreference } from "./consNetwork";

export type ConsVerifyResult = {
  success: boolean;
  authenticated: boolean;
  address?: string;
  chain?: "evm" | "stellar" | "solana";
  chainId?: number | string;
  provider?: "google";
  network?: string;
  subject?: string;
  email?: string;
  name?: string;
  message?: string;
};

export type ConsSessionResult = {
  loading: boolean;
  authenticated: boolean;
  address?: string;
  chain?: "evm" | "stellar" | "solana";
  chainId?: number | string;
  provider?: "google";
  network?: string;
  subject?: string;
  email?: string;
  name?: string;
};

export type ConsDisconnectResult = {
  success: boolean;
  walletDisconnected: boolean;
  error?: string;
};

export async function cons_verify(chainId?: number | string): Promise<ConsVerifyResult> {
  try {
    const response = await fetch(getConsUrl("session"), { credentials: "same-origin", cache: "no-store" });
    const body = await response.json();
    const authenticated = response.ok && body?.success === true;
    const googleSession = authenticated && body?.provider === "google";
    let selection = googleSession ? readConsNetworkPreference() ?? parseConsNetwork(body?.network) : undefined;
    if (googleSession && chainId !== undefined) {
      const requested = parseConsNetwork(typeof chainId === "number" ? `evm:${chainId}` : chainId);
      if (requested) {
        selection = requested;
        writeConsNetworkPreference(requested);
        if (typeof window !== "undefined") window.dispatchEvent(new Event("cordy:cons-network-changed"));
      }
    } else if (googleSession && selection && !readConsNetworkPreference()) {
      writeConsNetworkPreference(selection);
    }
    return {
      success: authenticated,
      authenticated,
      ...(typeof body?.address === "string" ? { address: body.address } : {}),
      ...(selection ? { chain: selection.chain, chainId: selection.chainId, network: selection.network } : body?.chain === "evm" || body?.chain === "stellar" || body?.chain === "solana" ? { chain: body.chain } : {}),
      ...(body?.provider === "google" ? { provider: body.provider } : {}),
      ...(typeof body?.subject === "string" ? { subject: body.subject } : {}),
      ...(typeof body?.email === "string" ? { email: body.email } : {}),
      ...(typeof body?.name === "string" ? { name: body.name } : {}),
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

  // Google sessions do not own a wallet connection. Avoid waiting on stale
  // mobile/browser wallet providers during Google logout; the hard reload
  // below clears their in-memory SDK state as well.
  let isGoogleSession = false;
  try {
    const sessionResponse = await fetch(getConsUrl("session"), { credentials: "same-origin", cache: "no-store" });
    const sessionBody = await sessionResponse.json().catch(() => null);
    isGoogleSession = sessionResponse.ok && sessionBody?.success === true && sessionBody?.provider === "google";
  } catch {
    // Still attempt server logout if the optional provider check fails.
  }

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
  if (isGoogleSession) {
    await serverCleanup;
    // No wallet was used for Google authentication, so there is no wallet
    // disconnect result to wait for or report.
    walletDisconnected = true;
  } else {
    const walletCleanup = disconnectAllWallets()
      .then((result) => { walletDisconnected = result; })
      .catch(() => { walletDisconnected = false; });
    await Promise.all([serverCleanup, walletCleanup]);
  }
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
