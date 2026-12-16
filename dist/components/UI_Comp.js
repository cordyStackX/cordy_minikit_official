"use client";
import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { UI_Comp__css } from "../css";
import { WalletButton, getTokenBalance, StellarWalletButton, SolanaWalletButton, signInWithSolana, loadStellarBalance, useDisconnectWallets } from "../controllers";
import { useWalletModal, useStellarWallet } from "../wagmi__providers";
import { useAccount, useConnect } from "wagmi";
import { useSignMessage } from "wagmi";
import { useRouter } from "next/navigation";
import { signTransaction as freighterSignTransaction } from "@stellar/varial-sdk";
import { WebAuth } from "@stellar/stellar-sdk";
import { createSiweMessage } from "viem/siwe";
import { useState, useEffect, useRef } from "react";
import { getCordyRuntimeConfig, isCordyWalletEnabled } from "../client/runtimeConfig";
import { cordy_balance } from "../client/transfer";
import { useSolanaWallet } from "../wagmi__providers";
import { disconnectPairedStellarMobileWallet, useMobileWalletPairing } from "../controllers/useMobileWalletPairing";
import { QRCodeSVG } from "qrcode.react";
import { isEvmEnvironmentConfigured } from "../config/walletConfig";
import pkg from "../package.json";
import links from "../config/links.json";
import Images from "../config/Image.json";
const ACTIVE_WALLET_SESSION_KEY = "cordy_minikit_active_wallet_session";
const walletRoutes = [
    { id: "evm", title: "EVM wallets", subtitle: "Connect a browser wallet or use WalletConnect on mobile", icon: "E", hint: "Browser · Mobile" },
    { id: "non-evm", title: "Non-EVM wallets", subtitle: "Connect Stellar with Varial or a Solana wallet", icon: "✦", hint: "Stellar · Solana" },
];
function CordyLogo() {
    return (_jsxs("svg", { viewBox: "0 0 512 512", role: "img", "aria-label": "Cordy Minikit", children: [_jsxs("defs", { children: [_jsxs("linearGradient", { id: "cordy-logo-gradient", x1: "140", y1: "140", x2: "350", y2: "380", gradientUnits: "userSpaceOnUse", children: [_jsx("stop", { offset: "0", stopColor: "#F2F4F8" }), _jsx("stop", { offset: "1", stopColor: "#AEBBD6" })] }), _jsxs("linearGradient", { id: "cordy-star-gradient", x1: "307", y1: "218", x2: "383", y2: "294", gradientUnits: "userSpaceOnUse", children: [_jsx("stop", { offset: "0", stopColor: "#4F8CFF" }), _jsx("stop", { offset: "1", stopColor: "#5CE1E6" })] })] }), _jsx("rect", { width: "512", height: "512", rx: "112", fill: "#111214" }), _jsx("path", { d: "M355.6 172.4 A130 130 0 1 0 355.6 339.6 A105 105 0 1 1 355.6 172.4 Z", fill: "url(#cordy-logo-gradient)" }), _jsx("path", { d: "M345 218 Q345 256 383 256 Q345 256 345 294 Q345 256 307 256 Q345 256 345 218 Z", fill: "url(#cordy-star-gradient)" })] }));
}
export default function UI_Comp() {
    const { openModal, closeModal, consSession, consPath, navigate, setSignedResult, authError, setAuthError } = useWalletModal();
    const { stellarWallet, setStellarWallet } = useStellarWallet();
    const { wallets: solanaWallets, connected: solanaConnected, address: solanaAddress, disconnect: disconnectSolanaWallet, signIn: solanaSignIn } = useSolanaWallet();
    const phantomWallet = solanaWallets.find((wallet) => wallet.name.toLowerCase().includes("phantom"));
    const { isConnected, address, chain } = useAccount();
    const { connectAsync, connectors } = useConnect();
    const { signMessageAsync } = useSignMessage();
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState();
    const [balance, setBalance] = useState("");
    const [symbol, setSymbol] = useState("");
    const [solanaBalance, setSolanaBalance] = useState("");
    const [solanaBalanceError, setSolanaBalanceError] = useState();
    const [stellarLoading, setStellarLoading] = useState(false);
    const [stellarError, setStellarError] = useState();
    const [selectedRoute, setSelectedRoute] = useState(null);
    const { disconnectEVM, disconnectStellar, disconnectAll } = useDisconnectWallets();
    const signingAttempt = useRef(null);
    const signingAttemptGeneration = useRef(0);
    const walletResetInProgress = useRef(false);
    const mobileAutoSignInAddress = useRef(null);
    const mobileSep10AttemptAddress = useRef(null);
    const walletConnectAttempt = useRef(null);
    const [walletConnectUri, setWalletConnectUri] = useState();
    const [walletConnectStatus, setWalletConnectStatus] = useState("idle");
    const [walletConnectError, setWalletConnectError] = useState();
    const evmEnabled = isCordyWalletEnabled("evm");
    const stellarEnabled = isCordyWalletEnabled("stellar");
    const solanaEnabled = isCordyWalletEnabled("solana");
    const walletTheme = getCordyRuntimeConfig()?.walletTheme ?? "theme-1";
    const enabledWalletRoutes = walletRoutes.flatMap((route) => {
        if (route.id === "evm")
            return evmEnabled ? [route] : [];
        if (!stellarEnabled && !solanaEnabled)
            return [];
        if (stellarEnabled && solanaEnabled)
            return [route];
        return [{
                ...route,
                title: stellarEnabled ? "Stellar wallets" : "Solana wallets",
                subtitle: stellarEnabled ? "Connect Stellar with Varial" : "Connect a Solana wallet",
                hint: stellarEnabled ? "Stellar" : "Solana",
            }];
    });
    const themeTwo = walletTheme === "theme-2";
    const activeRoute = selectedRoute ?? (themeTwo ? enabledWalletRoutes[0]?.id ?? null : null);
    const mobilePairing = useMobileWalletPairing(!themeTwo && activeRoute === "non-evm" && stellarEnabled && !loading && !stellarLoading);
    const activeWalletKey = typeof window !== "undefined" ? window.localStorage.getItem(ACTIVE_WALLET_SESSION_KEY) : null;
    const mobileStellarConnected = stellarEnabled && mobilePairing.state === "paired" && Boolean(mobilePairing.address);
    const isSolana = solanaConnected && (activeWalletKey === "solana" || (!isConnected && !stellarWallet.address));
    const isMobileStellar = mobileStellarConnected && !isSolana;
    const isStellar = !isSolana && (Boolean(stellarWallet.address) && (activeWalletKey === "stellar" || (!isConnected && !solanaConnected)) || isMobileStellar);
    useEffect(() => {
        if (themeTwo || activeRoute !== "non-evm" || mobilePairing.state !== "paired" || !mobilePairing.address) {
            mobileAutoSignInAddress.current = null;
            mobileSep10AttemptAddress.current = null;
            return;
        }
        window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "stellar");
        if (mobileAutoSignInAddress.current === mobilePairing.address)
            return;
        mobileAutoSignInAddress.current = mobilePairing.address;
        if (!consSession)
            openModal({ consSession: true, navigate });
    }, [activeRoute, consSession, mobilePairing.address, mobilePairing.state, navigate, openModal, themeTwo]);
    useEffect(() => {
        if (themeTwo || activeRoute !== "non-evm" || mobilePairing.state !== "error")
            return;
        window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
        setSelectedRoute(null);
        openModal({ consSession: false, navigate });
        setAuthError(mobilePairing.error || "Varial mobile pairing failed.");
    }, [activeRoute, mobilePairing.error, mobilePairing.state, navigate, openModal, setAuthError, themeTwo]);
    const stopWalletConnect = () => {
        const attempt = walletConnectAttempt.current;
        if (!attempt)
            return;
        attempt.cancelled = true;
        walletConnectAttempt.current = null;
        attempt.connector.emitter.off("message", attempt.onMessage);
        setWalletConnectUri(undefined);
        setWalletConnectStatus("cancelled");
        setWalletConnectError(undefined);
        void attempt.connector.disconnect().catch(() => undefined);
    };
    const startWalletConnect = () => {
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
                    setWalletConnectUri(message.data);
                    setWalletConnectStatus("waiting");
                }
            },
        };
        walletConnectAttempt.current = attempt;
        connector.emitter.on("message", attempt.onMessage);
        console.log("[evm] WalletConnect connect requested; wagmi initializes its Core here if needed");
        void connectAsync({ connector }).then(() => {
            connector.emitter.off("message", attempt.onMessage);
            if (attempt.cancelled)
                return;
            if (walletConnectAttempt.current === attempt)
                walletConnectAttempt.current = null;
            window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "evm");
            setWalletConnectUri(undefined);
            setWalletConnectStatus("idle");
        }).catch((error) => {
            connector.emitter.off("message", attempt.onMessage);
            if (attempt.cancelled)
                return;
            if (walletConnectAttempt.current === attempt)
                walletConnectAttempt.current = null;
            setWalletConnectUri(undefined);
            setWalletConnectStatus("error");
            setWalletConnectError(error instanceof Error ? error.message : "WalletConnect pairing failed.");
        });
    };
    const prepareFreshWalletConnection = async () => {
        if (walletResetInProgress.current)
            throw new Error("Wallet reset is already in progress.");
        walletResetInProgress.current = true;
        stopWalletConnect();
        try {
            if (!(await disconnectAll(false))) {
                throw new Error("Could not disconnect all existing wallets. Please disconnect them in their wallet apps, then try again.");
            }
        }
        finally {
            walletResetInProgress.current = false;
        }
    };
    const selectWalletRoute = async (route) => {
        setErrorMsg(undefined);
        setStellarError(undefined);
        try {
            await prepareFreshWalletConnection();
            setSelectedRoute(route);
            if (route === "evm" && !themeTwo)
                startWalletConnect();
        }
        catch (error) {
            setErrorMsg(error instanceof Error ? error.message : "Could not reset the existing wallet connections.");
        }
    };
    useEffect(() => () => {
        const attempt = walletConnectAttempt.current;
        if (!attempt)
            return;
        attempt.cancelled = true;
        attempt.connector.emitter.off("message", attempt.onMessage);
        void attempt.connector.disconnect().catch(() => undefined);
        walletConnectAttempt.current = null;
    }, []);
    useEffect(() => {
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
        setAuthError(undefined);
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
                    closeModal();
                    if (navigate)
                        router.replace(navigate);
                    return;
                }
                throw new Error(typeof verifyBody?.message === "string" ? verifyBody.message : "Signature verification failed.");
            }
            catch (error) {
                if (!isAttemptCurrent())
                    return;
                const message = error instanceof Error ? error.message : "Authentication signing failed.";
                const stellarAttempt = attemptKey.startsWith("stellar:");
                const solanaAttempt = attemptKey.startsWith("solana:");
                if (stellarAttempt && stellarQrPreferred) {
                    await disconnectPairedStellarMobileWallet().catch(() => undefined);
                    const finalMessage = message.toLowerCase().includes("reject") || message.toLowerCase().includes("denied")
                        ? "You rejected the SEP-10 signature. The Varial wallet was disconnected."
                        : `Could not complete Stellar QR sign-in: ${message}`;
                    window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
                    setSelectedRoute(null);
                    openModal({ consSession: false, navigate });
                    setAuthError(finalMessage);
                    signingAttempt.current = null;
                    return;
                }
                if (stellarAttempt)
                    await disconnectStellar();
                else if (solanaAttempt)
                    await disconnectSolanaWallet();
                else
                    await disconnectEVM();
                openModal({ consSession: true, navigate });
                setAuthError(message.toLowerCase().includes("reject") || message.toLowerCase().includes("denied")
                    ? "You rejected the signature request. The wallet was disconnected."
                    : `Could not complete wallet signing: ${message}`);
                signingAttempt.current = null;
            }
        })();
    }, [address, chain, closeModal, consPath, consSession, disconnectEVM, disconnectStellar, disconnectSolanaWallet, evmEnabled, isConnected, mobilePairing.address, mobilePairing.signStellarChallenge, mobilePairing.state, navigate, openModal, router, selectedRoute, setAuthError, setSignedResult, signMessageAsync, solanaAddress, solanaConnected, solanaEnabled, solanaSignIn, stellarEnabled, stellarWallet.address, stellarWallet.network]);
    useEffect(() => {
        if (!consSession && evmEnabled && isConnected && address)
            void Get_Balance();
    }, [evmEnabled, isConnected, address, consSession]);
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
                setSolanaBalanceError(result.error || "Could not load the Solana balance.");
                return;
            }
            setSolanaBalance(result.balance ?? "0");
        });
        return () => { active = false; };
    }, [consSession, isSolana, solanaAddress]);
    const Get_Balance = async () => {
        if (!address)
            return;
        const result = await getTokenBalance(address);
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
    const footer = _jsxs("a", { className: UI_Comp__css.footer_link, href: links.NPM_Pack_links, target: "_blank", rel: "noreferrer", children: ["Cordy Minikit ", _jsx("span", { "aria-hidden": "true", children: "\u00B7" }), " v", pkg.version] });
    if ((evmEnabled && isConnected && address) || (stellarEnabled && stellarWallet.address) || mobileStellarConnected || (solanaEnabled && solanaConnected)) {
        const connectedAddress = isSolana ? solanaAddress : isMobileStellar ? mobilePairing.address : isStellar ? stellarWallet.address : address;
        const stellarNetworkValue = isMobileStellar ? getCordyRuntimeConfig()?.stellarNetwork?.networkPassphrase : stellarWallet.network;
        const stellarNetworkLabel = !stellarNetworkValue ? "Stellar" : String(stellarNetworkValue).toLowerCase().includes("test") ? "TESTNET" : "PUBLIC";
        const connectedNetwork = isSolana ? `Solana ${getCordyRuntimeConfig()?.solanaNetwork?.cluster ?? "mainnet"}` : isStellar ? stellarNetworkLabel : chain?.name || "Network unavailable";
        const connectedBalance = isSolana ? solanaBalance ? `${solanaBalance} SOL` : solanaBalanceError ? "Balance unavailable" : "Loading balance…" : isStellar
            ? stellarWallet.balance ? `${stellarWallet.balance} XLM` : "Loading balance…"
            : balance ? `${Number(balance).toFixed(4)} ${symbol}` : "Loading balance…";
        return (_jsx("div", { className: UI_Comp__css.container, "data-cordy-wallet-theme": walletTheme, children: _jsxs("section", { className: UI_Comp__css.connector, role: "dialog", "aria-modal": "true", "aria-labelledby": "wallet-modal-title", children: [_jsxs("header", { className: UI_Comp__css.modal_header, children: [_jsx("div", { className: UI_Comp__css.brand_mark, children: _jsx(CordyLogo, {}) }), _jsxs("div", { children: [_jsx("p", { className: UI_Comp__css.eyebrow, children: "CORDY MINIKIT" }), _jsx("h2", { id: "wallet-modal-title", children: "Wallet connected" })] }), walletTheme === "theme-2" && _jsxs("span", { className: UI_Comp__css.theme_version, children: ["v", pkg.version] }), _jsx("button", { className: UI_Comp__css.close_button, type: "button", onClick: closeModal, "aria-label": "Close wallet dialog", children: "\u00D7" })] }), _jsxs("div", { className: UI_Comp__css.connected_card, children: [_jsxs("div", { className: UI_Comp__css.connected_heading, children: [_jsx("span", { className: UI_Comp__css.connected_dot }), " ", isSolana ? "Solana wallet" : isStellar ? "Stellar wallet" : "EVM wallet", _jsx("span", { className: UI_Comp__css.network_badge, children: connectedNetwork })] }), !consSession && _jsxs(_Fragment, { children: [_jsx("div", { className: UI_Comp__css.balance_value, children: connectedBalance }), _jsx("p", { className: UI_Comp__css.muted, children: isSolana || isStellar ? "Native balance" : "Token balance" })] }), _jsxs("div", { className: UI_Comp__css.address_row, children: [_jsx("span", { children: "Address" }), _jsx("code", { title: connectedAddress || "", children: truncateAddress(connectedAddress, 12, 8) })] }), authError && _jsx("p", { className: UI_Comp__css.error_message, role: "status", children: authError }), isStellar && stellarError && _jsx("p", { className: UI_Comp__css.error_message, role: "alert", children: stellarError }), isSolana && solanaBalanceError && _jsx("p", { className: UI_Comp__css.error_message, role: "alert", children: solanaBalanceError })] }), consSession && !authError && _jsx("p", { className: UI_Comp__css.loading_notice, role: "status", children: "Check your wallet and approve the sign-in request to confirm ownership. This signs a message only; it does not send a transaction." }), _jsx("button", { className: UI_Comp__css.disconnect_button, type: "button", onClick: async () => { if (isSolana) {
                            await disconnectSolanaWallet();
                            window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
                        }
                        else if (isMobileStellar) {
                            await disconnectPairedStellarMobileWallet().catch(() => undefined);
                            window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
                            setSelectedRoute(null);
                            closeModal();
                        }
                        else if (isStellar)
                            await disconnectStellar();
                        else
                            await disconnectEVM(); }, children: "Disconnect wallet" }), footer] }) }));
    }
    const selectedWalletRoute = enabledWalletRoutes.find((route) => route.id === activeRoute);
    return (_jsx("div", { className: UI_Comp__css.container, "data-cordy-wallet-theme": walletTheme, children: _jsxs("section", { className: `${UI_Comp__css.connector} ${!themeTwo && activeRoute === "evm" ? UI_Comp__css.evm_connector : !themeTwo && activeRoute === "non-evm" ? UI_Comp__css.non_evm_connector : ""}`, role: "dialog", "aria-modal": "true", "aria-labelledby": "wallet-modal-title", "aria-describedby": "wallet-modal-description", children: [_jsxs("header", { className: UI_Comp__css.modal_header, children: [_jsxs("div", { className: UI_Comp__css.header_identity, children: [_jsx("div", { className: UI_Comp__css.brand_mark, children: _jsx(CordyLogo, {}) }), _jsxs("div", { children: [_jsxs("p", { className: UI_Comp__css.eyebrow, children: ["CORDY MINIKIT ", _jsx("span", { children: "\u00B7" }), " WALLET ACCESS"] }), _jsx("h2", { id: "wallet-modal-title", children: selectedWalletRoute?.title || "Choose a wallet" })] }), themeTwo && _jsxs("span", { className: UI_Comp__css.theme_version, children: ["v", pkg.version] })] }), themeTwo && enabledWalletRoutes.length > 0 && _jsx("nav", { className: UI_Comp__css.theme_nav, role: "tablist", "aria-label": "Wallet family", children: enabledWalletRoutes.map((route) => _jsx("button", { type: "button", role: "tab", "aria-selected": activeRoute === route.id, "aria-controls": "wallet-family-options", className: UI_Comp__css.theme_tab, onClick: () => { setSelectedRoute(route.id); setErrorMsg(undefined); setStellarError(undefined); }, children: route.id === "evm" ? "EVM" : "Non-EVM" }, route.id)) }), _jsx("button", { className: UI_Comp__css.close_button, type: "button", onClick: () => { stopWalletConnect(); closeModal(); }, "aria-label": "Close wallet dialog", children: "\u00D7" })] }), _jsx("p", { id: "wallet-modal-description", className: UI_Comp__css.modal_description, children: selectedWalletRoute ? (themeTwo ? "Choose a wallet to connect." : selectedWalletRoute.subtitle) : "Select a wallet network group." }), (loading || stellarLoading) && _jsxs("div", { className: UI_Comp__css.loading_notice, role: "status", children: [_jsx("span", { className: UI_Comp__css.spinner }), " Waiting for wallet approval\u2026"] }), !themeTwo && !activeRoute ? (_jsx("div", { className: UI_Comp__css.wallet_choices, role: "group", "aria-label": "Wallet connection options", children: enabledWalletRoutes.length === 0 ? _jsx("p", { className: UI_Comp__css.panel_note, children: "No wallet families are enabled. Enable EVM, Stellar, or Solana in the Cordy wallet configuration." }) : enabledWalletRoutes.map((route) => (_jsxs("button", { type: "button", className: UI_Comp__css.wallet_choice, onClick: () => { void selectWalletRoute(route.id); }, children: [_jsx("span", { className: `${UI_Comp__css.choice_icon} ${route.id === "non-evm" ? UI_Comp__css.stellar_choice_icon : ""}`, "aria-hidden": "true", children: route.icon }), _jsxs("span", { className: UI_Comp__css.choice_copy, children: [_jsx("span", { className: UI_Comp__css.choice_title, children: route.title }), _jsx("span", { className: UI_Comp__css.choice_subtitle, children: route.subtitle })] }), _jsx("span", { className: UI_Comp__css.choice_hint, children: route.hint }), _jsx("svg", { className: UI_Comp__css.choice_chevron, "aria-hidden": "true", viewBox: "0 0 16 16", fill: "none", children: _jsx("path", { d: "m6 3 5 5-5 5", stroke: "currentColor", strokeWidth: "1.5", strokeLinecap: "round", strokeLinejoin: "round" }) })] }, route.id))) })) : activeRoute ? (_jsxs(_Fragment, { children: [!themeTwo && _jsxs("button", { type: "button", className: UI_Comp__css.back_button, onClick: () => { stopWalletConnect(); setSelectedRoute(null); setErrorMsg(undefined); setStellarError(undefined); }, children: [_jsx("svg", { "aria-hidden": "true", viewBox: "0 0 16 16", fill: "none", children: _jsx("path", { d: "M10 3 5 8l5 5M5 8h8", stroke: "currentColor", strokeWidth: "1.5", strokeLinecap: "round", strokeLinejoin: "round" }) }), "All connection options"] }), _jsxs("div", { className: !themeTwo && activeRoute === "evm" ? UI_Comp__css.evm_wallet_layout : !themeTwo && activeRoute === "non-evm" ? UI_Comp__css.non_evm_wallet_layout : undefined, children: [_jsx("div", { className: UI_Comp__css.wallet_panel, id: "wallet-family-options", role: themeTwo ? "tabpanel" : undefined, children: activeRoute === "evm" ? _jsxs(_Fragment, { children: [_jsx("p", { className: UI_Comp__css.panel_label, children: "AVAILABLE WALLETS" }), _jsxs("div", { className: UI_Comp__css.wallet_options, children: [_jsx(WalletButton, { connectorGroup: "browser", disabled: loading, onBeforeConnect: prepareFreshWalletConnection, onStatusChange: ({ isPending, error }) => { setLoading(isPending); setErrorMsg(error); } }), themeTwo && _jsx(WalletButton, { connectorGroup: "walletconnect", disabled: loading, onBeforeConnect: prepareFreshWalletConnection, onStatusChange: ({ isPending, error }) => { setLoading(isPending); setErrorMsg(error); } })] }), _jsx("p", { className: UI_Comp__css.panel_note, children: "Choose a browser wallet, or scan the WalletConnect QR code." })] }) : _jsxs(_Fragment, { children: [stellarEnabled && _jsxs("section", { className: UI_Comp__css.wallet_group, children: [_jsx("p", { className: UI_Comp__css.panel_label, children: "STELLAR WALLETS" }), _jsx("div", { className: UI_Comp__css.wallet_options, children: _jsx(StellarWalletButton, { disabled: loading || stellarLoading, onBeforeConnect: prepareFreshWalletConnection, onConnect: (accountId) => {
                                                                window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "stellar");
                                                                window.localStorage.setItem("cordy_minikit_stellar_wallet_source", "extension");
                                                                setStellarWallet((current) => ({ ...current, address: accountId }));
                                                                if (!consSession)
                                                                    void handleLoadStellarBalance(accountId);
                                                            }, onStatusChange: ({ isPending, error, address: accountId, network }) => {
                                                                setStellarLoading(isPending);
                                                                setStellarError(error);
                                                                if (accountId) {
                                                                    window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "stellar");
                                                                    window.localStorage.setItem("cordy_minikit_stellar_wallet_source", "extension");
                                                                    setStellarWallet((current) => ({ ...current, address: accountId }));
                                                                    if (!consSession)
                                                                        void handleLoadStellarBalance(accountId);
                                                                }
                                                                if (network)
                                                                    setStellarWallet((current) => ({ ...current, network }));
                                                            } }) }), _jsx("p", { className: UI_Comp__css.panel_note, children: "Connect with the Varial browser extension." })] }), solanaEnabled && _jsxs("section", { className: UI_Comp__css.wallet_group, children: [_jsx("p", { className: UI_Comp__css.panel_label, children: "SOLANA WALLETS" }), _jsxs("div", { className: UI_Comp__css.wallet_options, children: [phantomWallet
                                                                ? _jsx(SolanaWalletButton, { wallet: phantomWallet, disabled: loading || stellarLoading, onBeforeConnect: prepareFreshWalletConnection, onStatusChange: ({ isPending, error }) => { setLoading(isPending); setErrorMsg(error); } })
                                                                : _jsxs("a", { className: UI_Comp__css.wallet_install_link, href: links.Phantom_Download, target: "_blank", rel: "noreferrer", children: [_jsx("img", { src: Images.Phantom, alt: "", "aria-hidden": "true", width: 18, height: 18 }), "Phantom ", _jsx("span", { className: UI_Comp__css.choice_hint, children: "Solana" })] }), solanaWallets.filter((wallet) => !wallet.name.toLowerCase().includes("phantom")).map((wallet) => _jsx(SolanaWalletButton, { wallet: wallet, disabled: loading || stellarLoading, onBeforeConnect: prepareFreshWalletConnection, onStatusChange: ({ isPending, error }) => { setLoading(isPending); setErrorMsg(error); } }, wallet.name))] }), _jsx("p", { className: UI_Comp__css.panel_note, children: !themeTwo ? "On iPhone, open Cordy in Phantom’s in-app browser to connect and sign in." : "Solana sign-in uses a free message signature; it does not submit a transaction." })] })] }) }), !themeTwo && activeRoute === "evm" && _jsxs("aside", { className: UI_Comp__css.walletconnect_panel, "aria-label": "WalletConnect pairing", "aria-live": "polite", children: [_jsxs("div", { className: UI_Comp__css.mobile_pairing_identity, children: [_jsx("img", { className: UI_Comp__css.mobile_pairing_mark, src: Images.WalletConnect, alt: "WalletConnect" }), _jsxs("div", { children: [_jsx("strong", { children: "WalletConnect" }), _jsx("span", { children: walletConnectStatus === "error" ? "Pairing unavailable" : "Scan to connect from your phone" })] })] }), _jsxs("div", { className: UI_Comp__css.mobile_qr_preview, "aria-label": "WalletConnect pairing QR code", children: [walletConnectUri ? _jsx(QRCodeSVG, { value: walletConnectUri, size: 320, level: "M", marginSize: 2, bgColor: "#ffffff", fgColor: "#010409", className: UI_Comp__css.mobile_pairing_qr, "aria-label": "WalletConnect pairing QR code" }) : _jsx("div", { className: UI_Comp__css.mobile_pairing_qr_placeholder, children: walletConnectStatus === "error" ? "QR unavailable" : "" }), walletConnectStatus === "starting" && _jsxs("div", { className: UI_Comp__css.mobile_pairing_overlay, role: "status", "aria-label": "Preparing WalletConnect pairing", children: [_jsx("span", { className: UI_Comp__css.spinner }), _jsx("small", { children: "Preparing secure pairing\u2026" })] }), (walletConnectStatus === "error" || walletConnectStatus === "cancelled") && _jsx("button", { type: "button", className: UI_Comp__css.walletconnect_retry, onClick: startWalletConnect, "aria-label": "Retry WalletConnect pairing", title: walletConnectError || "Retry pairing", children: _jsx("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", children: _jsx("path", { d: "M20 7v5h-5M4.9 9A7.5 7.5 0 0 1 18 6l2 2M4 17v-5h5m10.1 3A7.5 7.5 0 0 1 6 18l-2-2" }) }) })] }), _jsx("p", { className: UI_Comp__css.mobile_pairing_note, children: walletConnectStatus === "error" ? walletConnectError : walletConnectStatus === "cancelled" ? "Pairing cancelled." : walletConnectStatus === "waiting" ? "Scan with a compatible wallet, then approve the connection." : "Preparing a WalletConnect pairing QR." })] }), !themeTwo && activeRoute === "non-evm" && stellarEnabled && _jsxs("aside", { className: UI_Comp__css.mobile_pairing_panel, "aria-label": "Stellar mobile pairing", children: [_jsxs("div", { className: UI_Comp__css.mobile_pairing_identity, children: [_jsx("img", { className: UI_Comp__css.mobile_pairing_mark, src: Images.Varial, alt: "", "aria-hidden": "true" }), _jsxs("div", { children: [_jsx("strong", { children: "Varial Mobile" }), _jsx("span", { children: mobilePairing.state === "paired" ? "Wallet paired" : "Scan to connect from your phone" })] })] }), _jsxs("div", { className: UI_Comp__css.mobile_qr_preview, "aria-label": "Stellar mobile wallet pairing QR code", children: [mobilePairing.pairingUri ? _jsx(QRCodeSVG, { value: mobilePairing.pairingUri, size: 320, level: "M", marginSize: 2, bgColor: "#ffffff", fgColor: "#010409", className: UI_Comp__css.mobile_pairing_qr, "aria-label": "Stellar pairing QR code" }) : mobilePairing.qrImage ? _jsx("img", { src: mobilePairing.qrImage, alt: "Stellar pairing QR code", className: UI_Comp__css.mobile_pairing_qr }) : _jsx("div", { className: `${UI_Comp__css.mobile_pairing_qr_placeholder} ${mobilePairing.state === "paired" ? UI_Comp__css.mobile_pairing_qr_paired : ""}`, children: mobilePairing.state === "error" ? "QR unavailable" : mobilePairing.state === "paired" ? "Address shared" : "" }), mobilePairing.state === "starting" && _jsxs("div", { className: UI_Comp__css.mobile_pairing_overlay, role: "status", "aria-label": "Preparing wallet pairing", children: [_jsx("span", { className: UI_Comp__css.spinner }), _jsx("small", { children: "Preparing secure pairing\u2026" })] }), mobilePairing.state === "paired" && _jsxs("div", { className: `${UI_Comp__css.mobile_pairing_overlay} ${UI_Comp__css.mobile_pairing_success}`, role: "status", children: [_jsx("span", { "aria-hidden": "true", children: "\u2713" }), _jsxs("small", { children: [mobilePairing.address?.slice(0, 6), "\u2026", mobilePairing.address?.slice(-5)] })] })] }), _jsx("p", { className: UI_Comp__css.mobile_pairing_note, children: mobilePairing.state === "error" ? mobilePairing.error : mobilePairing.state === "paired" ? "Wallet paired. Approve the SEP-10 sign-in request on Varial Mobile." : mobilePairing.state === "waiting" ? "QR ready. Scan with Varial Mobile; Cordy will then request SEP-10 sign-in." : "Preparing a Varial Mobile pairing QR." })] })] })] })) : _jsx("p", { className: UI_Comp__css.panel_note, children: "No wallet families are enabled. Enable EVM, Stellar, or Solana in the Cordy wallet configuration." }), (errorMsg || stellarError || authError) && _jsx("div", { className: UI_Comp__css.error_message, role: "alert", children: errorMsg || stellarError || authError }), _jsxs("div", { className: UI_Comp__css.modal_footer, children: [_jsx("span", { children: "Connecting only shares your public wallet address." }), footer] })] }) }));
}
