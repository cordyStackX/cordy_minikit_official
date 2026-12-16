"use client";

import { useCallback, useEffect, useState } from "react";
import { getConsUrl } from "./consRuntime";
import { setActiveConsWallet } from "./runtimeConfig";
import type { ConsSessionResult } from "./cons";

type SessionPayload = { success?: boolean; address?: string; chain?: "evm" | "stellar" | "solana" };

export function useConsSession(): ConsSessionResult {
  const [session, setSession] = useState<ConsSessionResult>({ loading: true, authenticated: false });

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(getConsUrl("session"), { credentials: "same-origin", cache: "no-store" });
      const body: SessionPayload = await response.json();
      const authenticated = response.ok && body.success === true;
      setSession({
        loading: false,
        authenticated,
        ...(typeof body.address === "string" ? { address: body.address } : {}),
        ...(body.chain === "evm" || body.chain === "stellar" || body.chain === "solana" ? { chain: body.chain } : {}),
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
    const handleCleared = () => {
      setSession({ loading: false, authenticated: false });
      setActiveConsWallet(null);
    };
    window.addEventListener("cordy:cons-session-authenticated", handleAuthenticated);
    window.addEventListener("cordy:cons-session-cleared", handleCleared);
    return () => {
      window.removeEventListener("cordy:cons-session-authenticated", handleAuthenticated);
      window.removeEventListener("cordy:cons-session-cleared", handleCleared);
    };
  }, [refresh]);

  return session;
}
