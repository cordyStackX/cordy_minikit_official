"use client";

import { useCallback, useEffect, useState } from "react";
import { getConsUrl } from "./consRuntime";
import { setActiveConsWallet } from "./runtimeConfig";
import { parseConsNetwork, readConsNetworkPreference, writeConsNetworkPreference } from "./consNetwork";
import type { ConsSessionResult } from "./cons";

type SessionPayload = { success?: boolean; address?: string; chain?: "evm" | "stellar" | "solana"; chainId?: number | string; provider?: "google"; network?: string; subject?: string; email?: string; name?: string };

export function useConsSession(): ConsSessionResult {
  const [session, setSession] = useState<ConsSessionResult>({ loading: true, authenticated: false });

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(getConsUrl("session"), { credentials: "same-origin", cache: "no-store" });
      const body: SessionPayload = await response.json();
      const authenticated = response.ok && body.success === true;
      const googleSession = authenticated && body.provider === "google";
      const networkSelection = googleSession ? readConsNetworkPreference() ?? parseConsNetwork(body.network) : undefined;
      if (googleSession && networkSelection && !readConsNetworkPreference()) writeConsNetworkPreference(networkSelection);
      setSession({
        loading: false,
        authenticated,
        ...(typeof body.address === "string" ? { address: body.address } : {}),
        ...(networkSelection ? { chain: networkSelection.chain, chainId: networkSelection.chainId, network: networkSelection.network } : body.chain === "evm" || body.chain === "stellar" || body.chain === "solana" ? { chain: body.chain } : {}),
        ...(body.provider === "google" ? { provider: body.provider } : {}),
        ...(typeof body.subject === "string" ? { subject: body.subject } : {}),
        ...(typeof body.email === "string" ? { email: body.email } : {}),
        ...(typeof body.name === "string" ? { name: body.name } : {}),
      });
      setActiveConsWallet(authenticated && typeof body.address === "string" && (body.chain === "evm" || body.chain === "stellar" || body.chain === "solana")
        ? { address: body.address, chain: body.chain }
        : null);
      if (authenticated && typeof window !== "undefined") window.dispatchEvent(new Event("cordy:cons-session-active"));
    } catch {
      setSession({ loading: false, authenticated: false });
      setActiveConsWallet(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const handleAuthenticated = () => { void refresh(); };
    const handleNetworkChanged = () => { void refresh(); };
    const handleCleared = () => {
      setSession({ loading: false, authenticated: false });
      setActiveConsWallet(null);
    };
    window.addEventListener("cordy:cons-session-authenticated", handleAuthenticated);
    window.addEventListener("cordy:cons-network-changed", handleNetworkChanged);
    window.addEventListener("cordy:cons-session-cleared", handleCleared);
    return () => {
      window.removeEventListener("cordy:cons-session-authenticated", handleAuthenticated);
      window.removeEventListener("cordy:cons-network-changed", handleNetworkChanged);
      window.removeEventListener("cordy:cons-session-cleared", handleCleared);
    };
  }, [refresh]);

  return session;
}
