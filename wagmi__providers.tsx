"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode, Dispatch, SetStateAction } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider, type Config } from "wagmi";
import { config } from "./config/walletConfig";
import { UI_Comp } from "./components";
import type { ConsSignedResult } from "./client/authTypes";
import { getConsUrl } from "./client/consRuntime";
import { WatchWalletChanges } from "@stellar/freighter-api";
import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import type { SolanaSignInInput, SolanaSignInOutput } from "@solana/wallet-standard-features";
import { createSignInMessageText } from "@solana/wallet-standard-util";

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
type SolanaWalletContextValue = {
  wallets: readonly Wallet[];
  connected: boolean;
  address: string | null;
  account: WalletAccount | null;
  connect: (name: string) => Promise<void>;
  disconnect: () => Promise<void>;
  signIn: (input: SolanaSignInInput) => Promise<SolanaSignInOutput | undefined>;
};
const SolanaWalletContext = createContext<SolanaWalletContextValue | null>(null);

const queryClient = new QueryClient();
const STELLAR_WALLET_STORAGE_KEY = "cordy_minikit_stellar_wallet";
const SOLANA_WALLET_STORAGE_KEY = "cordy_minikit_solana_wallet";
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

export default function WalletProviders({ children, config: walletConfig = config, consPath = DEFAULT_CONS_PATH, solanaChain = "solana:mainnet" }: { children: ReactNode; config?: Config; consPath?: string; solanaChain?: `solana:${"mainnet" | "devnet" | "testnet"}` }) {
  const [open, setOpen] = useState(false);
  const [consSession, setConsSession] = useState(false);
  const [consSessionEnabled, setConsSessionEnabled] = useState(false);
  const [navigate, setNavigate] = useState<string | undefined>();
  const [signedResult, setSignedResult] = useState<ConsSignedResult | undefined>();
  const [authError, setAuthError] = useState<string | undefined>();
  const [stellarWallet, setStellarWallet] = useState<StellarWalletState>(() => readStellarWallet());
  const [solanaWallets, setSolanaWallets] = useState<readonly Wallet[]>([]);
  const [solanaSelection, setSolanaSelection] = useState<{ wallet: Wallet; account: WalletAccount } | null>(null);
  const clearStellarWallet = useCallback(() => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(STELLAR_WALLET_STORAGE_KEY);
      window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
    }
    setStellarWallet({ address: null, manuallyDisconnected: true });
  }, []);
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
    const registry = getWallets();
    const refresh = () => setSolanaWallets(registry.get().filter((wallet) => wallet.chains.includes(solanaChain)));
    refresh();
    const unregisterRegister = registry.on("register", refresh);
    const unregisterUnregister = registry.on("unregister", refresh);
    return () => { unregisterRegister(); unregisterUnregister(); };
  }, [solanaChain]);
  const connectSolana = useCallback(async (name: string) => {
    const wallet = solanaWallets.find((candidate) => candidate.name === name);
    if (!wallet) throw new Error("The selected Solana wallet is no longer available.");
    const feature = wallet.features["standard:connect"] as { connect: (input?: { silent?: boolean }) => Promise<{ accounts: readonly WalletAccount[] }> } | undefined;
    if (!feature) throw new Error(`${wallet.name} does not support Wallet Standard connection.`);
    const result = await feature.connect();
    const account = result.accounts.find((candidate) => candidate.chains.includes(solanaChain));
    if (!account) throw new Error(`${wallet.name} returned no account for ${solanaChain}.`);
    setSolanaSelection({ wallet, account });
    window.localStorage.setItem(SOLANA_WALLET_STORAGE_KEY, wallet.name);
    window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "solana");
  }, [solanaChain, solanaWallets]);
  const disconnectSolana = useCallback(async () => {
    const selected = solanaSelection?.wallet;
    const feature = selected?.features["standard:disconnect"] as { disconnect: () => Promise<void> } | undefined;
    if (feature) await feature.disconnect();
    setSolanaSelection(null);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(SOLANA_WALLET_STORAGE_KEY);
      window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
    }
  }, [solanaSelection]);
  const signInSolana = useCallback(async (input: SolanaSignInInput) => {
    const selected = solanaSelection;
    if (!selected) return undefined;
    const boundInput = { ...input, address: selected.account.address };
    const signInFeature = selected.wallet.features["solana:signIn"] as { version: string; signIn: (...inputs: readonly SolanaSignInInput[]) => Promise<readonly SolanaSignInOutput[]> } | undefined;
    if (signInFeature) {
      const useOffchainMessage = signInFeature.version === "1.1.0" ? { useOffchainMessage: { messageVersion: 1 as const } } : {};
      const [output] = await signInFeature.signIn({ ...boundInput, ...useOffchainMessage });
      return output;
    }
    const signMessageFeature = selected.account.features.includes("solana:signMessage")
      ? selected.wallet.features["solana:signMessage"] as { signMessage: (...inputs: { account: WalletAccount; message: Uint8Array }[]) => Promise<readonly { signedMessage: Uint8Array; signature: Uint8Array }[]> }
      : undefined;
    if (!signMessageFeature) return undefined;
    const message = new TextEncoder().encode(createSignInMessageText(boundInput as SolanaSignInInput & { domain: string; address: string }));
    const [signed] = await signMessageFeature.signMessage({ account: selected.account, message });
    return signed ? { account: selected.account, signedMessage: signed.signedMessage, signature: signed.signature } : undefined;
  }, [solanaSelection]);
  const solanaContext = useMemo<SolanaWalletContextValue>(() => ({
    wallets: solanaWallets,
    connected: Boolean(solanaSelection),
    address: solanaSelection?.account.address ?? null,
    account: solanaSelection?.account ?? null,
    connect: connectSolana,
    disconnect: disconnectSolana,
    signIn: signInSolana,
  }), [connectSolana, disconnectSolana, signInSolana, solanaSelection, solanaWallets]);
  useEffect(() => {
    if (solanaSelection || typeof window === "undefined") return;
    const storedName = window.localStorage.getItem(SOLANA_WALLET_STORAGE_KEY);
    const wallet = solanaWallets.find((candidate) => candidate.name === storedName);
    if (!wallet) return;
    const feature = wallet.features["standard:connect"] as { connect: (input?: { silent?: boolean }) => Promise<{ accounts: readonly WalletAccount[] }> } | undefined;
    if (!feature) return;
    let active = true;
    void feature.connect({ silent: true }).then(({ accounts }) => {
      if (!active) return;
      const account = accounts.find((candidate) => candidate.chains.includes(solanaChain));
      if (account) setSolanaSelection({ wallet, account });
    }).catch(() => { /* The wallet may require a user gesture to reconnect. */ });
    return () => { active = false; };
  }, [solanaChain, solanaSelection, solanaWallets]);
  useEffect(() => {
    if (!solanaSelection) return;
    const events = solanaSelection.wallet.features["standard:events"] as {
      on: (event: "change", listener: (change: { accounts?: readonly WalletAccount[] }) => void) => () => void;
    } | undefined;
    if (!events) return;
    return events.on("change", (change) => {
      const account = change.accounts?.find((candidate) => candidate.chains.includes(solanaChain));
      if (account) setSolanaSelection({ wallet: solanaSelection.wallet, account });
      else setSolanaSelection(null);
    });
  }, [solanaChain, solanaSelection]);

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
    const handleSessionCleared = () => setConsSessionEnabled(false);
    window.addEventListener("cordy:cons-session-authenticated", handleSessionAuthenticated);
    window.addEventListener("cordy:cons-session-active", handleSessionAuthenticated);
    window.addEventListener("cordy:cons-session-cleared", handleSessionCleared);
    return () => {
      window.removeEventListener("cordy:cons-session-authenticated", handleSessionAuthenticated);
      window.removeEventListener("cordy:cons-session-active", handleSessionAuthenticated);
      window.removeEventListener("cordy:cons-session-cleared", handleSessionCleared);
    };
  }, []);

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
      <WagmiProvider config={walletConfig}>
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
            <SolanaDisconnectWatcher />
          </StellarWalletContext.Provider>
        </WalletContext.Provider>
       </QueryClientProvider>
      </WagmiProvider>
    </SolanaWalletContext.Provider>
  );
}

