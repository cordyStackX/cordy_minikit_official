"use client";

import { UI_Comp__css } from "../css";
import { WalletButton, getTokenBalance, StellarWalletButton, SolanaWalletButton, signInWithSolana, loadStellarBalance, useDisconnectWallets } from "../controllers";
import { useWalletModal, useStellarWallet } from "../wagmi__providers";
import { useAccount, useConnect, useConfig } from "wagmi";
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
import type { Connector } from "wagmi";
import { isEvmEnvironmentConfigured } from "../config/walletConfig";
import pkg from "../package.json";
import links from "../config/links.json";
import Images from "../config/Image.json";
const ACTIVE_WALLET_SESSION_KEY = "cordy_minikit_active_wallet_session";

type WalletRoute = "evm" | "non-evm";
type WalletConnectAttempt = {
  connector: Connector;
  cancelled: boolean;
  onMessage: (message: { type: string; data?: unknown }) => void;
};

const walletRoutes: { id: WalletRoute; title: string; subtitle: string; icon: string; hint: string }[] = [
  { id: "evm", title: "EVM wallets", subtitle: "Connect a browser wallet or use WalletConnect on mobile", icon: "E", hint: "Browser · Mobile" },
  { id: "non-evm", title: "Non-EVM wallets", subtitle: "Connect Stellar with Varial or a Solana wallet", icon: "✦", hint: "Stellar · Solana" },
];

