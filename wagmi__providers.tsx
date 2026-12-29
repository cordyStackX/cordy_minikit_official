"use client";
import { createContext, useCallback, useContext, useEffect, useState, ReactNode, Dispatch, SetStateAction } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAccount, WagmiProvider, type Config } from "wagmi";
import { config } from "./config/walletConfig";
import { UI_Comp } from "./components";
import type { ConsSignedResult } from "./client/authTypes";
import { getConsUrl } from "./client/consRuntime";
import { WatchWalletChanges } from "@stellar/varial-sdk";
import { useSolanaWalletController, type SolanaWalletControllerValue } from "./controllers/useSolanaWalletController";
import { startBridgeVaultAttestationMonitor } from "./client/bridgeVaultMonitor";
import type { CordyBridgeRouteConfig } from "./client/runtimeConfig";

type WalletContextType = {
  openModal: (options?: { consSession?: boolean; navigate?: string }) => void;
  closeModal: () => void;
  consSession: boolean;
  consSessionEnabled: boolean;
  consPath: string;
  navigate?: string;
  signedResult?: ConsSignedResult;
  setSignedResult: Dispatch<SetStateAction<ConsSignedResult | undefined>>;
  authError?: string;
  setAuthError: Dispatch<SetStateAction<string | undefined>>;
};

type StellarWalletState = {
  address: string | null;
  network?: string;
  balance?: string;
  manuallyDisconnected?: boolean;
};

const WalletContext = createContext<WalletContextType | null>(null);
const StellarWalletContext = createContext<{
  stellarWallet: StellarWalletState;
  setStellarWallet: Dispatch<SetStateAction<StellarWalletState>>;
  clearStellarWallet: () => void;
} | null>(null);
const SolanaWalletContext = createContext<SolanaWalletControllerValue | null>(null);

const queryClient = new QueryClient();
const STELLAR_WALLET_STORAGE_KEY = "cordy_minikit_stellar_wallet";
const ACTIVE_WALLET_SESSION_KEY = "cordy_minikit_active_wallet_session";
const DEFAULT_CONS_PATH = "/services/cons";

function readStellarWallet(): StellarWalletState {
  if (typeof window === "undefined") {
    return { address: null };
  }

  try {
    const raw = window.localStorage.getItem(STELLAR_WALLET_STORAGE_KEY);
    if (!raw) return { address: null };

    const parsed = JSON.parse(raw) as StellarWalletState;
    return {
      address: parsed.address ?? null,
      network: parsed.network,
      balance: parsed.balance,
      manuallyDisconnected: parsed.manuallyDisconnected,
    };
  } catch {
    return { address: null };
  }
}