function SolanaDisconnectWatcher() {
  const { disconnect } = useSolanaWallet();
  useEffect(() => {
    const handleDisconnect = () => { void disconnect(); };
    window.addEventListener("cordy:disconnect-solana-wallet", handleDisconnect);
    return () => window.removeEventListener("cordy:disconnect-solana-wallet", handleDisconnect);
  }, [disconnect]);
  return null;
}

function WalletSessionDisconnectWatcher({ consPath, enabled }: { consPath: string; enabled: boolean }) {
  const { stellarWallet, clearStellarWallet } = useStellarWallet();
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void fetch(getConsUrl("session", consPath), { credentials: "same-origin", cache: "no-store" })
      .then((response) => response.json())
      .then((body) => { if (active) setAuthenticated(body?.success === true); })
      .catch(() => { if (active) setAuthenticated(false); });
    const markAuthenticated = () => setAuthenticated(true);
    const markCleared = () => setAuthenticated(false);
    window.addEventListener("cordy:cons-session-authenticated", markAuthenticated);
    window.addEventListener("cordy:cons-session-cleared", markCleared);
    return () => {
      active = false;
      window.removeEventListener("cordy:cons-session-authenticated", markAuthenticated);
      window.removeEventListener("cordy:cons-session-cleared", markCleared);
    };
  }, [consPath, enabled]);

  useEffect(() => {
    if (!stellarWallet.address) return;
    const watcher = new WatchWalletChanges();
    watcher.watch(({ address, error }) => {
      if (error || address || !stellarWallet.address) return;
      clearStellarWallet();
    });
    return () => watcher.stop();
  }, [clearStellarWallet, stellarWallet.address]);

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
