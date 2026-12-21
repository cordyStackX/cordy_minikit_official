"use client";

import { configureCordyAssets, cordy_balance, cordy_bridge, cordy_burn_recovery, cordy_swap, cordy_transfer } from "./transfer";
import { getConsUrl } from "./consRuntime";
import { setActiveSolanaAddress } from "./runtimeConfig";
import { disconnect as disconnectVarial } from "@stellar/varial-sdk";
import { cordy_fetch_bridge_vault } from "./bridgeVaultApi";
import { clearCordyTxHistory, getCordyTxHistory } from "../controllers/pulsarTxHistory";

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

const STELLAR_WALLET_STORAGE_KEY = "cordy_minikit_stellar_wallet";
const STELLAR_WALLET_SOURCE_KEY = "cordy_minikit_stellar_wallet_source";
const SOLANA_WALLET_STORAGE_KEY = "cordy_minikit_solana_wallet";
const ACTIVE_WALLET_SESSION_KEY = "cordy_minikit_active_wallet_session";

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
  try {
    const response = await fetch(getConsUrl("disconnect"), { method: "POST", credentials: "same-origin" });
    const body = await response.json().catch(() => null);
    serverCleared = response.ok && body?.success === true;
    if (!serverCleared) message = typeof body?.message === "string" ? body.message : "Could not clear the server session.";
    else if (typeof window !== "undefined") window.dispatchEvent(new Event("cordy:cons-session-cleared"));
  } catch {
    message = "Could not reach the server to clear the session.";
  }

  try {
    const extensionWalletSelected = window.localStorage.getItem(STELLAR_WALLET_SOURCE_KEY) === "extension";
    if (extensionWalletSelected) {
      try {
        const result = await disconnectVarial();
        if (result.error) message = `Cordy signed out, but Varial access could not be revoked: ${result.error.message}`;
      } catch (error) {
        const detail = error instanceof Error ? error.message : "Varial did not confirm the disconnect.";
        message = `Cordy signed out, but Varial access could not be revoked: ${detail}`;
      }
    }
    const { disconnect } = await import("wagmi/actions");
    const { getActiveWagmiConfig } = await import("../config/walletConfig");
    const { disconnectPairedStellarMobileWallet } = await import("../controllers/useMobileWalletPairing");
    const { disconnectActiveSolanaWallet } = await import("../controllers/useSolanaWalletController");
    await disconnectPairedStellarMobileWallet();
    try {
      await disconnectActiveSolanaWallet();
    } catch (error) {
      const detail = error instanceof Error ? error.message : "The Solana wallet did not confirm disconnect.";
      message = `Cordy signed out, but the Solana wallet could not be disconnected: ${detail}`;
    }
    const config = getActiveWagmiConfig();
    const connections = Array.from(config.state.connections.values());
    for (const connection of connections) await disconnect(config, { connector: connection.connector });
    window.localStorage.removeItem(STELLAR_WALLET_STORAGE_KEY);
    window.localStorage.removeItem(SOLANA_WALLET_STORAGE_KEY);
    window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
    setActiveSolanaAddress(null);
    window.dispatchEvent(new Event("cordy:disconnect-stellar-wallet"));
    window.dispatchEvent(new Event("cordy:disconnect-solana-wallet"));
    walletDisconnected = true;
  } catch {
    message = message ?? "Wallet disconnect failed.";
  }

  return { success: serverCleared && walletDisconnected, walletDisconnected, ...(message ? { error: message } : {}) };
}

export const cordy = {
  configure: configureCordyAssets,
  cons_verify,
  cons_disconnect,
  balance: cordy_balance,
  transfer: cordy_transfer,
  swap: cordy_swap,
  bridge: cordy_bridge,
  burn_recovery: cordy_burn_recovery,
  fetch_bridge_vault: cordy_fetch_bridge_vault,
  tx_history: getCordyTxHistory,
  tx_clearHistory: clearCordyTxHistory,
};