export default function WalletProviders({ children, config: walletConfig = config, consPath = DEFAULT_CONS_PATH, solanaChain = "solana:mainnet", bridgeRoutes = [] }: { children: ReactNode; config?: Config; consPath?: string; solanaChain?: `solana:${"mainnet" | "devnet" | "testnet"}`; bridgeRoutes?: CordyBridgeRouteConfig[] }) {
  const [open, setOpen] = useState(false);
  const [consSession, setConsSession] = useState(false);
  const [consSessionEnabled, setConsSessionEnabled] = useState(false);
  const [navigate, setNavigate] = useState<string | undefined>();
  const [signedResult, setSignedResult] = useState<ConsSignedResult | undefined>();
  const [authError, setAuthError] = useState<string | undefined>();
  const [stellarWallet, setStellarWallet] = useState<StellarWalletState>(() => readStellarWallet());
  const solanaContext = useSolanaWalletController(solanaChain);
  const clearStellarWallet = useCallback(() => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(STELLAR_WALLET_STORAGE_KEY);
      window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
    }
    setStellarWallet({ address: null, manuallyDisconnected: true });
  }, []);

  useEffect(() => {
    // Wagmi defers EIP-6963 connector hydration for React SSR safety. Request
    // announcements once its MIPD subscription is mounted so existing browser
    // wallets are discovered as well as the explicitly configured connectors.
    window.dispatchEvent(new Event("eip6963:requestProvider"));
  }, [walletConfig]);

  const openWalletModal = useCallback((options?: { consSession?: boolean; navigate?: string }) => {
    setConsSession(options?.consSession ?? false);
    if (options?.consSession) setConsSessionEnabled(true);
    setNavigate(options?.navigate);
    setAuthError(undefined);
    setSignedResult(undefined);
    setOpen(true);
  }, []);
  const closeWalletModal = useCallback(() => {
    setOpen(false);
    setConsSession(false);
    setNavigate(undefined);
  }, []);
  useEffect(() => {
    const handleStellarDisconnect = () => {
      window.localStorage.removeItem(STELLAR_WALLET_STORAGE_KEY);
      window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
      setStellarWallet({ address: null, manuallyDisconnected: true });
    };

    window.addEventListener("cordy:disconnect-stellar-wallet", handleStellarDisconnect);
    return () => window.removeEventListener("cordy:disconnect-stellar-wallet", handleStellarDisconnect);
  }, []);

  useEffect(() => {
    const handleSessionAuthenticated = () => setConsSessionEnabled(true);
    const handleSessionCleared = () => {
      setConsSessionEnabled(false);
      // Wallet selection clears the old session before starting a fresh sign-in.
      // Keep that active sign-in modal mounted so it can continue to the signature step.
      if (!consSession) {
        setConsSession(false);
        setNavigate(undefined);
        setOpen(false);
      }
    };
    window.addEventListener("cordy:cons-session-authenticated", handleSessionAuthenticated);
    window.addEventListener("cordy:cons-session-active", handleSessionAuthenticated);
    window.addEventListener("cordy:cons-session-cleared", handleSessionCleared);
    return () => {
      window.removeEventListener("cordy:cons-session-authenticated", handleSessionAuthenticated);
      window.removeEventListener("cordy:cons-session-active", handleSessionAuthenticated);
      window.removeEventListener("cordy:cons-session-cleared", handleSessionCleared);
    };
  }, [consSession]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!stellarWallet.address) {
      window.localStorage.removeItem(STELLAR_WALLET_STORAGE_KEY);
      return;
    }

    window.localStorage.setItem(STELLAR_WALLET_STORAGE_KEY, JSON.stringify(stellarWallet));
  }, [stellarWallet]);

  return (
    <SolanaWalletContext.Provider value={solanaContext}>
      <WagmiProvider config={walletConfig} reconnectOnMount={false}>
       <QueryClientProvider client={queryClient}>
        <WalletContext.Provider
          value={{
            openModal: openWalletModal,
            closeModal: closeWalletModal,
            consSession,
            consSessionEnabled,
            consPath,
            navigate,
            signedResult,
            setSignedResult,
            authError,
            setAuthError,
          }}
        >
          <StellarWalletContext.Provider
            value={{
              stellarWallet,
              setStellarWallet,
              clearStellarWallet,
            }}
          >
            {children}
            {open && <UI_Comp />} {/* show modal only when open */}
            <WalletSessionDisconnectWatcher consPath={consPath} enabled={consSessionEnabled} />
            <BridgeVaultAttestationWatcher bridgeRoutes={bridgeRoutes} />
          </StellarWalletContext.Provider>
        </WalletContext.Provider>
       </QueryClientProvider>
      </WagmiProvider>
    </SolanaWalletContext.Provider>
  );
}

function BridgeVaultAttestationWatcher({ bridgeRoutes }: { bridgeRoutes: CordyBridgeRouteConfig[] }) {
  const { isConnected, address: evmAddress } = useAccount();
  const { stellarWallet } = useStellarWallet();
  const solana = useSolanaWallet();
  const cctpRoutes = bridgeRoutes.filter((route) => route.protocol === "cctp");
  const cctpRouteSignature = JSON.stringify(cctpRoutes);
  const walletIdentity = [
    isConnected ? `evm:${evmAddress ?? ""}` : "",
    stellarWallet.address ? `stellar:${stellarWallet.address}` : "",
    solana.connected && solana.address ? `solana:${solana.address}` : "",
  ].filter(Boolean).join("|");

  useEffect(() => {
    if (!walletIdentity || cctpRoutes.length === 0) return;
    return startBridgeVaultAttestationMonitor();
  }, [cctpRouteSignature, cctpRoutes.length, walletIdentity]);

  return null;
}

