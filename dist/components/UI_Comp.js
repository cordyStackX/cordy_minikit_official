"use client";
import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { disconnect } from "wagmi/actions";
import { UI_Comp__css } from "../css";
import { WalletButton, getTokenBalance, StellarWalletButton, SolanaWalletButton, signInWithSolana, loadStellarBalance, useDisconnectWallets } from "../controllers";
import { useWalletModal, useStellarWallet } from "../wagmi__providers";
import { useAccount, useConnect, useConfig } from "wagmi";
import { useSignMessage } from "wagmi";
import { usePathname, useRouter } from "next/navigation";
import { signTransaction as freighterSignTransaction } from "@stellar/varial-sdk";
import { WebAuth } from "@stellar/stellar-sdk";
import { createSiweMessage } from "viem/siwe";
import { useCallback, useState, useEffect, useRef } from "react";
import { getCordyRuntimeConfig, isCordyWalletEnabled } from "../client/runtimeConfig";
import { cordy_balance } from "../client/transfer";
import { useSolanaWallet } from "../wagmi__providers";
import { disconnectPairedStellarMobileWallet, getPairedStellarMobileAddress, MOBILE_STELLAR_PAIRING_EVENT, useMobileWalletPairing } from "../controllers/useMobileWalletPairing";
import { QRCodeSVG } from "qrcode.react";
import { isEvmEnvironmentConfigured } from "../config/walletConfig";
import pkg from "../package.json";
import links from "../config/links.json";
import Images from "../config/Image.json";
import { getExplorerWalletIcon, useWalletConnectExplorerIcons } from "../controllers/useWalletConnectExplorerIcons";
const ACTIVE_WALLET_SESSION_KEY = "cordy_minikit_active_wallet_session";
const LAST_USED_FAMILY_KEY = "cordy_minikit_last_used_family";
const LAST_USED_EVM_WALLET_KEY = "cordy_minikit_last_used_evm_wallet";
const LAST_USED_STELLAR_WALLET_KEY = "cordy_minikit_last_used_stellar_wallet";
const LAST_USED_SOLANA_WALLET_KEY = "cordy_minikit_last_used_solana_wallet";
const SIGN_IN_TIMEOUT_MS = 2 * 60 * 1000;
const walletRoutes = [
    { id: "evm", title: "EVM wallets", subtitle: "Connect a browser wallet or scan the WalletConnect QR code", icon: "E", hint: "Browser · QR" },
    { id: "non-evm", title: "Non-EVM wallets", subtitle: "Connect Stellar with Varial or a Solana wallet", icon: "✦", hint: "Stellar · Solana" },
];
const recommendedEvmWallets = [
    { name: "MetaMask", subtitle: "The leading self-custody wallet for Ethereum & L2s", url: "https://metamask.io/download/", iconKey: "MetaMask", badge: "Most Popular" },
    { name: "Phantom (EVM)", subtitle: "Use Phantom for Ethereum and EVM networks", url: links.Phantom_Download, iconKey: "Phantom", badge: "Multi-chain" },
    { name: "Coinbase Wallet", subtitle: "Beginner-friendly wallet with seamless multi-chain access", url: "https://www.coinbase.com/wallet/downloads", iconKey: "Coinbase Wallet", badge: "Easy Setup" },
    { name: "Trust Wallet", subtitle: "Trusted mobile & browser wallet for 100+ blockchains", url: "https://trustwallet.com/download", iconKey: "Trust Wallet", badge: "Mobile & Web" },
];
const recommendedNonEvmWallets = [
    { name: "Varial", subtitle: "Fast, secure wallet built for Stellar & Soroban", url: "https://www.freighter.app/", iconKey: "Varial", network: "Stellar", badge: "Recommended" },
    { name: "Phantom", subtitle: "Sleek, high-speed wallet for Solana & multi-chain Web3", url: links.Phantom_Download, iconKey: "Phantom", network: "Solana", badge: "Top Solana" },
];
function CordyLogo() {
    return (_jsxs("svg", { viewBox: "0 0 512 512", role: "img", "aria-label": "Cordy Minikit", children: [_jsxs("defs", { children: [_jsxs("linearGradient", { id: "cordy-logo-gradient", x1: "140", y1: "140", x2: "350", y2: "380", gradientUnits: "userSpaceOnUse", children: [_jsx("stop", { offset: "0", stopColor: "#F2F4F8" }), _jsx("stop", { offset: "1", stopColor: "#AEBBD6" })] }), _jsxs("linearGradient", { id: "cordy-star-gradient", x1: "307", y1: "218", x2: "383", y2: "294", gradientUnits: "userSpaceOnUse", children: [_jsx("stop", { offset: "0", stopColor: "#4F8CFF" }), _jsx("stop", { offset: "1", stopColor: "#5CE1E6" })] })] }), _jsx("rect", { width: "512", height: "512", rx: "112", fill: "#111214" }), _jsx("path", { d: "M355.6 172.4 A130 130 0 1 0 355.6 339.6 A105 105 0 1 1 355.6 172.4 Z", fill: "url(#cordy-logo-gradient)" }), _jsx("path", { d: "M345 218 Q345 256 383 256 Q345 256 345 294 Q345 256 307 256 Q345 256 345 218 Z", fill: "url(#cordy-star-gradient)" })] }));
}
export default function UI_Comp() {
    const { openModal, closeModal, consSession, consPath, navigate, setSignedResult, authError, setAuthError } = useWalletModal();
    const { stellarWallet, setStellarWallet } = useStellarWallet();
    const { wallets: solanaWallets, connected: solanaConnected, address: solanaAddress, disconnect: disconnectSolanaWallet, signIn: solanaSignIn } = useSolanaWallet();
    const phantomWallet = solanaWallets.find((wallet) => wallet.name.toLowerCase().includes("phantom"));
    const { isConnected, address, chain, connector } = useAccount();
    const { connectAsync, connectors } = useConnect();
    const walletConnectAvailable = connectors.some((connector) => connector.name.toLowerCase().includes("walletconnect"));
    const { signMessageAsync } = useSignMessage();
    const router = useRouter();
    const pathname = usePathname();
    const [loading, setLoading] = useState(false);
    const [walletConnectButtonPending, setWalletConnectButtonPending] = useState(false);
    const wagmiConfig = useConfig();
    const [errorMsg, setErrorMsg] = useState();
    const [balance, setBalance] = useState("");
    const [symbol, setSymbol] = useState("");
    const [solanaBalance, setSolanaBalance] = useState("");
    const [solanaBalanceError, setSolanaBalanceError] = useState();
    const [stellarLoading, setStellarLoading] = useState(false);
    const [signInPending, setSignInPending] = useState(false);
    const [redirecting, setRedirecting] = useState(false);
    const [stellarError, setStellarError] = useState();
    const [selectedRoute, setSelectedRoute] = useState(() => {
        if (typeof window === "undefined")
            return null;
        return window.localStorage.getItem(ACTIVE_WALLET_SESSION_KEY) === "stellar"
            || window.localStorage.getItem("cordy_minikit_stellar_wallet_source") === "walletconnect"
            ? "non-evm"
            : null;
    });
    const [walletListAnimating, setWalletListAnimating] = useState(true);
    const [showGetWallet, setShowGetWallet] = useState(false);
    const [showWalletDirectory, setShowWalletDirectory] = useState(false);
    const [walletSearch, setWalletSearch] = useState("");
    const { disconnectEVM, disconnectStellar, disconnectAll } = useDisconnectWallets();
    const signingAttempt = useRef(null);
    const signingAttemptGeneration = useRef(0);
    const walletDisconnecting = useRef(false);
    const signInTimeoutRef = useRef(null);
    const walletResetInProgress = useRef(false);
    const mobileAutoSignInAddress = useRef(null);
    const mobileSep10AttemptAddress = useRef(null);
    const walletConnectAttempt = useRef(null);
    const walletConnectTimeout = useRef(null);
    const walletConnectAutoStarted = useRef(false);
    const lastConnectedAddressRef = useRef(undefined);
    const lastConnectedNetworkRef = useRef(undefined);
    const lockedConnectedRef = useRef(false);
    const [walletConnectUri, setWalletConnectUri] = useState();
    const [walletConnectStatus, setWalletConnectStatus] = useState("idle");
    const [walletConnectError, setWalletConnectError] = useState();
    const [isCompactViewport, setIsCompactViewport] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 790px)").matches);
    const evmEnabled = isCordyWalletEnabled("evm");
    const stellarEnabled = isCordyWalletEnabled("stellar");
    const solanaEnabled = isCordyWalletEnabled("solana");
    const walletTheme = getCordyRuntimeConfig()?.walletTheme ?? "theme-1";
    const explorerWalletIcons = useWalletConnectExplorerIcons();
    const walletIcon = (name) => getExplorerWalletIcon(explorerWalletIcons, name);
    const enabledWalletRoutes = walletRoutes.flatMap((route) => {
        if (route.id === "evm")
            return evmEnabled ? [route] : [];
        if (!stellarEnabled && !solanaEnabled)
            return [];
        if (stellarEnabled && solanaEnabled)
            return [{ ...route, title: "Stellar / Solana wallets" }];
        return [{
                ...route,
                title: stellarEnabled ? "Stellar wallets" : "Solana wallets",
                subtitle: stellarEnabled ? "Connect Stellar with Varial" : "Connect a Solana wallet",
                hint: stellarEnabled ? "Stellar" : "Solana",
            }];
    });
    const themeTwo = walletTheme === "theme-2";
    const activeRoute = selectedRoute ?? enabledWalletRoutes.find((route) => route.id === "evm")?.id ?? enabledWalletRoutes[0]?.id ?? null;
    useEffect(() => {
        setWalletListAnimating(true);
        const timeout = window.setTimeout(() => setWalletListAnimating(false), 620);
        return () => window.clearTimeout(timeout);
    }, [activeRoute]);
    const solanaOnlyLayout = !themeTwo && activeRoute === "non-evm" && solanaEnabled && !stellarEnabled;
    const mobilePairingEnabled = activeRoute === "non-evm" && stellarEnabled && !loading && !stellarLoading;
    const mobilePairing = useMobileWalletPairing(mobilePairingEnabled, !isCompactViewport);
    const walletConnectPending = (activeRoute === "evm" && (walletConnectStatus === "starting" || walletConnectStatus === "waiting"))
        || (activeRoute === "non-evm" && (mobilePairing.state === "starting" || mobilePairing.state === "waiting"));
    const walletConnectionPending = loading || stellarLoading || walletConnectButtonPending
        || (activeRoute === "evm" && walletConnectStatus === "starting")
        || (activeRoute === "non-evm" && (mobilePairing.state === "starting" || (isCompactViewport && mobilePairing.state === "waiting")));
    const walletDismissPending = loading || stellarLoading || walletConnectButtonPending
        || (activeRoute === "non-evm" && (mobilePairing.state === "starting" || (isCompactViewport && mobilePairing.state === "waiting")));
    const activeWalletKey = typeof window !== "undefined" ? window.localStorage.getItem(ACTIVE_WALLET_SESSION_KEY) : null;
    const lastUsedFamily = typeof window !== "undefined" ? window.localStorage.getItem(LAST_USED_FAMILY_KEY) : null;
    const lastUsedEvmWallet = typeof window !== "undefined" && lastUsedFamily === "evm" ? window.localStorage.getItem(LAST_USED_EVM_WALLET_KEY) : null;
    const lastUsedStellarWallet = typeof window !== "undefined" && lastUsedFamily === "stellar" ? window.localStorage.getItem(LAST_USED_STELLAR_WALLET_KEY) : null;
    const lastUsedSolanaWallet = typeof window !== "undefined" && lastUsedFamily === "solana" ? window.localStorage.getItem(LAST_USED_SOLANA_WALLET_KEY) : null;
    const mobileStellarConnected = stellarEnabled && mobilePairing.state === "paired" && Boolean(mobilePairing.address);
    const isSolana = solanaConnected && (activeWalletKey === "solana" || (!isConnected && !stellarWallet.address));
    const isMobileStellar = mobileStellarConnected && !isSolana;
    const isStellar = !isSolana && (Boolean(stellarWallet.address) && (activeWalletKey === "stellar" || (!isConnected && !solanaConnected)) || isMobileStellar);
    useEffect(() => {
        const mediaQuery = window.matchMedia("(max-width: 790px)");
        const updateViewport = () => setIsCompactViewport(mediaQuery.matches);
        mediaQuery.addEventListener("change", updateViewport);
        return () => mediaQuery.removeEventListener("change", updateViewport);
    }, []);
    useEffect(() => {
        const resetMobileStellarSignIn = () => {
            if (getPairedStellarMobileAddress())
                return;
            signingAttemptGeneration.current += 1;
            signingAttempt.current = null;
            mobileAutoSignInAddress.current = null;
            mobileSep10AttemptAddress.current = null;
            if (signInTimeoutRef.current !== null) {
                window.clearTimeout(signInTimeoutRef.current);
                signInTimeoutRef.current = null;
            }
            setSignInPending(false);
            setRedirecting(false);
            setAuthError(undefined);
            setStellarError(undefined);
        };
        window.addEventListener(MOBILE_STELLAR_PAIRING_EVENT, resetMobileStellarSignIn);
        return () => window.removeEventListener(MOBILE_STELLAR_PAIRING_EVENT, resetMobileStellarSignIn);
    }, []);
    useEffect(() => {
        if (!mobilePairingEnabled || mobilePairing.state !== "paired" || !mobilePairing.address) {
            mobileAutoSignInAddress.current = null;
            mobileSep10AttemptAddress.current = null;
            return;
        }
        window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "stellar");
        window.localStorage.setItem(LAST_USED_FAMILY_KEY, "stellar");
        window.localStorage.setItem(LAST_USED_STELLAR_WALLET_KEY, "WalletConnect");
        if (mobileAutoSignInAddress.current === mobilePairing.address)
            return;
        mobileAutoSignInAddress.current = mobilePairing.address;
        if (!consSession)
            closeModal();
    }, [activeRoute, closeModal, consSession, mobilePairing.address, mobilePairing.state, mobilePairingEnabled]);
    useEffect(() => {
        if (consSession || !evmEnabled || !isConnected || !address || walletConnectStatus !== "idle")
            return;
        if (!connector?.name.toLowerCase().includes("walletconnect"))
            return;
        closeModal();
    }, [address, closeModal, connector?.name, consSession, evmEnabled, isConnected, walletConnectStatus]);
    useEffect(() => {
        if (themeTwo || activeRoute !== "non-evm" || mobilePairing.state !== "error")
            return;
        window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
        setSelectedRoute(null);
        openModal({ consSession: false, navigate });
        setAuthError(mobilePairing.error || "Varial mobile pairing failed.");
    }, [activeRoute, mobilePairing.error, mobilePairing.state, navigate, openModal, setAuthError, themeTwo]);
    const clearWalletConnectTimeout = useCallback(() => {
        if (walletConnectTimeout.current !== null) {
            clearTimeout(walletConnectTimeout.current);
            walletConnectTimeout.current = null;
        }
    }, []);
    const stopWalletConnect = useCallback(() => {
        clearWalletConnectTimeout();
        const attempt = walletConnectAttempt.current;
        if (!attempt)
            return Promise.resolve();
        attempt.cancelled = true;
        walletConnectAttempt.current = null;
        attempt.connector.emitter.off("message", attempt.onMessage);
        setWalletConnectUri(undefined);
        setWalletConnectStatus("cancelled");
        setWalletConnectError(undefined);
        return attempt.connector.disconnect().catch(() => undefined);
    }, [clearWalletConnectTimeout]);
    const dismissWalletModal = useCallback(() => {
        if (walletDismissPending || signInPending || redirecting)
            return;
        stopWalletConnect();
        setShowGetWallet(false);
        setShowWalletDirectory(false);
        closeModal();
    }, [closeModal, redirecting, signInPending, stopWalletConnect, walletDismissPending]);
    useEffect(() => {
        if (!redirecting || !navigate)
            return;
        const destination = new URL(navigate, window.location.origin).pathname;
        if (pathname === destination) {
            setRedirecting(false);
            closeModal();
        }
    }, [closeModal, navigate, pathname, redirecting]);
    const startWalletConnect = useCallback(() => {
        stopWalletConnect();
        setWalletConnectUri(undefined);
        setWalletConnectError(undefined);
        if (!isEvmEnvironmentConfigured()) {
            setWalletConnectStatus("error");
            setWalletConnectError("Configure an EVM network and asset before connecting.");
            return;
        }
        const connector = connectors.find((item) => item.name.toLowerCase().includes("walletconnect"));
        if (!connector) {
            setWalletConnectStatus("error");
            setWalletConnectError("Add walletConnectProjectId to the Cordy config to enable WalletConnect.");
            return;
        }
        setWalletConnectStatus("starting");
        const attempt = {
            connector,
            cancelled: false,
            onMessage: (message) => {
                if (message.type === "display_uri" && typeof message.data === "string") {
                    clearWalletConnectTimeout();
                    setWalletConnectUri(message.data);
                    setWalletConnectStatus("waiting");
                }
            },
        };
        walletConnectAttempt.current = attempt;
        connector.emitter.on("message", attempt.onMessage);
        walletConnectTimeout.current = setTimeout(() => {
            if (attempt.cancelled || walletConnectAttempt.current !== attempt)
                return;
            attempt.cancelled = true;
            walletConnectAttempt.current = null;
            connector.emitter.off("message", attempt.onMessage);
            setWalletConnectUri(undefined);
            setWalletConnectStatus("error");
            setWalletConnectError("WalletConnect pairing timed out. Tap retry to try again.");
            void connector.disconnect().catch(() => undefined);
            window.setTimeout(() => window.location.reload(), 0);
        }, 15000);
        console.log("[evm] WalletConnect connect requested; wagmi initializes its Core here if needed");
        void (async () => {
            // End any leftover phone session
            const provider = (await connector.getProvider());
            if (provider?.session)
                await provider.disconnect().catch(() => undefined);
            // Clear the leftover wagmi connection
            if (wagmiConfig.state.current === connector.uid || wagmiConfig.state.connections.has(connector.uid)) {
                await disconnect(wagmiConfig, { connector }).catch(() => undefined);
                wagmiConfig.setState((state) => {
                    const connections = new Map(state.connections);
                    connections.delete(connector.uid);
                    const current = state.current === connector.uid ? null : state.current;
                    return { ...state, connections, current, status: current ? state.status : "disconnected" };
                });
            }
            if (attempt.cancelled)
                return;
            await connectAsync({ connector });
        })().then(() => {
            clearWalletConnectTimeout();
            connector.emitter.off("message", attempt.onMessage);
            if (attempt.cancelled)
                return;
            if (walletConnectAttempt.current === attempt)
                walletConnectAttempt.current = null;
            window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "evm");
            window.localStorage.setItem(LAST_USED_FAMILY_KEY, "evm");
            window.localStorage.setItem(LAST_USED_EVM_WALLET_KEY, "WalletConnect");
            setWalletConnectUri(undefined);
            setWalletConnectStatus("idle");
        }).catch((error) => {
            clearWalletConnectTimeout();
            connector.emitter.off("message", attempt.onMessage);
            if (attempt.cancelled)
                return;
            if (walletConnectAttempt.current === attempt)
                walletConnectAttempt.current = null;
            setWalletConnectUri(undefined);
            setWalletConnectStatus("error");
            setWalletConnectError(error instanceof Error ? error.message : "WalletConnect pairing failed.");
        });
    }, [clearWalletConnectTimeout, connectAsync, connectors, stopWalletConnect]);
    useEffect(() => {
        if (activeRoute !== "evm" || isConnected || isCompactViewport || loading) {
            if (isCompactViewport && walletConnectAttempt.current)
                stopWalletConnect();
            walletConnectAutoStarted.current = false;
            return;
        }
        if (walletConnectAutoStarted.current)
            return;
        walletConnectAutoStarted.current = true;
        startWalletConnect();
    }, [activeRoute, isCompactViewport, isConnected, loading, startWalletConnect, stopWalletConnect]);
    const prepareFreshWalletConnection = async () => {
        if (walletResetInProgress.current)
            throw new Error("Wallet reset is already in progress.");
        walletResetInProgress.current = true;
        try {
            await stopWalletConnect();
            if (!(await disconnectAll(false))) {
                throw new Error("Could not disconnect all existing wallets. Please disconnect them in their wallet apps, then try again.");
            }
        }
        finally {
            walletResetInProgress.current = false;
        }
    };
    useEffect(() => () => {
        clearWalletConnectTimeout();
        if (signInTimeoutRef.current !== null)
            clearTimeout(signInTimeoutRef.current);
        const attempt = walletConnectAttempt.current;
        if (!attempt)
            return;
        attempt.cancelled = true;
        attempt.connector.emitter.off("message", attempt.onMessage);
        void attempt.connector.disconnect().catch(() => undefined);
        walletConnectAttempt.current = null;
    }, [clearWalletConnectTimeout]);
    useEffect(() => {
        if (walletDisconnecting.current)
            return;
        if (!consSession) {
            signingAttempt.current = null;
            signingAttemptGeneration.current += 1;
            return;
        }
        const activeWallet = typeof window !== "undefined" ? window.localStorage.getItem(ACTIVE_WALLET_SESSION_KEY) : null;
        const stellarQrPreferred = selectedRoute === "non-evm" && mobilePairing.state === "paired";
        const stellarPreferred = (selectedRoute === "non-evm" && activeWallet !== "solana") || activeWallet === "stellar" || stellarQrPreferred;
        const solanaPreferred = selectedRoute === "non-evm" && activeWallet === "solana" || activeWallet === "solana";
        if (stellarPreferred && !stellarEnabled || solanaPreferred && !solanaEnabled || !stellarPreferred && !solanaPreferred && !evmEnabled)
            return;
        const stellarAddress = stellarQrPreferred ? mobilePairing.address : stellarWallet.address;
        const useStellar = stellarPreferred && Boolean(stellarAddress);
        const useSolana = solanaPreferred && solanaConnected && Boolean(solanaAddress);
        const evmAddress = address;
        const evmChain = chain;
        if ((!useStellar && !useSolana && (!isConnected || !evmAddress || !evmChain)) || (useStellar && !stellarQrPreferred && !stellarWallet.network))
            return;
        if (!useStellar && !useSolana && connector?.name?.toLowerCase().includes("walletconnect") && walletConnectStatus !== "idle")
            return;
        const account = useStellar ? stellarAddress : useSolana ? solanaAddress : evmAddress;
        const attemptKey = `${useStellar ? "stellar" : useSolana ? "solana" : "evm"}:${account}`;
        if (stellarQrPreferred && mobileSep10AttemptAddress.current === account)
            return;
        if (signingAttempt.current === attemptKey)
            return;
        if (stellarQrPreferred)
            mobileSep10AttemptAddress.current = account;
        signingAttempt.current = attemptKey;
        const attemptGeneration = ++signingAttemptGeneration.current;
        const isAttemptCurrent = () => signingAttemptGeneration.current === attemptGeneration && signingAttempt.current === attemptKey;
        setSignInPending(true);
        setAuthError(undefined);
        if (signInTimeoutRef.current !== null)
            clearTimeout(signInTimeoutRef.current);
        signInTimeoutRef.current = window.setTimeout(() => {
            signInTimeoutRef.current = null;
            if (!isAttemptCurrent())
                return;
            signingAttemptGeneration.current += 1;
            mobileSep10AttemptAddress.current = null;
            setSignInPending(false);
            setRedirecting(false);
            walletDisconnecting.current = true;
            void (async () => {
                let disconnectFailed = false;
                try {
                    if (stellarQrPreferred) {
                        await disconnectPairedStellarMobileWallet().catch(() => undefined);
                        window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
                        setSelectedRoute("non-evm");
                    }
                    else if (useSolana) {
                        await disconnectSolanaWallet();
                        window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
                        setSelectedRoute("non-evm");
                    }
                    else if (useStellar) {
                        disconnectFailed = !(await disconnectStellar(false));
                        setSelectedRoute("non-evm");
                    }
                    else {
                        disconnectFailed = !(await disconnectEVM(false));
                        setSelectedRoute("evm");
                    }
                }
                catch {
                    disconnectFailed = true;
                }
                finally {
                    walletDisconnecting.current = false;
                    signingAttempt.current = null;
                    setAuthError(disconnectFailed
                        ? "Wallet sign-in timed out. The wallet is still connected; use Disconnect wallet to reconnect."
                        : "Wallet sign-in timed out. The wallet was disconnected; reconnect and try again.");
                }
            })();
        }, SIGN_IN_TIMEOUT_MS);
        void (async () => {
            try {
                let signedPayload;
                if (useSolana) {
                    if (!solanaSignIn)
                        throw new Error("This Solana wallet does not support Sign In With Solana.");
                    const network = getCordyRuntimeConfig()?.solanaNetwork?.cluster ?? "mainnet";
                    signedPayload = await signInWithSolana({ account, network, consPath, signIn: solanaSignIn });
                    if (!isAttemptCurrent())
                        return;
                }
                else if (useStellar) {
                    const configuredPassphrase = getCordyRuntimeConfig()?.stellarNetwork?.networkPassphrase;
                    const detectedNetwork = stellarQrPreferred
                        ? configuredPassphrase?.toLowerCase().includes("test") ? "testnet" : "public"
                        : String(stellarWallet.network).toLowerCase();
                    if (detectedNetwork !== "testnet" && detectedNetwork !== "public") {
                        throw new Error("The Stellar wallet must be connected to Stellar Testnet or Public network.");
                    }
                    const networkName = detectedNetwork;
                    const host = window.location.host;
                    const challengeResponse = await fetch(`${consPath}/challenge`, {
                        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
                        body: JSON.stringify({ chain: "stellar", account, network: networkName }),
                    });
                    if (!isAttemptCurrent())
                        return;
                    const challenge = await challengeResponse.json();
                    if (!isAttemptCurrent())
                        return;
                    if (!challengeResponse.ok || challenge?.success !== true || challenge.chain !== "stellar") {
                        throw new Error(typeof challenge?.message === "string" ? challenge.message : "Could not get Stellar authentication challenge.");
                    }
                    if (typeof challenge.transaction !== "string" || typeof challenge.network_passphrase !== "string" || typeof challenge.server_account !== "string" || typeof challenge.home_domain !== "string" || typeof challenge.web_auth_domain !== "string") {
                        throw new Error("The server returned an incomplete Stellar challenge.");
                    }
                    if (!configuredPassphrase || challenge.network_passphrase !== configuredPassphrase)
                        throw new Error("The SEP-10 challenge network does not match the configured Stellar network.");
                    if (challenge.home_domain !== host || challenge.web_auth_domain !== host)
                        throw new Error("The Stellar challenge domain does not match this app.");
                    const parsed = WebAuth.readChallengeTx(challenge.transaction, challenge.server_account, challenge.network_passphrase, host, host);
                    if (parsed.clientAccountID !== account)
                        throw new Error("The Stellar challenge account does not match the connected wallet.");
                    if (parsed.matchedHomeDomain !== host)
                        throw new Error("The Stellar challenge home domain does not match this app.");
                    let signedXdr;
                    if (stellarQrPreferred) {
                        signedXdr = await mobilePairing.signStellarChallenge(challenge.transaction, challenge.network_passphrase);
                    }
                    else {
                        const result = await freighterSignTransaction(challenge.transaction, { networkPassphrase: challenge.network_passphrase, address: account });
                        if (!isAttemptCurrent())
                            return;
                        if (result.error)
                            throw new Error(result.error.message || "The Stellar challenge could not be signed.");
                        if (!result.signedTxXdr || result.signerAddress !== account)
                            throw new Error("The Stellar wallet returned a signature for a different account.");
                        signedXdr = result.signedTxXdr;
                    }
                    if (!isAttemptCurrent())
                        return;
                    signedPayload = { chain: "stellar", address: account, network: networkName, signedXdr };
                }
                else {
                    const network = evmChain.testnet ? "testnet" : "public";
                    const challengeResponse = await fetch(`${consPath}/challenge`, {
                        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
                        body: JSON.stringify({ chain: "evm", account, network }),
                    });
                    if (!isAttemptCurrent())
                        return;
                    const challenge = await challengeResponse.json();
                    if (!isAttemptCurrent())
                        return;
                    if (!challengeResponse.ok || challenge?.success !== true || challenge.chain !== "evm" || typeof challenge.nonce !== "string") {
                        throw new Error(typeof challenge?.message === "string" ? challenge.message : "Could not get EVM authentication challenge.");
                    }
                    const message = createSiweMessage({
                        domain: window.location.host,
                        address: evmAddress,
                        statement: "Sign in to Cordy Minikit.",
                        uri: window.location.origin,
                        version: "1",
                        chainId: evmChain.id,
                        nonce: challenge.nonce,
                        issuedAt: new Date(),
                        expirationTime: new Date(Date.now() + 5 * 60 * 1000),
                    });
                    // Desktop + phone pairing: don't try to open the wallet app on this computer
                    if (!isCompactViewport && connector?.name?.toLowerCase().includes("walletconnect")) {
                        window.localStorage.removeItem("WALLETCONNECT_DEEPLINK_CHOICE");
                    }
                    const signature = await signMessageAsync({ message });
                    if (!isAttemptCurrent())
                        return;
                    signedPayload = { chain: "evm", address: evmAddress, network, signature, message };
                }
                if (!isAttemptCurrent())
                    return;
                setSignedResult(signedPayload);
                const verifyResponse = await fetch(`${consPath}/verify`, {
                    method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(signedPayload),
                });
                if (!isAttemptCurrent())
                    return;
                const verifyBody = await verifyResponse.json().catch(() => ({}));
                if (!isAttemptCurrent())
                    return;
                if (verifyResponse.ok && verifyBody?.success === true) {
                    window.dispatchEvent(new Event("cordy:cons-session-authenticated"));
                    const needsReload = signedPayload.chain === "evm";
                    if (navigate) {
                        setRedirecting(true);
                        if (needsReload)
                            window.location.assign(navigate);
                        else
                            router.replace(navigate);
                    }
                    else if (needsReload) {
                        window.location.reload();
                    }
                    else {
                        closeModal();
                    }
                    return;
                    return;
                    return;
                }
                throw new Error(typeof verifyBody?.message === "string" ? verifyBody.message : "Signature verification failed.");
            }
            catch (error) {
                if (!isAttemptCurrent())
                    return;
                setSignInPending(false);
                const message = error instanceof Error ? error.message : "Authentication signing failed.";
                const rejected = message.toLowerCase().includes("reject") || message.toLowerCase().includes("denied") || message.toLowerCase().includes("user cancelled") || message.toLowerCase().includes("user canceled");
                setAuthError(rejected ? "You rejected the signature request. Your wallet is still connected; disconnect and reconnect to try again." : `Could not complete wallet signing: ${message}`);
            }
            finally {
                if (signInTimeoutRef.current !== null) {
                    window.clearTimeout(signInTimeoutRef.current);
                    signInTimeoutRef.current = null;
                }
                if (isAttemptCurrent())
                    setSignInPending(false);
            }
        })();
    }, [address, chain, closeModal, consPath, consSession, disconnectEVM, disconnectStellar, disconnectSolanaWallet, evmEnabled, isConnected, mobilePairing.address, mobilePairing.signStellarChallenge, mobilePairing.state, navigate, router, selectedRoute, setAuthError, setSignedResult, signMessageAsync, solanaAddress, solanaConnected, solanaEnabled, solanaSignIn, stellarEnabled, stellarWallet.address, stellarWallet.network]);
    useEffect(() => {
        if (!consSession && evmEnabled && isConnected && address)
            void Get_Balance();
    }, [evmEnabled, isConnected, address, chain?.id, consSession]);
    useEffect(() => {
        if (!consSession && stellarEnabled && stellarWallet.address)
            void loadStellarBalance(stellarWallet.address);
    }, [stellarEnabled, stellarWallet.address, consSession]);
    useEffect(() => {
        if (consSession || !isSolana || !solanaAddress) {
            setSolanaBalance("");
            setSolanaBalanceError(undefined);
            return;
        }
        let active = true;
        setSolanaBalance("");
        setSolanaBalanceError(undefined);
        void cordy_balance({ asset: "SOL" }).then((result) => {
            if (!active)
                return;
            if (!result.success) {
                const detail = result.error || "Could not load the Solana balance.";
                setSolanaBalanceError(detail.includes("Solana error #8100002")
                    ? "The Solana RPC endpoint is unavailable or rate-limited. Try again shortly."
                    : detail);
                return;
            }
            setSolanaBalance(result.balance ?? "0");
        });
        return () => { active = false; };
    }, [consSession, isSolana, solanaAddress]);
    const Get_Balance = async () => {
        if (!address)
            return;
        const result = await getTokenBalance(address, undefined, chain?.id);
        setBalance(result.balance);
        setSymbol(result.symbol);
    };
    const handleLoadStellarBalance = async (accountId) => {
        setStellarError(undefined);
        try {
            const result = await loadStellarBalance(accountId);
            setStellarWallet((current) => ({ ...current, address: result.address, network: result.network, balance: result.balance }));
            window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "stellar");
        }
        catch (err) {
            const message = err instanceof Error ? err.message : "Failed to load Stellar balance";
            console.error("Failed to load Stellar balance:", err);
            setStellarError(message);
            setStellarWallet((current) => ({ ...current, balance: "0" }));
        }
    };
    const truncateAddress = (value, head = 8, tail = 4) => {
        if (!value)
            return "";
        if (value.length <= head + tail + 3)
            return value;
        return `${value.slice(0, head)}...${value.slice(-tail)}`;
    };
    const footer = _jsxs("a", { className: UI_Comp__css.footer_link, href: links.NPM_Pack_links, target: "_blank", rel: "noreferrer", children: ["Cordy Minikit", !showWalletDirectory && _jsxs(_Fragment, { children: [" ", _jsx("span", { "aria-hidden": "true", children: "\u00B7" }), " v", pkg.version] })] });
    const isWalletConnectedNow = (evmEnabled && isConnected && Boolean(address))
        || (stellarEnabled && Boolean(stellarWallet.address))
        || mobileStellarConnected
        || (solanaEnabled && solanaConnected);
    if (isWalletConnectedNow)
        lockedConnectedRef.current = true;
    if (isWalletConnectedNow || redirecting || lockedConnectedRef.current) {
        const rawConnectedAddress = isSolana ? solanaAddress : isMobileStellar ? mobilePairing.address : isStellar ? stellarWallet.address : address;
        const stellarNetworkValue = isMobileStellar ? getCordyRuntimeConfig()?.stellarNetwork?.networkPassphrase : stellarWallet.network;
        const stellarNetworkLabel = !stellarNetworkValue ? "Stellar" : String(stellarNetworkValue).toLowerCase().includes("test") ? "TESTNET" : "PUBLIC";
        const rawConnectedNetwork = isSolana ? `Solana ${getCordyRuntimeConfig()?.solanaNetwork?.cluster ?? "mainnet"}` : isStellar ? stellarNetworkLabel : chain?.name;
        if (rawConnectedAddress)
            lastConnectedAddressRef.current = rawConnectedAddress;
        if (rawConnectedNetwork)
            lastConnectedNetworkRef.current = rawConnectedNetwork;
        const connectedAddress = rawConnectedAddress ?? lastConnectedAddressRef.current;
        const connectedNetwork = rawConnectedNetwork ?? lastConnectedNetworkRef.current ?? "Network unavailable";
        const connectedBalance = isSolana ? solanaBalance ? `${solanaBalance} SOL` : solanaBalanceError ? "Balance unavailable" : "Loading balance…" : isStellar
            ? stellarWallet.balance ? `${stellarWallet.balance} XLM` : "Loading balance…"
            : balance ? `${Number(balance).toFixed(4)} ${symbol}` : "Loading balance…";
        return (_jsx("div", { className: UI_Comp__css.container, "data-cordy-wallet-theme": walletTheme, onClick: (event) => { if (event.target === event.currentTarget)
                dismissWalletModal(); }, children: _jsxs("section", { className: `${UI_Comp__css.connector}${signInPending || redirecting ? ` ${UI_Comp__css.signing_connector}` : ""}`, role: "dialog", "aria-modal": "true", "aria-labelledby": "wallet-modal-title", "aria-busy": signInPending || redirecting, children: [_jsxs("header", { className: UI_Comp__css.modal_header, children: [themeTwo ? _jsxs(_Fragment, { children: [_jsx("div", { className: UI_Comp__css.brand_mark, children: _jsx(CordyLogo, {}) }), _jsxs("div", { children: [_jsx("p", { className: UI_Comp__css.eyebrow, children: "WALLET ACCESS" }), _jsx("h2", { id: "wallet-modal-title", children: "Wallet connected" })] }), _jsxs("span", { className: UI_Comp__css.theme_version, children: ["v", pkg.version] })] }) : _jsx("div", { className: UI_Comp__css.header_identity, children: _jsx("h2", { id: "wallet-modal-title", children: "Wallet connected" }) }), _jsx("button", { className: UI_Comp__css.close_button, type: "button", onClick: dismissWalletModal, disabled: walletDismissPending || signInPending || redirecting, "aria-label": "Close wallet dialog", children: "\u00D7" })] }), _jsxs("div", { className: UI_Comp__css.connected_card, children: [_jsxs("div", { className: UI_Comp__css.connected_heading, children: [_jsx("span", { className: UI_Comp__css.connected_dot }), " ", isSolana ? "Solana wallet" : isStellar ? "Stellar wallet" : "EVM wallet", _jsx("span", { className: UI_Comp__css.network_badge, children: connectedNetwork })] }), !consSession && _jsxs(_Fragment, { children: [_jsx("div", { className: UI_Comp__css.balance_value, children: connectedBalance }), _jsx("p", { className: UI_Comp__css.muted, children: isSolana || isStellar ? "Native balance" : "Token balance" })] }), _jsxs("div", { className: UI_Comp__css.address_row, children: [_jsx("span", { children: "Address" }), _jsx("code", { title: connectedAddress || "", children: truncateAddress(connectedAddress, 12, 8) })] }), authError && _jsx("p", { className: UI_Comp__css.error_message, role: "status", children: authError }), isStellar && stellarError && _jsx("p", { className: UI_Comp__css.error_message, role: "alert", children: stellarError }), isSolana && solanaBalanceError && _jsx("p", { className: UI_Comp__css.error_message, role: "alert", children: solanaBalanceError })] }), consSession && !authError && _jsx("p", { className: UI_Comp__css.loading_notice, role: "status", children: redirecting ? "Sign-in confirmed. Redirecting…" : signInPending ? "Signature received. Verifying your sign-in…" : "Check your wallet and approve the sign-in request to confirm ownership. This signs a message only; it does not send a transaction." }), _jsx("button", { className: UI_Comp__css.disconnect_button, type: "button", disabled: signInPending || redirecting, onClick: async () => {
                            try {
                                walletDisconnecting.current = true;
                                signingAttemptGeneration.current += 1;
                                signingAttempt.current = null;
                                if (signInTimeoutRef.current !== null) {
                                    window.clearTimeout(signInTimeoutRef.current);
                                    signInTimeoutRef.current = null;
                                }
                                setSignInPending(false);
                                setAuthError(undefined);
                                lockedConnectedRef.current = false;
                                lastConnectedAddressRef.current = undefined;
                                lastConnectedNetworkRef.current = undefined;
                                await disconnectAll(false, true);
                                return;
                            }
                            catch (error) {
                                setErrorMsg(error instanceof Error ? error.message : "Wallet disconnect failed.");
                            }
                        }, children: "Disconnect wallet" }), footer] }) }));
    }
    const normalizedWalletSearch = walletSearch.trim().toLowerCase();
    const matchesWalletSearch = (name) => !normalizedWalletSearch || name.toLowerCase().includes(normalizedWalletSearch);
    const showStellarWallet = stellarEnabled && matchesWalletSearch("Varial Stellar");
    const showPhantomWallet = solanaEnabled && matchesWalletSearch("Phantom Solana");
    const filteredSolanaWallets = solanaEnabled
        ? solanaWallets.filter((wallet) => !wallet.name.toLowerCase().includes("phantom") &&
            (matchesWalletSearch(wallet.name) || matchesWalletSearch("Solana")))
        : [];
    const lastUsedSolanaWalletEntry = filteredSolanaWallets.find((wallet) => wallet.name === lastUsedSolanaWallet);
    const otherFilteredSolanaWallets = filteredSolanaWallets.filter((wallet) => wallet.name !== lastUsedSolanaWallet);
    const hasNonEvmWalletMatches = showStellarWallet || showPhantomWallet || filteredSolanaWallets.length > 0;
    const themeTwoStellarLayout = themeTwo && activeRoute === "non-evm" && stellarEnabled;
    const themeTwoQrLayout = themeTwo && (activeRoute === "evm" || themeTwoStellarLayout);
    const connectorClassName = showGetWallet
        ? [UI_Comp__css.connector, UI_Comp__css.get_wallet_connector].join(" ")
        : [
            UI_Comp__css.connector,
            !themeTwo && activeRoute === "evm" ? UI_Comp__css.evm_connector : "",
            !themeTwo && activeRoute === "non-evm" ? UI_Comp__css.non_evm_connector : "",
            solanaOnlyLayout ? UI_Comp__css.solana_only_connector : "",
            themeTwoQrLayout ? UI_Comp__css.theme_two_qr_connector : "",
        ].filter(Boolean).join(" ");
    const walletLayoutClassName = themeTwoQrLayout
        ? UI_Comp__css.theme_two_qr_layout
        : !themeTwo && activeRoute === "evm"
            ? UI_Comp__css.evm_wallet_layout
            : !themeTwo && activeRoute === "non-evm"
                ? solanaOnlyLayout ? UI_Comp__css.solana_only_layout : UI_Comp__css.non_evm_wallet_layout
                : "";
    const showConnectionPanel = themeTwoQrLayout || !themeTwo && (activeRoute === "evm" || stellarEnabled || enabledWalletRoutes.length > 1);
    const changeWalletRoute = (route) => {
        if (walletConnectionPending)
            return;
        if (route === activeRoute)
            return;
        setWalletListAnimating(true);
        if (activeRoute === "evm") {
            stopWalletConnect();
            walletConnectAutoStarted.current = false;
        }
        setLoading(false);
        setErrorMsg(undefined);
        setStellarError(undefined);
        setSelectedRoute(route);
    };
    const familyNavigation = !themeTwo && enabledWalletRoutes.length > 1 ? (_jsx("nav", { className: UI_Comp__css.wallet_family_nav, role: "tablist", "aria-label": "Wallet family", children: enabledWalletRoutes.map((route) => {
            const label = route.id === "evm"
                ? "EVM"
                : stellarEnabled && solanaEnabled
                    ? "Stellar / Solana"
                    : stellarEnabled ? "Stellar" : "Solana";
            return _jsxs("button", { type: "button", role: "tab", "aria-selected": activeRoute === route.id, "aria-controls": "wallet-family-options", disabled: walletConnectionPending, className: UI_Comp__css.wallet_family_tab, onClick: () => changeWalletRoute(route.id), children: [_jsx("span", { children: label }), (route.id === "evm" ? lastUsedFamily === "evm" : stellarEnabled && solanaEnabled ? lastUsedFamily === "stellar" || lastUsedFamily === "solana" : stellarEnabled ? lastUsedFamily === "stellar" : lastUsedFamily === "solana") && _jsx("span", { className: UI_Comp__css.last_used_badge, children: "Last used" })] }, route.id);
        }) })) : null;
    return (_jsx("div", { className: UI_Comp__css.container, "data-cordy-wallet-theme": walletTheme, onClick: (event) => { if (event.target === event.currentTarget)
            dismissWalletModal(); }, children: _jsxs("section", { className: connectorClassName, role: "dialog", "aria-modal": "true", "aria-labelledby": "wallet-modal-title", "aria-describedby": themeTwo ? "wallet-modal-description" : undefined, children: [_jsxs("header", { className: UI_Comp__css.modal_header, children: [themeTwo
                            ? _jsxs("div", { className: UI_Comp__css.header_identity, children: [_jsx("div", { className: UI_Comp__css.brand_mark, children: _jsx(CordyLogo, {}) }), _jsxs("div", { children: [_jsx("p", { className: UI_Comp__css.eyebrow, children: "WALLET ACCESS" }), _jsx("h2", { id: "wallet-modal-title", children: showGetWallet ? "Get a Wallet" : "Connect Wallet" })] }), _jsxs("span", { className: UI_Comp__css.theme_version, children: ["v", pkg.version] })] })
                            : _jsx("div", { className: UI_Comp__css.header_identity, children: _jsx("h2", { id: "wallet-modal-title", children: showGetWallet ? "Get a Wallet" : "Connect a Wallet" }) }), _jsx("button", { className: UI_Comp__css.close_button, type: "button", onClick: dismissWalletModal, disabled: walletDismissPending || signInPending || redirecting, "aria-label": "Close wallet dialog", children: "\u00D7" })] }), showGetWallet ? (_jsxs("div", { className: UI_Comp__css.get_wallet_panel, children: [_jsxs("button", { type: "button", className: UI_Comp__css.back_button, onClick: () => {
                                if (showWalletDirectory)
                                    setShowWalletDirectory(false);
                                else
                                    setShowGetWallet(false);
                            }, children: [_jsx("svg", { "aria-hidden": "true", viewBox: "0 0 16 16", fill: "none", children: _jsx("path", { d: "M10 3 5 8l5 5M5 8h8", stroke: "currentColor", strokeWidth: "1.5", strokeLinecap: "round", strokeLinejoin: "round" }) }), showWalletDirectory ? "Back" : "Back to wallets"] }), !showWalletDirectory ? (_jsxs("div", { className: UI_Comp__css.get_wallet_showcase, children: [_jsxs("div", { className: UI_Comp__css.get_wallet_pillars, "aria-hidden": "true", children: [_jsx("div", { className: `${UI_Comp__css.get_wallet_pillar} ${UI_Comp__css.pillar_metamask}`, children: _jsx("span", { className: UI_Comp__css.pillar_icon, children: walletIcon("MetaMask") ? _jsx("img", { src: walletIcon("MetaMask"), alt: "", width: 34, height: 34 }) : _jsx("span", { className: UI_Comp__css.wallet_icon_fallback, children: "M" }) }) }), _jsx("div", { className: `${UI_Comp__css.get_wallet_pillar} ${UI_Comp__css.pillar_phantom}`, children: _jsx("span", { className: UI_Comp__css.pillar_icon, children: walletIcon("Phantom") ? _jsx("img", { src: walletIcon("Phantom"), alt: "", width: 34, height: 34 }) : _jsx("span", { className: UI_Comp__css.wallet_icon_fallback, children: "P" }) }) }), _jsx("div", { className: `${UI_Comp__css.get_wallet_pillar} ${UI_Comp__css.pillar_coinbase}`, children: _jsx("span", { className: UI_Comp__css.pillar_icon, children: walletIcon("Coinbase Wallet") ? _jsx("img", { src: walletIcon("Coinbase Wallet"), alt: "", width: 34, height: 34 }) : _jsx("span", { className: UI_Comp__css.wallet_icon_fallback, children: "C" }) }) }), _jsx("div", { className: `${UI_Comp__css.get_wallet_pillar} ${UI_Comp__css.pillar_more}`, children: _jsxs("span", { className: UI_Comp__css.pillar_icon_grid, children: [walletIcon("Trust Wallet") ? _jsx("img", { src: walletIcon("Trust Wallet"), alt: "", width: 16, height: 16 }) : _jsx("span", { className: UI_Comp__css.wallet_icon_fallback, children: "T" }), _jsx("img", { src: Images.WalletConnect, alt: "", width: 16, height: 16 }), walletIcon("Varial") ? _jsx("img", { src: walletIcon("Varial"), alt: "", width: 16, height: 16 }) : _jsx("span", { className: UI_Comp__css.wallet_icon_fallback, children: "V" }), walletIcon("Phantom") ? _jsx("img", { src: walletIcon("Phantom"), alt: "", width: 16, height: 16 }) : _jsx("span", { className: UI_Comp__css.wallet_icon_fallback, children: "P" })] }) })] }), _jsx("h3", { children: "Start Exploring Web3" }), _jsx("p", { children: "Your wallet is the gateway to all things crypto, the technology that makes it possible to explore Web3 across EVM, Stellar, and Solana." }), _jsxs("button", { type: "button", className: UI_Comp__css.get_wallet_primary_cta, onClick: () => setShowWalletDirectory(true), children: ["Choose Your First Wallet ", _jsx("span", { "aria-hidden": "true", children: "\u2192" })] })] })) : (_jsxs(_Fragment, { children: [evmEnabled && _jsxs("section", { className: UI_Comp__css.get_wallet_section, children: [_jsx("p", { className: UI_Comp__css.panel_label, children: "POPULAR EVM WALLETS" }), _jsx("div", { className: UI_Comp__css.get_wallet_grid, children: recommendedEvmWallets.map((wallet) => {
                                                const icon = walletIcon(wallet.iconKey);
                                                return (_jsxs("a", { className: UI_Comp__css.get_wallet_card, href: wallet.url, target: "_blank", rel: "noreferrer", children: [_jsx("span", { className: UI_Comp__css.get_wallet_icon, children: icon ? _jsx("img", { src: icon, alt: "", "aria-hidden": "true", width: 24, height: 24 }) : _jsx("span", { className: UI_Comp__css.wallet_icon_fallback, "aria-hidden": "true", children: wallet.name[0] }) }), _jsxs("span", { className: UI_Comp__css.get_wallet_copy, children: [_jsxs("span", { className: UI_Comp__css.get_wallet_title_row, children: [_jsx("strong", { children: wallet.name }), _jsx("span", { className: UI_Comp__css.get_wallet_badge, children: wallet.badge })] }), _jsx("small", { children: wallet.subtitle })] }), _jsx("span", { className: UI_Comp__css.get_wallet_cta, children: "Get \u2197" })] }, wallet.name));
                                            }) })] }), (stellarEnabled || solanaEnabled) && _jsxs("section", { className: UI_Comp__css.get_wallet_section, children: [_jsx("p", { className: UI_Comp__css.panel_label, children: "TOP NON-EVM WALLETS" }), _jsx("div", { className: UI_Comp__css.get_wallet_grid, children: recommendedNonEvmWallets
                                                .filter((wallet) => (wallet.network === "Stellar" ? stellarEnabled : solanaEnabled))
                                                .map((wallet) => {
                                                const icon = walletIcon(wallet.iconKey);
                                                return (_jsxs("a", { className: UI_Comp__css.get_wallet_card, href: wallet.url, target: "_blank", rel: "noreferrer", children: [_jsx("span", { className: UI_Comp__css.get_wallet_icon, children: icon ? _jsx("img", { src: icon, alt: "", "aria-hidden": "true", width: 24, height: 24 }) : _jsx("span", { className: UI_Comp__css.wallet_icon_fallback, "aria-hidden": "true", children: wallet.name[0] }) }), _jsxs("span", { className: UI_Comp__css.get_wallet_copy, children: [_jsxs("span", { className: UI_Comp__css.get_wallet_title_row, children: [_jsx("strong", { children: wallet.name }), _jsxs("span", { className: UI_Comp__css.get_wallet_badge, children: [wallet.network, " \u00B7 ", wallet.badge] })] }), _jsx("small", { children: wallet.subtitle })] }), _jsx("span", { className: UI_Comp__css.get_wallet_cta, children: "Get \u2197" })] }, wallet.name));
                                            }) })] }), _jsxs("div", { className: UI_Comp__css.modal_footer, children: [_jsx("span", { children: "Always download wallets from their official websites." }), footer] })] }))] })) : _jsxs(_Fragment, { children: [themeTwo && _jsx("p", { id: "wallet-modal-description", className: UI_Comp__css.modal_description, children: "Get started by connecting your preferred wallet below." }), themeTwo && enabledWalletRoutes.length > 0 && _jsx("nav", { className: UI_Comp__css.theme_nav, role: "tablist", "aria-label": "Wallet family", children: enabledWalletRoutes.map((route) => _jsxs("button", { type: "button", role: "tab", "aria-selected": activeRoute === route.id, "aria-controls": "wallet-family-options", disabled: walletConnectionPending, className: UI_Comp__css.theme_tab, onClick: () => { setWalletListAnimating(true); setSelectedRoute(route.id); setErrorMsg(undefined); setStellarError(undefined); }, children: [_jsx("span", { children: route.id === "evm" ? "EVM" : stellarEnabled && solanaEnabled ? "Stellar / Solana" : stellarEnabled ? "Stellar" : "Solana" }), (route.id === "evm" ? lastUsedFamily === "evm" : stellarEnabled && solanaEnabled ? lastUsedFamily === "stellar" || lastUsedFamily === "solana" : stellarEnabled ? lastUsedFamily === "stellar" : lastUsedFamily === "solana") && _jsx("span", { className: UI_Comp__css.last_used_badge, children: "Last used" })] }, route.id)) }), themeTwo && activeRoute && _jsxs("label", { className: UI_Comp__css.wallet_search, children: [_jsxs("svg", { viewBox: "0 0 16 16", "aria-hidden": "true", children: [_jsx("circle", { cx: "7", cy: "7", r: "4.5" }), _jsx("path", { d: "m10.5 10.5 3 3" })] }), _jsx("input", { type: "search", "aria-label": "Search wallets", placeholder: "Search wallets...", value: walletSearch, onChange: (event) => setWalletSearch(event.target.value) })] }), (loading || stellarLoading || (isCompactViewport && walletConnectPending)) && _jsxs("div", { className: UI_Comp__css.loading_notice, role: "status", children: [_jsx("span", { className: UI_Comp__css.spinner }), isCompactViewport && activeRoute === "non-evm" && mobilePairing.state === "starting" ? "Opening WalletConnect…" : isCompactViewport && activeRoute === "non-evm" && mobilePairing.state === "waiting" ? "Waiting for Varial Mobile…" : isCompactViewport && activeRoute === "evm" && walletConnectStatus === "starting" ? "Preparing WalletConnect…" : "Waiting for wallet approval…"] }), !activeRoute ? (_jsx("div", { className: UI_Comp__css.wallet_choices, role: "group", "aria-label": "Wallet connection options", children: _jsx("p", { className: UI_Comp__css.panel_note, children: "No wallet families are enabled. Enable EVM, Stellar, or Solana in the Cordy wallet configuration." }) })) : (_jsx(_Fragment, { children: _jsxs("div", { className: walletLayoutClassName, children: [_jsx("div", { className: UI_Comp__css.wallet_panel, id: "wallet-family-options", role: themeTwo || enabledWalletRoutes.length > 1 ? "tabpanel" : undefined, children: activeRoute === "evm" ? _jsxs(_Fragment, { children: [_jsx("p", { className: UI_Comp__css.panel_label, children: themeTwo ? "AVAILABLE WALLETS" : "WALLET LIBRARY" }), _jsxs("div", { className: `${UI_Comp__css.wallet_options} ${!themeTwo ? UI_Comp__css.wallet_library_options : ""} ${!themeTwo && walletListAnimating ? UI_Comp__css.wallet_library_options_revealing : ""}`, children: [!themeTwo && isCompactViewport && _jsx(WalletButton, { connectorGroup: "walletconnect", disabled: loading, onWalletConnectPendingChange: setWalletConnectButtonPending, onWalletConnectCancelled: () => window.location.reload(), onBeforeConnect: prepareFreshWalletConnection, onStatusChange: ({ isPending, error }) => { setLoading(isPending); setErrorMsg(error); } }), _jsx(WalletButton, { connectorGroup: themeTwo && isCompactViewport ? "all" : "browser", searchTerm: themeTwo ? walletSearch : undefined, hideMetaMask: isCompactViewport, hideUnavailableInjected: isCompactViewport, disabled: loading, onWalletConnectPendingChange: setWalletConnectButtonPending, onWalletConnectCancelled: () => window.location.reload(), onBeforeConnect: prepareFreshWalletConnection, onStatusChange: ({ isPending, error }) => { setLoading(isPending); setErrorMsg(error); } })] }), themeTwo && !normalizedWalletSearch && _jsx("p", { className: UI_Comp__css.panel_note, children: isCompactViewport && walletConnectAvailable ? "Choose Coinbase Wallet or another browser wallet, or use WalletConnect to pair a compatible mobile wallet." : "Choose a browser wallet, or scan the WalletConnect QR code." })] }) : _jsxs(_Fragment, { children: [showStellarWallet && _jsxs("section", { className: UI_Comp__css.wallet_group, children: [_jsx("p", { className: UI_Comp__css.panel_label, children: "STELLAR WALLETS" }), _jsxs("div", { className: UI_Comp__css.wallet_options, children: [!isCompactViewport && _jsx(StellarWalletButton, { disabled: loading || stellarLoading, isLastUsed: lastUsedStellarWallet === "Varial", onBeforeConnect: prepareFreshWalletConnection, onConnect: (accountId) => {
                                                                        window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "stellar");
                                                                        window.localStorage.setItem(LAST_USED_FAMILY_KEY, "stellar");
                                                                        window.localStorage.setItem(LAST_USED_STELLAR_WALLET_KEY, "Varial");
                                                                        window.localStorage.setItem("cordy_minikit_stellar_wallet_source", "extension");
                                                                        setStellarWallet((current) => ({ ...current, address: accountId }));
                                                                        if (!consSession)
                                                                            void handleLoadStellarBalance(accountId);
                                                                    }, onStatusChange: ({ isPending, error, address: accountId, network }) => {
                                                                        setStellarLoading(isPending);
                                                                        setStellarError(error);
                                                                        if (accountId) {
                                                                            window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "stellar");
                                                                            window.localStorage.setItem(LAST_USED_FAMILY_KEY, "stellar");
                                                                            window.localStorage.setItem(LAST_USED_STELLAR_WALLET_KEY, "Varial");
                                                                            window.localStorage.setItem("cordy_minikit_stellar_wallet_source", "extension");
                                                                            setStellarWallet((current) => ({ ...current, address: accountId }));
                                                                            if (!consSession)
                                                                                void handleLoadStellarBalance(accountId);
                                                                        }
                                                                        if (network)
                                                                            setStellarWallet((current) => ({ ...current, network }));
                                                                    } }), isCompactViewport && _jsxs("button", { type: "button", className: UI_Comp__css.stellar_mobile_connect_button, disabled: mobilePairing.state === "starting" || mobilePairing.state === "waiting" || mobilePairing.state === "paired", "aria-busy": mobilePairing.state === "starting" || mobilePairing.state === "waiting", onClick: mobilePairing.connect, children: [_jsx("img", { src: Images.WalletConnect, alt: "", "aria-hidden": "true", width: 18, height: 18 }), _jsxs("span", { className: UI_Comp__css.wallet_option_identity, children: [_jsx("span", { children: "WalletConnect" }), _jsx("span", { className: UI_Comp__css.choice_hint, children: "Stellar" }), lastUsedStellarWallet === "WalletConnect" && _jsx("span", { className: UI_Comp__css.last_used_badge, children: "Last used" })] })] })] }), _jsx("p", { className: UI_Comp__css.panel_note, children: isCompactViewport ? "Tap to open WalletConnect, then choose Varial to connect this phone." : "Connect with the Varial browser extension." })] }), (showPhantomWallet || filteredSolanaWallets.length > 0) && _jsxs("section", { className: UI_Comp__css.wallet_group, children: [_jsx("p", { className: UI_Comp__css.panel_label, children: "SOLANA WALLETS" }), _jsxs("div", { className: UI_Comp__css.wallet_options, children: [lastUsedSolanaWalletEntry && _jsx(SolanaWalletButton, { wallet: lastUsedSolanaWalletEntry, isLastUsed: true, disabled: loading || stellarLoading, onBeforeConnect: prepareFreshWalletConnection, onStatusChange: ({ isPending, error }) => { setLoading(isPending); setErrorMsg(error); } }), phantomWallet && showPhantomWallet
                                                                    ? _jsx(SolanaWalletButton, { wallet: phantomWallet, isLastUsed: lastUsedSolanaWallet === phantomWallet.name, disabled: loading || stellarLoading, onBeforeConnect: prepareFreshWalletConnection, onStatusChange: ({ isPending, error }) => { setLoading(isPending); setErrorMsg(error); } })
                                                                    : !phantomWallet && showPhantomWallet ? _jsxs("a", { className: UI_Comp__css.wallet_install_link, href: links.Phantom_Download, target: "_blank", rel: "noreferrer", children: [walletIcon("Phantom") ? _jsx("img", { src: walletIcon("Phantom"), alt: "", "aria-hidden": "true", width: 18, height: 18 }) : _jsx("span", { className: UI_Comp__css.wallet_icon_fallback, "aria-hidden": "true", children: "P" }), _jsxs("span", { className: UI_Comp__css.wallet_option_identity, children: [_jsx("span", { children: "Phantom" }), _jsx("span", { className: UI_Comp__css.choice_hint, children: "Solana" }), lastUsedSolanaWallet?.toLowerCase().includes("phantom") && _jsx("span", { className: UI_Comp__css.last_used_badge, children: "Last used" })] })] }) : null, otherFilteredSolanaWallets.map((wallet) => _jsx(SolanaWalletButton, { wallet: wallet, disabled: loading || stellarLoading, onBeforeConnect: prepareFreshWalletConnection, onStatusChange: ({ isPending, error }) => { setLoading(isPending); setErrorMsg(error); } }, wallet.name))] }), !themeTwo && _jsx("p", { className: UI_Comp__css.panel_note, children: "On iPhone, open Cordy in Phantom\u2019s in-app browser to connect and sign in." })] }), themeTwo && normalizedWalletSearch && !hasNonEvmWalletMatches && _jsxs("p", { className: UI_Comp__css.wallet_search_empty, role: "status", children: ["No wallets match \u201C", walletSearch.trim(), "\u201D."] })] }) }), showConnectionPanel && _jsxs("div", { className: UI_Comp__css.connection_panel, children: [familyNavigation, activeRoute === "evm" && _jsxs("aside", { className: UI_Comp__css.walletconnect_panel, "aria-label": "WalletConnect pairing", "aria-live": "polite", children: [_jsxs("div", { className: UI_Comp__css.mobile_pairing_identity, children: [_jsx("img", { className: UI_Comp__css.mobile_pairing_mark, src: Images.WalletConnect, alt: "WalletConnect" }), _jsxs("div", { children: [_jsxs("div", { className: UI_Comp__css.walletconnect_title, children: [_jsx("strong", { children: "WalletConnect" }), lastUsedEvmWallet === "WalletConnect" && _jsx("span", { className: UI_Comp__css.last_used_badge, children: "Last used" })] }), _jsx("span", { children: walletConnectStatus === "error" ? "Pairing unavailable" : "Coinbase Wallet and other EVM wallets" })] })] }), _jsxs("div", { className: UI_Comp__css.mobile_qr_preview, "aria-label": "WalletConnect pairing QR code", children: [walletConnectUri ? _jsx(QRCodeSVG, { value: walletConnectUri, size: 320, level: "M", marginSize: 2, bgColor: "#ffffff", fgColor: "#010409", className: UI_Comp__css.mobile_pairing_qr, "aria-label": "WalletConnect pairing QR code" }) : _jsx("div", { className: UI_Comp__css.mobile_pairing_qr_placeholder, children: walletConnectStatus === "error" ? "QR unavailable" : "" }), walletConnectStatus === "starting" && _jsxs("div", { className: UI_Comp__css.mobile_pairing_overlay, role: "status", "aria-label": "Preparing WalletConnect pairing", children: [_jsx("span", { className: UI_Comp__css.spinner }), _jsx("small", { children: "Preparing secure pairing\u2026" })] }), (walletConnectStatus === "error" || walletConnectStatus === "cancelled" || (!walletConnectUri && walletConnectStatus === "idle")) && _jsx("button", { type: "button", className: UI_Comp__css.walletconnect_retry, onClick: startWalletConnect, "aria-label": "Retry WalletConnect pairing", title: walletConnectError || "Retry pairing", children: _jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", children: _jsx("path", { d: "M20 7v5h-5M4.9 9A7.5 7.5 0 0 1 18 6l2 2M4 17v-5h5m10.1 3A7.5 7.5 0 0 1 6 18l-2-2" }) }) })] }), _jsx("p", { className: UI_Comp__css.mobile_pairing_note, children: walletConnectStatus === "error" ? walletConnectError : walletConnectStatus === "cancelled" ? "Pairing cancelled." : walletConnectStatus === "waiting" ? "QR ready. Scan with EVM Wallets Mobile." : "Preparing a WalletConnect Mobile pairing QR." })] }), activeRoute === "non-evm" && stellarEnabled && !isCompactViewport && _jsxs("aside", { className: UI_Comp__css.mobile_pairing_panel, "aria-label": "Stellar mobile pairing", children: [_jsxs("div", { className: UI_Comp__css.mobile_pairing_identity, children: [walletIcon("Varial") ? _jsx("img", { className: UI_Comp__css.mobile_pairing_mark, src: walletIcon("Varial"), alt: "", "aria-hidden": "true" }) : _jsx("span", { className: `${UI_Comp__css.mobile_pairing_mark} ${UI_Comp__css.wallet_icon_fallback}`, "aria-hidden": "true", children: "V" }), _jsxs("div", { children: [_jsx("strong", { children: "Varial Mobile" }), _jsx("span", { children: mobilePairing.state === "paired" ? "Wallet paired" : "Scan to connect from your phone" })] })] }), _jsxs("div", { className: UI_Comp__css.mobile_qr_preview, "aria-label": "Stellar mobile wallet pairing QR code", children: [(stellarLoading || loading) ? _jsx("div", { className: UI_Comp__css.mobile_pairing_qr_placeholder, children: "Connecting\u2026" }) : mobilePairing.pairingUri ? _jsx(QRCodeSVG, { value: mobilePairing.pairingUri, size: 320, level: "M", marginSize: 2, bgColor: "#ffffff", fgColor: "#010409", className: UI_Comp__css.mobile_pairing_qr, "aria-label": "Stellar pairing QR code" }) : mobilePairing.qrImage ? _jsx("img", { src: mobilePairing.qrImage, alt: "Stellar pairing QR code", className: UI_Comp__css.mobile_pairing_qr }) : _jsx("div", { className: `${UI_Comp__css.mobile_pairing_qr_placeholder} ${mobilePairing.state === "paired" ? UI_Comp__css.mobile_pairing_qr_paired : ""}`, children: mobilePairing.state === "error" ? "QR unavailable" : mobilePairing.state === "paired" ? "Address shared" : "" }), mobilePairing.state === "starting" && _jsxs("div", { className: UI_Comp__css.mobile_pairing_overlay, role: "status", "aria-label": "Preparing wallet pairing", children: [_jsx("span", { className: UI_Comp__css.spinner }), _jsx("small", { children: "Preparing secure pairing\u2026" })] }), mobilePairing.state === "paired" && _jsxs("div", { className: `${UI_Comp__css.mobile_pairing_overlay} ${UI_Comp__css.mobile_pairing_success}`, role: "status", children: [_jsx("span", { "aria-hidden": "true", children: "\u2713" }), _jsxs("small", { children: [mobilePairing.address?.slice(0, 6), "\u2026", mobilePairing.address?.slice(-5)] })] })] }), _jsx("p", { className: UI_Comp__css.mobile_pairing_note, children: mobilePairing.state === "error" ? mobilePairing.error : mobilePairing.state === "paired" ? "Wallet paired. Approve the SEP-10 sign-in request on Varial Mobile." : mobilePairing.state === "waiting" ? "QR ready. Scan with Varial Mobile." : "Preparing a Varial Mobile pairing QR." })] })] })] }) })), (errorMsg || stellarError || authError) && _jsx("div", { className: UI_Comp__css.error_message, role: "alert", children: errorMsg || stellarError || authError }), _jsx("button", { type: "button", className: UI_Comp__css.no_wallet_link, onClick: () => {
                                stopWalletConnect();
                                setShowGetWallet(true);
                            }, children: "I don't have a wallet" }), _jsxs("div", { className: UI_Comp__css.modal_footer, children: [_jsx("span", { children: "Connecting only shares your public wallet address." }), footer] })] })] }) }));
}