function CordyLogo() {
  return (
    <svg viewBox="0 0 512 512" role="img" aria-label="Cordy Minikit">
      <defs>
        <linearGradient id="cordy-logo-gradient" x1="140" y1="140" x2="350" y2="380" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#F2F4F8" />
          <stop offset="1" stopColor="#AEBBD6" />
        </linearGradient>
        <linearGradient id="cordy-star-gradient" x1="307" y1="218" x2="383" y2="294" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#4F8CFF" />
          <stop offset="1" stopColor="#5CE1E6" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="#111214" />
      <path d="M355.6 172.4 A130 130 0 1 0 355.6 339.6 A105 105 0 1 1 355.6 172.4 Z" fill="url(#cordy-logo-gradient)" />
      <path d="M345 218 Q345 256 383 256 Q345 256 345 294 Q345 256 307 256 Q345 256 345 218 Z" fill="url(#cordy-star-gradient)" />
    </svg>
  );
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
  const [errorMsg, setErrorMsg] = useState<string | undefined>();
  const [balance, setBalance] = useState("");
  const [symbol, setSymbol] = useState("");
  const [solanaBalance, setSolanaBalance] = useState("");
  const [solanaBalanceError, setSolanaBalanceError] = useState<string | undefined>();
  const [stellarLoading, setStellarLoading] = useState(false);
  const [stellarError, setStellarError] = useState<string | undefined>();
  const [selectedRoute, setSelectedRoute] = useState<WalletRoute | null>(null);
  const { disconnectEVM, disconnectStellar, disconnectAll } = useDisconnectWallets();
  const signingAttempt = useRef<string | null>(null);
  const signingAttemptGeneration = useRef(0);
  const walletResetInProgress = useRef(false);
  const mobileAutoSignInAddress = useRef<string | null>(null);
  const mobileSep10AttemptAddress = useRef<string | null>(null);
  const walletConnectAttempt = useRef<WalletConnectAttempt | null>(null);
  const [walletConnectUri, setWalletConnectUri] = useState<string | undefined>();
  const [walletConnectStatus, setWalletConnectStatus] = useState<"idle" | "starting" | "waiting" | "error" | "cancelled">("idle");
  const [walletConnectError, setWalletConnectError] = useState<string | undefined>();
  const evmEnabled = isCordyWalletEnabled("evm");
  const stellarEnabled = isCordyWalletEnabled("stellar");
  const solanaEnabled = isCordyWalletEnabled("solana");
  const walletTheme = getCordyRuntimeConfig()?.walletTheme ?? "theme-1";
  const enabledWalletRoutes = walletRoutes.flatMap((route) => {
    if (route.id === "evm") return evmEnabled ? [route] : [];
    if (!stellarEnabled && !solanaEnabled) return [];
    if (stellarEnabled && solanaEnabled) return [route];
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
    if (mobileAutoSignInAddress.current === mobilePairing.address) return;
    mobileAutoSignInAddress.current = mobilePairing.address;
    if (!consSession) openModal({ consSession: true, navigate });
  }, [activeRoute, consSession, mobilePairing.address, mobilePairing.state, navigate, openModal, themeTwo]);

  useEffect(() => {
    if (themeTwo || activeRoute !== "non-evm" || mobilePairing.state !== "error") return;
    window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
    setSelectedRoute(null);
    openModal({ consSession: false, navigate });
    setAuthError(mobilePairing.error || "Varial mobile pairing failed.");
  }, [activeRoute, mobilePairing.error, mobilePairing.state, navigate, openModal, setAuthError, themeTwo]);

  const stopWalletConnect = () => {
    const attempt = walletConnectAttempt.current;
    if (!attempt) return;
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
    const attempt: WalletConnectAttempt = {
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
      if (attempt.cancelled) return;
      if (walletConnectAttempt.current === attempt) walletConnectAttempt.current = null;
      window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "evm");
      setWalletConnectUri(undefined);
      setWalletConnectStatus("idle");
    }).catch((error) => {
      connector.emitter.off("message", attempt.onMessage);
      if (attempt.cancelled) return;
      if (walletConnectAttempt.current === attempt) walletConnectAttempt.current = null;
      setWalletConnectUri(undefined);
      setWalletConnectStatus("error");
      setWalletConnectError(error instanceof Error ? error.message : "WalletConnect pairing failed.");
    });
  };

  const prepareFreshWalletConnection = async () => {
    if (walletResetInProgress.current) throw new Error("Wallet reset is already in progress.");
    walletResetInProgress.current = true;
    stopWalletConnect();
    try {
      if (!(await disconnectAll(false))) {
        throw new Error("Could not disconnect all existing wallets. Please disconnect them in their wallet apps, then try again.");
      }
    } finally {
      walletResetInProgress.current = false;
    }
  };

  const selectWalletRoute = async (route: WalletRoute) => {
    setErrorMsg(undefined);
    setStellarError(undefined);
    try {
      await prepareFreshWalletConnection();
      setSelectedRoute(route);
      if (route === "evm" && !themeTwo) startWalletConnect();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Could not reset the existing wallet connections.");
    }
  };

  useEffect(() => () => {
    const attempt = walletConnectAttempt.current;
    if (!attempt) return;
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
    if (stellarPreferred && !stellarEnabled || solanaPreferred && !solanaEnabled || !stellarPreferred && !solanaPreferred && !evmEnabled) return;
    const stellarAddress = stellarQrPreferred ? mobilePairing.address : stellarWallet.address;
    const useStellar = stellarPreferred && Boolean(stellarAddress);
    const useSolana = solanaPreferred && solanaConnected && Boolean(solanaAddress);
    const evmAddress = address;
    const evmChain = chain;
    if ((!useStellar && !useSolana && (!isConnected || !evmAddress || !evmChain)) || (useStellar && !stellarQrPreferred && !stellarWallet.network)) return;
    const account = useStellar ? stellarAddress! : useSolana ? solanaAddress! : evmAddress!;
    const attemptKey = `${useStellar ? "stellar" : useSolana ? "solana" : "evm"}:${account}`;
    if (stellarQrPreferred && mobileSep10AttemptAddress.current === account) return;
    if (signingAttempt.current === attemptKey) return;
    if (stellarQrPreferred) mobileSep10AttemptAddress.current = account;
    signingAttempt.current = attemptKey;
    const attemptGeneration = ++signingAttemptGeneration.current;
    const isAttemptCurrent = () => signingAttemptGeneration.current === attemptGeneration && signingAttempt.current === attemptKey;
    setAuthError(undefined);

    void (async () => {
      try {
        let signedPayload;
        if (useSolana) {
          if (!solanaSignIn) throw new Error("This Solana wallet does not support Sign In With Solana.");
          const network = getCordyRuntimeConfig()?.solanaNetwork?.cluster ?? "mainnet";
          signedPayload = await signInWithSolana({ account, network, consPath, signIn: solanaSignIn });
          if (!isAttemptCurrent()) return;
        } else if (useStellar) {
          const configuredPassphrase = getCordyRuntimeConfig()?.stellarNetwork?.networkPassphrase;
          const detectedNetwork = stellarQrPreferred
            ? configuredPassphrase?.toLowerCase().includes("test") ? "testnet" : "public"
            : String(stellarWallet.network).toLowerCase();
          if (detectedNetwork !== "testnet" && detectedNetwork !== "public") {
            throw new Error("The Stellar wallet must be connected to Stellar Testnet or Public network.");
          }
          const networkName: "testnet" | "public" = detectedNetwork;
          const host = window.location.host;
          const challengeResponse = await fetch(`${consPath}/challenge`, {
            method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
            body: JSON.stringify({ chain: "stellar", account, network: networkName }),
          });
          if (!isAttemptCurrent()) return;
          const challenge = await challengeResponse.json();
          if (!isAttemptCurrent()) return;
          if (!challengeResponse.ok || challenge?.success !== true || challenge.chain !== "stellar") {
            throw new Error(typeof challenge?.message === "string" ? challenge.message : "Could not get Stellar authentication challenge.");
          }
          if (typeof challenge.transaction !== "string" || typeof challenge.network_passphrase !== "string" || typeof challenge.server_account !== "string" || typeof challenge.home_domain !== "string" || typeof challenge.web_auth_domain !== "string") {
            throw new Error("The server returned an incomplete Stellar challenge.");
          }
          if (!configuredPassphrase || challenge.network_passphrase !== configuredPassphrase) throw new Error("The SEP-10 challenge network does not match the configured Stellar network.");
          if (challenge.home_domain !== host || challenge.web_auth_domain !== host) throw new Error("The Stellar challenge domain does not match this app.");
          const parsed = WebAuth.readChallengeTx(challenge.transaction, challenge.server_account, challenge.network_passphrase, host, host);
          if (parsed.clientAccountID !== account) throw new Error("The Stellar challenge account does not match the connected wallet.");
          if (parsed.matchedHomeDomain !== host) throw new Error("The Stellar challenge home domain does not match this app.");
          let signedXdr: string;
          if (stellarQrPreferred) {
            signedXdr = await mobilePairing.signStellarChallenge(challenge.transaction, challenge.network_passphrase);
          } else {
            const result = await freighterSignTransaction(challenge.transaction, { networkPassphrase: challenge.network_passphrase, address: account });
            if (!isAttemptCurrent()) return;
            if (result.error) throw new Error(result.error.message || "The Stellar challenge could not be signed.");
            if (!result.signedTxXdr || result.signerAddress !== account) throw new Error("The Stellar wallet returned a signature for a different account.");
            signedXdr = result.signedTxXdr;
          }
          if (!isAttemptCurrent()) return;
          signedPayload = { chain: "stellar" as const, address: account, network: networkName, signedXdr };
        } else {
          const network: "testnet" | "public" = evmChain!.testnet ? "testnet" : "public";
          const challengeResponse = await fetch(`${consPath}/challenge`, {
            method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
            body: JSON.stringify({ chain: "evm", account, network }),
          });
          if (!isAttemptCurrent()) return;
          const challenge = await challengeResponse.json();
          if (!isAttemptCurrent()) return;
          if (!challengeResponse.ok || challenge?.success !== true || challenge.chain !== "evm" || typeof challenge.nonce !== "string") {
            throw new Error(typeof challenge?.message === "string" ? challenge.message : "Could not get EVM authentication challenge.");
          }
          const message = createSiweMessage({
            domain: window.location.host,
            address: evmAddress!,
            statement: "Sign in to Cordy Minikit.",
            uri: window.location.origin,
            version: "1",
            chainId: evmChain!.id,
            nonce: challenge.nonce,
            issuedAt: new Date(),
            expirationTime: new Date(Date.now() + 5 * 60 * 1000),
          });
          const signature = await signMessageAsync({ message });
          if (!isAttemptCurrent()) return;
          signedPayload = { chain: "evm" as const, address: evmAddress!, network, signature, message };
        }

        if (!isAttemptCurrent()) return;
        setSignedResult(signedPayload);
        const verifyResponse = await fetch(`${consPath}/verify`, {
          method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(signedPayload),
        });
        if (!isAttemptCurrent()) return;
        const verifyBody = await verifyResponse.json().catch(() => ({}));
        if (!isAttemptCurrent()) return;
        if (verifyResponse.ok && verifyBody?.success === true) {
          window.dispatchEvent(new Event("cordy:cons-session-authenticated"));
          closeModal();
          if (navigate) router.replace(navigate);
          return;
        }
        throw new Error(typeof verifyBody?.message === "string" ? verifyBody.message : "Signature verification failed.");
      } catch (error) {
        if (!isAttemptCurrent()) return;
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
        if (stellarAttempt) await disconnectStellar(); else if (solanaAttempt) await disconnectSolanaWallet(); else await disconnectEVM();
        openModal({ consSession: true, navigate });
        setAuthError(message.toLowerCase().includes("reject") || message.toLowerCase().includes("denied")
          ? "You rejected the signature request. The wallet was disconnected."
          : `Could not complete wallet signing: ${message}`);
        signingAttempt.current = null;
      }
    })();
  }, [address, chain, closeModal, consPath, consSession, disconnectEVM, disconnectStellar, disconnectSolanaWallet, evmEnabled, isConnected, mobilePairing.address, mobilePairing.signStellarChallenge, mobilePairing.state, navigate, openModal, router, selectedRoute, setAuthError, setSignedResult, signMessageAsync, solanaAddress, solanaConnected, solanaEnabled, solanaSignIn, stellarEnabled, stellarWallet.address, stellarWallet.network]);

  useEffect(() => {
    if (!consSession && evmEnabled && isConnected && address) void Get_Balance();
  }, [evmEnabled, isConnected, address, consSession]);

  useEffect(() => {
    if (!consSession && stellarEnabled && stellarWallet.address) void loadStellarBalance(stellarWallet.address);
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
      if (!active) return;
      if (!result.success) {
        setSolanaBalanceError(result.error || "Could not load the Solana balance.");
        return;
      }
      setSolanaBalance(result.balance ?? "0");
    });
    return () => { active = false; };
  }, [consSession, isSolana, solanaAddress]);

  const Get_Balance = async () => {
    if (!address) return;
    const result = await getTokenBalance(address);
    setBalance(result.balance);
    setSymbol(result.symbol);
  };

  const handleLoadStellarBalance = async (accountId: string) => {
    setStellarError(undefined);
    try {
      const result = await loadStellarBalance(accountId);
      setStellarWallet((current) => ({ ...current, address: result.address, network: result.network, balance: result.balance }));
      window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "stellar");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load Stellar balance";
      console.error("Failed to load Stellar balance:", err);
      setStellarError(message);
      setStellarWallet((current) => ({ ...current, balance: "0" }));
    }
  };

  const truncateAddress = (value?: string | null, head = 8, tail = 4) => {
    if (!value) return "";
    if (value.length <= head + tail + 3) return value;
    return `${value.slice(0, head)}...${value.slice(-tail)}`;
  };

  const footer = <a className={UI_Comp__css.footer_link} href={links.NPM_Pack_links} target="_blank" rel="noreferrer">
    Cordy Minikit <span aria-hidden="true">·</span> v{pkg.version}
  </a>;

  if ((evmEnabled && isConnected && address) || (stellarEnabled && stellarWallet.address) || mobileStellarConnected || (solanaEnabled && solanaConnected)) {
    const connectedAddress = isSolana ? solanaAddress : isMobileStellar ? mobilePairing.address : isStellar ? stellarWallet.address : address;
    const stellarNetworkValue = isMobileStellar ? getCordyRuntimeConfig()?.stellarNetwork?.networkPassphrase : stellarWallet.network;
    const stellarNetworkLabel = !stellarNetworkValue ? "Stellar" : String(stellarNetworkValue).toLowerCase().includes("test") ? "TESTNET" : "PUBLIC";
    const connectedNetwork = isSolana ? `Solana ${getCordyRuntimeConfig()?.solanaNetwork?.cluster ?? "mainnet"}` : isStellar ? stellarNetworkLabel : chain?.name || "Network unavailable";
    const connectedBalance = isSolana ? solanaBalance ? `${solanaBalance} SOL` : solanaBalanceError ? "Balance unavailable" : "Loading balance…" : isStellar
      ? stellarWallet.balance ? `${stellarWallet.balance} XLM` : "Loading balance…"
      : balance ? `${Number(balance).toFixed(4)} ${symbol}` : "Loading balance…";

    return (
      <div className={UI_Comp__css.container} data-cordy-wallet-theme={walletTheme}>
        <section className={UI_Comp__css.connector} role="dialog" aria-modal="true" aria-labelledby="wallet-modal-title">
          <header className={UI_Comp__css.modal_header}>
            <div className={UI_Comp__css.brand_mark}><CordyLogo /></div>
            <div><p className={UI_Comp__css.eyebrow}>CORDY MINIKIT</p><h2 id="wallet-modal-title">Wallet connected</h2></div>
            {walletTheme === "theme-2" && <span className={UI_Comp__css.theme_version}>v{pkg.version}</span>}
            <button className={UI_Comp__css.close_button} type="button" onClick={closeModal} aria-label="Close wallet dialog">×</button>
          </header>
          <div className={UI_Comp__css.connected_card}>
            <div className={UI_Comp__css.connected_heading}><span className={UI_Comp__css.connected_dot} /> {isSolana ? "Solana wallet" : isStellar ? "Stellar wallet" : "EVM wallet"}<span className={UI_Comp__css.network_badge}>{connectedNetwork}</span></div>
            {!consSession && <>
              <div className={UI_Comp__css.balance_value}>{connectedBalance}</div>
              <p className={UI_Comp__css.muted}>{isSolana || isStellar ? "Native balance" : "Token balance"}</p>
            </>}
            <div className={UI_Comp__css.address_row}><span>Address</span><code title={connectedAddress || ""}>{truncateAddress(connectedAddress, 12, 8)}</code></div>
            {authError && <p className={UI_Comp__css.error_message} role="status">{authError}</p>}
            {isStellar && stellarError && <p className={UI_Comp__css.error_message} role="alert">{stellarError}</p>}
            {isSolana && solanaBalanceError && <p className={UI_Comp__css.error_message} role="alert">{solanaBalanceError}</p>}
          </div>
          {consSession && !authError && <p className={UI_Comp__css.loading_notice} role="status">Check your wallet and approve the sign-in request to confirm ownership. This signs a message only; it does not send a transaction.</p>}
          <button className={UI_Comp__css.disconnect_button} type="button" onClick={async () => { if (isSolana) { await disconnectSolanaWallet(); window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY); } else if (isMobileStellar) { await disconnectPairedStellarMobileWallet().catch(() => undefined); window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY); setSelectedRoute(null); closeModal(); } else if (isStellar) await disconnectStellar(); else await disconnectEVM(); }}>Disconnect wallet</button>
          {footer}
        </section>
      </div>
    );
  }

  const selectedWalletRoute = enabledWalletRoutes.find((route) => route.id === activeRoute);

  return (
    <div className={UI_Comp__css.container} data-cordy-wallet-theme={walletTheme}>
      <section className={`${UI_Comp__css.connector} ${!themeTwo && activeRoute === "evm" ? UI_Comp__css.evm_connector : !themeTwo && activeRoute === "non-evm" ? UI_Comp__css.non_evm_connector : ""}`} role="dialog" aria-modal="true" aria-labelledby="wallet-modal-title" aria-describedby="wallet-modal-description">
        <header className={UI_Comp__css.modal_header}>
          <div className={UI_Comp__css.header_identity}>
            <div className={UI_Comp__css.brand_mark}><CordyLogo /></div>
            <div><p className={UI_Comp__css.eyebrow}>CORDY MINIKIT <span>·</span> WALLET ACCESS</p><h2 id="wallet-modal-title">{selectedWalletRoute?.title || "Choose a wallet"}</h2></div>
            {themeTwo && <span className={UI_Comp__css.theme_version}>v{pkg.version}</span>}
          </div>
          {themeTwo && enabledWalletRoutes.length > 0 && <nav className={UI_Comp__css.theme_nav} role="tablist" aria-label="Wallet family">
            {enabledWalletRoutes.map((route) => <button
              key={route.id}
              type="button"
              role="tab"
              aria-selected={activeRoute === route.id}
              aria-controls="wallet-family-options"
              className={UI_Comp__css.theme_tab}
              onClick={() => { setSelectedRoute(route.id); setErrorMsg(undefined); setStellarError(undefined); }}
            >{route.id === "evm" ? "EVM" : "Non-EVM"}</button>)}
          </nav>}
          <button className={UI_Comp__css.close_button} type="button" onClick={() => { stopWalletConnect(); closeModal(); }} aria-label="Close wallet dialog">×</button>
        </header>
        <p id="wallet-modal-description" className={UI_Comp__css.modal_description}>{selectedWalletRoute ? (themeTwo ? "Choose a wallet to connect." : selectedWalletRoute.subtitle) : "Select a wallet network group."}</p>

        {(loading || stellarLoading) && <div className={UI_Comp__css.loading_notice} role="status"><span className={UI_Comp__css.spinner} /> Waiting for wallet approval…</div>}

        {!themeTwo && !activeRoute ? (
          <div className={UI_Comp__css.wallet_choices} role="group" aria-label="Wallet connection options">
            {enabledWalletRoutes.length === 0 ? <p className={UI_Comp__css.panel_note}>No wallet families are enabled. Enable EVM, Stellar, or Solana in the Cordy wallet configuration.</p> : enabledWalletRoutes.map((route) => (
              <button key={route.id} type="button" className={UI_Comp__css.wallet_choice} onClick={() => { void selectWalletRoute(route.id); }}>
                <span className={`${UI_Comp__css.choice_icon} ${route.id === "non-evm" ? UI_Comp__css.stellar_choice_icon : ""}`} aria-hidden="true">{route.icon}</span>
                <span className={UI_Comp__css.choice_copy}><span className={UI_Comp__css.choice_title}>{route.title}</span><span className={UI_Comp__css.choice_subtitle}>{route.subtitle}</span></span>
                <span className={UI_Comp__css.choice_hint}>{route.hint}</span>
                <svg className={UI_Comp__css.choice_chevron} aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="m6 3 5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            ))}
          </div>
        ) : activeRoute ? (
          <>
            {!themeTwo && <button type="button" className={UI_Comp__css.back_button} onClick={() => { stopWalletConnect(); setSelectedRoute(null); setErrorMsg(undefined); setStellarError(undefined); }}>
              <svg aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="M10 3 5 8l5 5M5 8h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              All connection options
            </button>}
            <div className={!themeTwo && activeRoute === "evm" ? UI_Comp__css.evm_wallet_layout : !themeTwo && activeRoute === "non-evm" ? UI_Comp__css.non_evm_wallet_layout : undefined}>
              <div className={UI_Comp__css.wallet_panel} id="wallet-family-options" role={themeTwo ? "tabpanel" : undefined}>
                {activeRoute === "evm" ? <>
                  <p className={UI_Comp__css.panel_label}>AVAILABLE WALLETS</p>
                  <div className={UI_Comp__css.wallet_options}>
                    <WalletButton
                      connectorGroup="browser"
                      disabled={loading}
                      onBeforeConnect={prepareFreshWalletConnection}
                      onStatusChange={({ isPending, error }: { isPending: boolean; error?: string }) => { setLoading(isPending); setErrorMsg(error); }}
                    />
                    {themeTwo && <WalletButton
                      connectorGroup="walletconnect"
                      disabled={loading}
                      onBeforeConnect={prepareFreshWalletConnection}
                      onStatusChange={({ isPending, error }: { isPending: boolean; error?: string }) => { setLoading(isPending); setErrorMsg(error); }}
                    />}
                  </div>
                  <p className={UI_Comp__css.panel_note}>Choose a browser wallet, or scan the WalletConnect QR code.</p>
                </> : <>
                  {stellarEnabled && <section className={UI_Comp__css.wallet_group}>
                    <p className={UI_Comp__css.panel_label}>STELLAR WALLETS</p>
                    <div className={UI_Comp__css.wallet_options}>
                      <StellarWalletButton
                        disabled={loading || stellarLoading}
                        onBeforeConnect={prepareFreshWalletConnection}
                        onConnect={(accountId) => {
                          window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "stellar");
                          window.localStorage.setItem("cordy_minikit_stellar_wallet_source", "extension");
                          setStellarWallet((current) => ({ ...current, address: accountId }));
                          if (!consSession) void handleLoadStellarBalance(accountId);
                        }}
                        onStatusChange={({ isPending, error, address: accountId, network }) => {
                          setStellarLoading(isPending);
                          setStellarError(error);
                          if (accountId) {
                            window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "stellar");
                            window.localStorage.setItem("cordy_minikit_stellar_wallet_source", "extension");
                            setStellarWallet((current) => ({ ...current, address: accountId }));
                            if (!consSession) void handleLoadStellarBalance(accountId);
                          }
                          if (network) setStellarWallet((current) => ({ ...current, network }));
                        }}
                      />
                    </div>
                    <p className={UI_Comp__css.panel_note}>Connect with the Varial browser extension.</p>
                  </section>}
                  {solanaEnabled && <section className={UI_Comp__css.wallet_group}>
                    <p className={UI_Comp__css.panel_label}>SOLANA WALLETS</p>
                    <div className={UI_Comp__css.wallet_options}>
                      {phantomWallet
                        ? <SolanaWalletButton wallet={phantomWallet} disabled={loading || stellarLoading} onBeforeConnect={prepareFreshWalletConnection} onStatusChange={({ isPending, error }) => { setLoading(isPending); setErrorMsg(error); }} />
                        : <a className={UI_Comp__css.wallet_install_link} href={links.Phantom_Download} target="_blank" rel="noreferrer">
                            <img src={Images.Phantom} alt="" aria-hidden="true" width={18} height={18} />
                            Phantom <span className={UI_Comp__css.choice_hint}>Solana</span>
                          </a>}
                      {solanaWallets.filter((wallet) => !wallet.name.toLowerCase().includes("phantom")).map((wallet) => <SolanaWalletButton key={wallet.name} wallet={wallet} disabled={loading || stellarLoading} onBeforeConnect={prepareFreshWalletConnection} onStatusChange={({ isPending, error }) => { setLoading(isPending); setErrorMsg(error); }} />)}
                    </div>
                    <p className={UI_Comp__css.panel_note}>{!themeTwo ? "On iPhone, open Cordy in Phantom’s in-app browser to connect and sign in." : "Solana sign-in uses a free message signature; it does not submit a transaction."}</p>
                  </section>}
                </>}
              </div>
              {!themeTwo && activeRoute === "evm" && <aside className={UI_Comp__css.walletconnect_panel} aria-label="WalletConnect pairing" aria-live="polite">
                <div className={UI_Comp__css.mobile_pairing_identity}>
                  <img className={UI_Comp__css.mobile_pairing_mark} src={Images.WalletConnect} alt="WalletConnect" />
                  <div><strong>WalletConnect</strong><span>{walletConnectStatus === "error" ? "Pairing unavailable" : "Scan to connect from your phone"}</span></div>
                </div>
                <div className={UI_Comp__css.mobile_qr_preview} aria-label="WalletConnect pairing QR code">
                  {walletConnectUri ? <QRCodeSVG value={walletConnectUri} size={320} level="M" marginSize={2} bgColor="#ffffff" fgColor="#010409" className={UI_Comp__css.mobile_pairing_qr} aria-label="WalletConnect pairing QR code" /> : <div className={UI_Comp__css.mobile_pairing_qr_placeholder}>{walletConnectStatus === "error" ? "QR unavailable" : ""}</div>}
                  {walletConnectStatus === "starting" && <div className={UI_Comp__css.mobile_pairing_overlay} role="status" aria-label="Preparing WalletConnect pairing"><span className={UI_Comp__css.spinner} /><small>Preparing secure pairing…</small></div>}
                  {(walletConnectStatus === "error" || walletConnectStatus === "cancelled") && <button type="button" className={UI_Comp__css.walletconnect_retry} onClick={startWalletConnect} aria-label="Retry WalletConnect pairing" title={walletConnectError || "Retry pairing"}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4.9 9A7.5 7.5 0 0 1 18 6l2 2M4 17v-5h5m10.1 3A7.5 7.5 0 0 1 6 18l-2-2" /></svg>
                  </button>}
                </div>
                <p className={UI_Comp__css.mobile_pairing_note}>{walletConnectStatus === "error" ? walletConnectError : walletConnectStatus === "cancelled" ? "Pairing cancelled." : walletConnectStatus === "waiting" ? "Scan with a compatible wallet, then approve the connection." : "Preparing a WalletConnect pairing QR."}</p>
              </aside>}
              {!themeTwo && activeRoute === "non-evm" && stellarEnabled && <aside className={UI_Comp__css.mobile_pairing_panel} aria-label="Stellar mobile pairing">
                  <div className={UI_Comp__css.mobile_pairing_identity}>
                    <img className={UI_Comp__css.mobile_pairing_mark} src={Images.Varial} alt="" aria-hidden="true" />
                    <div><strong>Varial Mobile</strong><span>{mobilePairing.state === "paired" ? "Wallet paired" : "Scan to connect from your phone"}</span></div>
                  </div>
                  <div className={UI_Comp__css.mobile_qr_preview} aria-label="Stellar mobile wallet pairing QR code">
                    {mobilePairing.pairingUri ? <QRCodeSVG value={mobilePairing.pairingUri} size={320} level="M" marginSize={2} bgColor="#ffffff" fgColor="#010409" className={UI_Comp__css.mobile_pairing_qr} aria-label="Stellar pairing QR code" /> : mobilePairing.qrImage ? <img src={mobilePairing.qrImage} alt="Stellar pairing QR code" className={UI_Comp__css.mobile_pairing_qr} /> : <div className={`${UI_Comp__css.mobile_pairing_qr_placeholder} ${mobilePairing.state === "paired" ? UI_Comp__css.mobile_pairing_qr_paired : ""}`}>{mobilePairing.state === "error" ? "QR unavailable" : mobilePairing.state === "paired" ? "Address shared" : ""}</div>}
                    {mobilePairing.state === "starting" && <div className={UI_Comp__css.mobile_pairing_overlay} role="status" aria-label="Preparing wallet pairing"><span className={UI_Comp__css.spinner} /><small>Preparing secure pairing…</small></div>}
                    {mobilePairing.state === "paired" && <div className={`${UI_Comp__css.mobile_pairing_overlay} ${UI_Comp__css.mobile_pairing_success}`} role="status"><span aria-hidden="true">✓</span><small>{mobilePairing.address?.slice(0, 6)}…{mobilePairing.address?.slice(-5)}</small></div>}
                  </div>
                  <p className={UI_Comp__css.mobile_pairing_note}>{mobilePairing.state === "error" ? mobilePairing.error : mobilePairing.state === "paired" ? "Wallet paired. Approve the SEP-10 sign-in request on Varial Mobile." : mobilePairing.state === "waiting" ? "QR ready. Scan with Varial Mobile; Cordy will then request SEP-10 sign-in." : "Preparing a Varial Mobile pairing QR."}</p>
              </aside>}
            </div>
          </>
        ) : <p className={UI_Comp__css.panel_note}>No wallet families are enabled. Enable EVM, Stellar, or Solana in the Cordy wallet configuration.</p>}

        {(errorMsg || stellarError || authError) && <div className={UI_Comp__css.error_message} role="alert">{errorMsg || stellarError || authError}</div>}
        <div className={UI_Comp__css.modal_footer}><span>Connecting only shares your public wallet address.</span>{footer}</div>
      </section>
    </div>
  );
}
