"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider } from "wagmi";
import { config } from "./config/walletConfig";
import { UI_Comp } from "./components";
import { getConsUrl } from "./client/consRuntime";
import { WatchWalletChanges } from "@stellar/freighter-api";
import { getWallets } from "@wallet-standard/app";
import { createSignInMessageText } from "@solana/wallet-standard-util";
const WalletContext = createContext(null);
const StellarWalletContext = createContext(null);
const SolanaWalletContext = createContext(null);
const queryClient = new QueryClient();
const STELLAR_WALLET_STORAGE_KEY = "cordy_minikit_stellar_wallet";
const SOLANA_WALLET_STORAGE_KEY = "cordy_minikit_solana_wallet";
const ACTIVE_WALLET_SESSION_KEY = "cordy_minikit_active_wallet_session";
const DEFAULT_CONS_PATH = "/services/cons";
function readStellarWallet() {
    if (typeof window === "undefined") {
        return { address: null };
    }
    try {
        const raw = window.localStorage.getItem(STELLAR_WALLET_STORAGE_KEY);
        if (!raw)
            return { address: null };
        const parsed = JSON.parse(raw);
        return {
            address: parsed.address ?? null,
            network: parsed.network,
            balance: parsed.balance,
            manuallyDisconnected: parsed.manuallyDisconnected,
        };
    }
    catch {
        return { address: null };
    }
}
export default function WalletProviders({ children, config: walletConfig = config, consPath = DEFAULT_CONS_PATH, solanaChain = "solana:mainnet" }) {
    const [open, setOpen] = useState(false);
    const [consSession, setConsSession] = useState(false);
    const [consSessionEnabled, setConsSessionEnabled] = useState(false);
    const [navigate, setNavigate] = useState();
    const [signedResult, setSignedResult] = useState();
    const [authError, setAuthError] = useState();
    const [stellarWallet, setStellarWallet] = useState(() => readStellarWallet());
    const [solanaWallets, setSolanaWallets] = useState([]);
    const [solanaSelection, setSolanaSelection] = useState(null);
    const clearStellarWallet = useCallback(() => {
        if (typeof window !== "undefined") {
            window.localStorage.removeItem(STELLAR_WALLET_STORAGE_KEY);
            window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
        }
        setStellarWallet({ address: null, manuallyDisconnected: true });
    }, []);
    const openWalletModal = useCallback((options) => {
        setConsSession(options?.consSession ?? false);
        if (options?.consSession)
            setConsSessionEnabled(true);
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
    const connectSolana = useCallback(async (name) => {
        const wallet = solanaWallets.find((candidate) => candidate.name === name);
        if (!wallet)
            throw new Error("The selected Solana wallet is no longer available.");
        const feature = wallet.features["standard:connect"];
        if (!feature)
            throw new Error(`${wallet.name} does not support Wallet Standard connection.`);
        const result = await feature.connect();
        const account = result.accounts.find((candidate) => candidate.chains.includes(solanaChain));
        if (!account)
            throw new Error(`${wallet.name} returned no account for ${solanaChain}.`);
        setSolanaSelection({ wallet, account });
        window.localStorage.setItem(SOLANA_WALLET_STORAGE_KEY, wallet.name);
        window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "solana");
    }, [solanaChain, solanaWallets]);
    const disconnectSolana = useCallback(async () => {
        const selected = solanaSelection?.wallet;
        const feature = selected?.features["standard:disconnect"];
        if (feature)
            await feature.disconnect();
        setSolanaSelection(null);
        if (typeof window !== "undefined") {
            window.localStorage.removeItem(SOLANA_WALLET_STORAGE_KEY);
            window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
        }
    }, [solanaSelection]);
    const signInSolana = useCallback(async (input) => {
        const selected = solanaSelection;
        if (!selected)
            return undefined;
        const boundInput = { ...input, address: selected.account.address };
        const signInFeature = selected.wallet.features["solana:signIn"];
        if (signInFeature) {
            const useOffchainMessage = signInFeature.version === "1.1.0" ? { useOffchainMessage: { messageVersion: 1 } } : {};
            const [output] = await signInFeature.signIn({ ...boundInput, ...useOffchainMessage });
            return output;
        }
        const signMessageFeature = selected.account.features.includes("solana:signMessage")
            ? selected.wallet.features["solana:signMessage"]
            : undefined;
        if (!signMessageFeature)
            return undefined;
        const message = new TextEncoder().encode(createSignInMessageText(boundInput));
        const [signed] = await signMessageFeature.signMessage({ account: selected.account, message });
        return signed ? { account: selected.account, signedMessage: signed.signedMessage, signature: signed.signature } : undefined;
    }, [solanaSelection]);
    const solanaContext = useMemo(() => ({
        wallets: solanaWallets,
        connected: Boolean(solanaSelection),
        address: solanaSelection?.account.address ?? null,
        account: solanaSelection?.account ?? null,
        connect: connectSolana,
        disconnect: disconnectSolana,
        signIn: signInSolana,
    }), [connectSolana, disconnectSolana, signInSolana, solanaSelection, solanaWallets]);
    useEffect(() => {
        if (solanaSelection || typeof window === "undefined")
            return;
        const storedName = window.localStorage.getItem(SOLANA_WALLET_STORAGE_KEY);
        const wallet = solanaWallets.find((candidate) => candidate.name === storedName);
        if (!wallet)
            return;
        const feature = wallet.features["standard:connect"];
        if (!feature)
            return;
        let active = true;
        void feature.connect({ silent: true }).then(({ accounts }) => {
            if (!active)
                return;
            const account = accounts.find((candidate) => candidate.chains.includes(solanaChain));
            if (account)
                setSolanaSelection({ wallet, account });
        }).catch(() => { });
        return () => { active = false; };
    }, [solanaChain, solanaSelection, solanaWallets]);
    useEffect(() => {
        if (!solanaSelection)
            return;
        const events = solanaSelection.wallet.features["standard:events"];
        if (!events)
            return;
        return events.on("change", (change) => {
            const account = change.accounts?.find((candidate) => candidate.chains.includes(solanaChain));
            if (account)
                setSolanaSelection({ wallet: solanaSelection.wallet, account });
            else
                setSolanaSelection(null);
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
        if (typeof window === "undefined")
            return;
        if (!stellarWallet.address) {
            window.localStorage.removeItem(STELLAR_WALLET_STORAGE_KEY);
            return;
        }
        window.localStorage.setItem(STELLAR_WALLET_STORAGE_KEY, JSON.stringify(stellarWallet));
    }, [stellarWallet]);
    return (_jsx(SolanaWalletContext.Provider, { value: solanaContext, children: _jsx(WagmiProvider, { config: walletConfig, children: _jsx(QueryClientProvider, { client: queryClient, children: _jsx(WalletContext.Provider, { value: {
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
                    }, children: _jsxs(StellarWalletContext.Provider, { value: {
                            stellarWallet,
                            setStellarWallet,
                            clearStellarWallet,
                        }, children: [children, open && _jsx(UI_Comp, {}), " ", _jsx(WalletSessionDisconnectWatcher, { consPath: consPath, enabled: consSessionEnabled }), _jsx(SolanaDisconnectWatcher, {})] }) }) }) }) }));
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
function WalletSessionDisconnectWatcher({ consPath, enabled }) {
    const { stellarWallet, clearStellarWallet } = useStellarWallet();
    const [authenticated, setAuthenticated] = useState(false);
    useEffect(() => {
        if (!enabled)
            return;
        let active = true;
        void fetch(getConsUrl("session", consPath), { credentials: "same-origin", cache: "no-store" })
            .then((response) => response.json())
            .then((body) => { if (active)
            setAuthenticated(body?.success === true); })
            .catch(() => { if (active)
            setAuthenticated(false); });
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
        if (!stellarWallet.address)
            return;
        const watcher = new WatchWalletChanges();
        watcher.watch(({ address, error }) => {
            if (error || address || !stellarWallet.address)
                return;
            clearStellarWallet();
        });
        return () => watcher.stop();
    }, [clearStellarWallet, stellarWallet.address]);
    return null;
}
export function useWalletModal() {
    const ctx = useContext(WalletContext);
    if (!ctx)
        throw new Error("Wrap in <WalletProviders>");
    return ctx;
}
export function useStellarWallet() {
    const ctx = useContext(StellarWalletContext);
    if (!ctx)
        throw new Error("Wrap in <WalletProviders>");
    return ctx;
}
export function useSolanaWallet() {
    const ctx = useContext(SolanaWalletContext);
    if (!ctx)
        throw new Error("Wrap in <WalletProviders>");
    return ctx;
}