function WalletSessionDisconnectWatcher({ consPath, enabled }: { consPath: string; enabled: boolean }) {
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  if (!hydrated) return null;
  return <MountedWalletSessionDisconnectWatcher consPath={consPath} enabled={enabled} />;
}

function MountedWalletSessionDisconnectWatcher({ consPath, enabled }: { consPath: string; enabled: boolean }) {
  const { stellarWallet, setStellarWallet, clearStellarWallet } = useStellarWallet();
  const solana = useSolanaWallet();
  const { isConnected, address: evmAddress } = useAccount();
  const { setAuthError, openModal } = useWalletModal();
  const [sessionIdentity, setSessionIdentity] = useState<{ address: string; chain: "evm" | "stellar" | "solana" } | null>(null);

  useEffect(() => {
    if (!enabled) {
      setSessionIdentity(null);
      return;
    }
    let active = true;
    const loadSession = () => {
      void fetch(getConsUrl("session", consPath), { credentials: "same-origin", cache: "no-store" })
        .then((response) => response.json())
        .then((body) => {
          if (!active) return;
          if (body?.success === true && typeof body?.address === "string" && (body?.chain === "evm" || body?.chain === "stellar" || body?.chain === "solana")) {
            setSessionIdentity({ address: body.address, chain: body.chain });
          } else {
            setSessionIdentity(null);
          }
        })
        .catch(() => { if (active) setSessionIdentity(null); });
    };
    loadSession();
    const markCleared = () => setSessionIdentity(null);
    window.addEventListener("cordy:cons-session-authenticated", loadSession);
    window.addEventListener("cordy:cons-session-cleared", markCleared);
    return () => {
      active = false;
      window.removeEventListener("cordy:cons-session-authenticated", loadSession);
      window.removeEventListener("cordy:cons-session-cleared", markCleared);
    };
  }, [consPath, enabled]);

  useEffect(() => {
    if (!sessionIdentity) return;
    const mismatchMessage = "Connected wallet address does not match the current login session. Please log out and sign in again.";
    const activeAddress = sessionIdentity.chain === "evm"
      ? (isConnected ? evmAddress : undefined)
      : sessionIdentity.chain === "stellar"
        ? stellarWallet.address
        : (solana.connected ? solana.address : undefined);
    if (!activeAddress) return;
    const matches = sessionIdentity.chain === "evm"
      ? activeAddress.toLowerCase() === sessionIdentity.address.toLowerCase()
      : activeAddress === sessionIdentity.address;
    if (!matches) {
      openModal({ consSession: false });
      setAuthError(mismatchMessage);
    } else {
      setAuthError((current) => (current === mismatchMessage ? undefined : current));
    }
  }, [evmAddress, isConnected, openModal, sessionIdentity, setAuthError, solana.address, solana.connected, stellarWallet.address]);

  useEffect(() => {
    if (!stellarWallet.address) return;
    const watcher = new WatchWalletChanges();
    watcher.watch(({ address, network, error }) => {
      if (error || !stellarWallet.address) return;
      if (!address) {
        clearStellarWallet();
        return;
      }
      if (address !== stellarWallet.address) {
        if (typeof window !== "undefined") {
          window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "stellar");
        }
        setStellarWallet((current) => ({
          ...current,
          address,
          ...(network ? { network } : {}),
          balance: undefined,
        }));
      }
    });
    return () => watcher.stop();
  }, [clearStellarWallet, setStellarWallet, stellarWallet.address]);

  return null;
}

export function useWalletModal() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("Wrap in <WalletProviders>");
  return ctx;
}

export function useStellarWallet() {
  const ctx = useContext(StellarWalletContext);
  if (!ctx) throw new Error("Wrap in <WalletProviders>");
  return ctx;
}

export function useSolanaWallet() {
  const ctx = useContext(SolanaWalletContext);
  if (!ctx) throw new Error("Wrap in <WalletProviders>");
  return ctx;
}
