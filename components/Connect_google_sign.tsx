"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SiStellar } from "react-icons/si";
import { getCordyRuntimeConfig } from "../client/runtimeConfig";
import { getConsUrl } from "../client/consRuntime";
import { parseConsNetwork, writeConsNetworkPreference } from "../client/consNetwork";
import pkg from "../package.json";
import links from "../config/links.json";
import UI_Comp__css from "../css/UI_Comp/styles.module.css";

type GoogleCredentialResponse = { credential?: string };
type GoogleChallenge = { nonce: string; network?: string };
type GoogleIdentity = {
  accounts: {
    id: {
      initialize(options: { client_id: string; nonce: string; callback: (response: GoogleCredentialResponse) => void }): void;
      renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
      cancel(): void;
      disableAutoSelect(): void;
    };
  };
};

declare global {
  interface Window { google?: GoogleIdentity; }
}

type ConnectGoogleSignProps = { className?: string; cons_session: true; navigate: string; network?: string; title?: string; label?: string; onPendingChange?: (pending: boolean) => void };
type NetworkChoice = { id: string; chain: "evm" | "stellar" | "solana"; chainId: number | string; label: string };

const googleChallengePromises = new Map<string, Promise<GoogleChallenge>>();

function getGoogleChallenge(network: string | undefined, forceRefresh = false): Promise<GoogleChallenge> {
  const cacheKey = network ?? "__no-network-preference__";
  if (forceRefresh) googleChallengePromises.delete(cacheKey);
  let challengePromise = googleChallengePromises.get(cacheKey);
  if (!challengePromise) {
    challengePromise = fetch(getConsUrl("challenge"), {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider: "google", ...(network ? { network } : {}) }),
    }).then(async (response) => {
      const challenge = await response.json();
      if (!response.ok || typeof challenge.nonce !== "string") {
        googleChallengePromises.delete(cacheKey);
        throw new Error(challenge.message || "Could not prepare Google sign-in.");
      }
      return { nonce: challenge.nonce, ...(typeof challenge.network === "string" ? { network: challenge.network } : {}) };
    }).catch((error: unknown) => {
      googleChallengePromises.delete(cacheKey);
      throw error;
    });
    googleChallengePromises.set(cacheKey, challengePromise);
  }
  return challengePromise;
}

// WalletConnect/Reown's public asset endpoint serves chain logos by image ID.
// Testnets reuse their corresponding ecosystem logo; unsupported chains fall
// back to the network name's initial below.
const walletConnectNetworkLogoIds: Record<string, string> = {
  "evm:1": "692ed6ba-e569-459a-556a-776476829e00",
  "evm:11155111": "692ed6ba-e569-459a-556a-776476829e00",
  "evm:8453": "7289c336-3981-4081-c5f4-efc26ac64a00",
  "evm:84532": "7289c336-3981-4081-c5f4-efc26ac64a00",
  "evm:56": "93564157-2e8e-4ce7-81df-b264dbee9b00",
  "evm:97": "93564157-2e8e-4ce7-81df-b264dbee9b00",
  "solana": "a1b58899-f671-4276-6a5e-56ca5bd59700",
};

function getNetworkLogoUrl(choice: NetworkChoice, projectId?: string): string | undefined {
  if (!projectId) return undefined;
  const imageId = choice.chain === "solana"
    ? walletConnectNetworkLogoIds.solana
    : choice.chain === "evm"
      ? walletConnectNetworkLogoIds[`evm:${choice.chainId}`]
      : undefined;
  if (!imageId) return undefined;
  const url = new URL(`https://api.web3modal.org/public/getAssetImage/${imageId}`);
  url.searchParams.set("projectId", projectId);
  // Match the query metadata used by Reown AppKit's own AssetUtil requests.
  url.searchParams.set("st", "appkit");
  url.searchParams.set("sv", "cordy-minikit-3.8.0");
  return url.toString();
}

function NetworkLogo({ choice, projectId }: { choice: NetworkChoice; projectId?: string }) {
  const logoUrl = getNetworkLogoUrl(choice, projectId);
  const [failedUrl, setFailedUrl] = useState<string>();
  const showImage = Boolean(logoUrl && failedUrl !== logoUrl);
  return <span className={UI_Comp__css.google_network_logo} aria-hidden="true">
    {showImage
      ? <img src={logoUrl} alt="" onError={() => setFailedUrl(logoUrl)} />
      : choice.chain === "stellar"
        ? <SiStellar className={UI_Comp__css.google_network_logo_stellar} />
        : <span className={UI_Comp__css.google_network_logo_fallback}>{choice.label.trim().charAt(0).toUpperCase()}</span>}
  </span>;
}

function GoogleSignButton({ className, cons_session, navigate, network, onPendingChange }: ConnectGoogleSignProps) {
  const router = useRouter();
  const buttonHost = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const clientId = getCordyRuntimeConfig()?.googleClientId?.trim();

  if (cons_session !== true) throw new Error("ConnectGoogleSign requires cons_session={true}.");
  if (!navigate.startsWith("/") || navigate.startsWith("//") || navigate.includes("\\")) {
    throw new Error('ConnectGoogleSign: "navigate" must be a safe internal path starting with "/".');
  }

  useEffect(() => {
    let cancelled = false;
    let script = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    const ensureGoogleScript = () => {
      if (window.google) return Promise.resolve();
      return new Promise<void>((resolve, reject) => {
        if (!script) {
          script = document.createElement("script");
          script.src = "https://accounts.google.com/gsi/client";
          script.async = true;
          script.defer = true;
          document.head.appendChild(script);
        }
        script.addEventListener("load", () => resolve(), { once: true });
        script.addEventListener("error", () => reject(new Error("Google sign-in could not load.")), { once: true });
        if (window.google) resolve();
      });
    };

    async function initialize(forceChallengeRefresh = false) {
      if (!clientId) {
        setError("Add googleClientId to the Cordy config to enable Google sign-in.");
        return;
      }
      try {
        const challenge = await getGoogleChallenge(network, forceChallengeRefresh);
        await ensureGoogleScript();
        if (cancelled || !buttonHost.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          nonce: challenge.nonce,
          callback: async ({ credential }) => {
            if (!credential || cancelled) {
              setError("Google did not return an identity token. Please try again.");
              return;
            }
            setPending(true);
            onPendingChange?.(true);
            setError("");
            try {
              const response = await fetch(getConsUrl("verify"), {
                method: "POST",
                credentials: "same-origin",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ provider: "google", credential, ...(challenge.network ? { network: challenge.network } : {}) }),
              });
              const result = await response.json();
              if (!response.ok || result.success !== true || result.provider !== "google") throw new Error(result.message || "Google sign-in could not be verified.");
              googleChallengePromises.delete(network ?? "__no-network-preference__");
              const selectedNetwork = parseConsNetwork(challenge.network);
              if (selectedNetwork) writeConsNetworkPreference(selectedNetwork);
              window.dispatchEvent(new Event("cordy:cons-session-authenticated"));
              router.replace(navigate);
            } catch (cause) {
              const message = cause instanceof Error ? cause.message : "Google sign-in could not be completed.";
              setError(message);
              setPending(false);
              onPendingChange?.(false);
              // Verification consumes or clears the one-use challenge on every
              // failure. Prepare a fresh nonce so the next account choice works.
              void initialize(true);
            }
          },
        });
        buttonHost.current.replaceChildren();
        window.google.accounts.id.renderButton(buttonHost.current, {
          theme: "outline", size: "large", text: "continue_with", shape: "rectangular", width: 340,
        });
        setError("");
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Google sign-in could not be initialized.");
      }
    }

    const handleSessionCleared = () => window.google?.accounts.id.disableAutoSelect();
    const handlePageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      handleSessionCleared();
      void initialize(true);
    };

    window.addEventListener("cordy:cons-session-cleared", handleSessionCleared);
    window.addEventListener("pageshow", handlePageShow);
    void initialize();
    return () => {
      cancelled = true;
      window.removeEventListener("cordy:cons-session-cleared", handleSessionCleared);
      window.removeEventListener("pageshow", handlePageShow);
      window.google?.accounts.id.cancel();
    };
  }, [clientId, navigate, network, onPendingChange, router]);

  return <div className={className} aria-busy={pending}>
    <div ref={buttonHost} className={UI_Comp__css.google_sign_button} />
    {pending && <p role="status">Verifying Google sign-in…</p>}
    {error && <p role="alert" className={UI_Comp__css.google_sign_error}>{error}</p>}
  </div>;
}

export default function ConnectGoogleSign(props: ConnectGoogleSignProps) {
  if (props.cons_session !== true) throw new Error("ConnectGoogleSign requires cons_session={true}.");
  if (!props.navigate.startsWith("/") || props.navigate.startsWith("//") || props.navigate.includes("\\")) {
    throw new Error('ConnectGoogleSign: "navigate" must be a safe internal path starting with "/".');
  }
  const config = getCordyRuntimeConfig();
  const walletConnectProjectId = config?.walletConnectProjectId?.trim();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string>();
  const [signPending, setSignPending] = useState(false);
  const networks = useMemo<NetworkChoice[]>(() => {
    const choices: NetworkChoice[] = (config?.networks ?? []).map((network) => ({
      id: `evm:${network.chainId}`,
      chain: "evm",
      chainId: network.chainId,
      label: network.name,
    }));
    const passphrase = config?.stellarNetwork?.networkPassphrase;
    if (passphrase) {
      const network = passphrase.toLowerCase().includes("test") ? "testnet" : "public";
      choices.push({ id: `stellar:${network}`, chain: "stellar", chainId: network, label: `Stellar ${network === "testnet" ? "Testnet" : "Mainnet"}` });
    }
    const cluster = config?.solanaNetwork?.cluster;
    if (cluster) choices.push({ id: `solana:${cluster}`, chain: "solana", chainId: cluster, label: `Solana ${cluster[0].toUpperCase()}${cluster.slice(1)}` });
    return choices;
  }, [config]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || signPending) return;
      setOpen(false);
      setSignPending(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, signPending]);

  if (props.network) return <GoogleSignButton {...props} />;
  const evmNetworks = networks.filter((choice) => choice.chain === "evm");
  const otherNetworks = networks.filter((choice) => choice.chain !== "evm");
  const renderNetwork = (choice: NetworkChoice) => {
    return <button key={choice.id} type="button" aria-pressed={selected === choice.id} disabled={signPending} className={selected === choice.id ? `${UI_Comp__css.google_network_card} ${UI_Comp__css.google_network_card_selected}` : UI_Comp__css.google_network_card} onClick={() => setSelected(choice.id)}>
      <NetworkLogo choice={choice} projectId={walletConnectProjectId} />
      <strong>{choice.label}</strong>
      <small>{choice.chain === "evm" ? `Chain ID ${choice.chainId}` : choice.chain}</small>
    </button>;
  };

  return <>
    <button type="button" className={props.className ?? UI_Comp__css.google_network_trigger} onClick={() => { setSignPending(false); setOpen(true); }} title={props.title}>{props.title ?? props.label ?? "Continue with Google"}</button>
    {open && <div className={UI_Comp__css.google_network_overlay} onMouseDown={(event) => { if (!signPending && event.target === event.currentTarget) { setOpen(false); setSignPending(false); } }}>
      <section className={UI_Comp__css.google_network_modal} role="dialog" aria-modal="true" aria-labelledby="cordy-google-network-title">
        {signPending && <div className={UI_Comp__css.loading_notice} role="status"><span className={UI_Comp__css.spinner} />Verifying Google sign-in…</div>}
        <header className={UI_Comp__css.google_network_header}>
          <div><p>Google sign-in</p><h2 id="cordy-google-network-title">Available networks</h2></div>
          <button type="button" className={UI_Comp__css.google_network_close} aria-label="Close network picker" disabled={signPending} onClick={() => { setOpen(false); setSignPending(false); }}>×</button>
        </header>
        <p className={UI_Comp__css.google_network_description}>Choose a network, then continue with Google.</p>
        {evmNetworks.length > 0 && <div className={UI_Comp__css.google_network_group}><h3>EVM networks</h3><div className={UI_Comp__css.google_network_gallery}>{evmNetworks.map(renderNetwork)}</div></div>}
        {otherNetworks.length > 0 && <div className={UI_Comp__css.google_network_group}><h3>Stellar / Solana</h3><div className={UI_Comp__css.google_network_gallery}>{otherNetworks.map(renderNetwork)}</div></div>}
        {networks.length === 0 ? <p className={UI_Comp__css.google_network_empty}>No networks are configured in Cordy Minikit.</p> : selected && <div className={UI_Comp__css.google_network_continue}>
          <p>Selected: {networks.find((choice) => choice.id === selected)?.label}</p>
          <GoogleSignButton {...props} className={UI_Comp__css.google_network_sign} network={selected} onPendingChange={setSignPending} />
        </div>}
        <footer className={UI_Comp__css.google_network_footer}>
          <span>Connecting only shares your public wallet address.</span>
          <a href={links.NPM_Pack_links} target="_blank" rel="noreferrer" className={UI_Comp__css.footer_link}>
            Cordy Minikit <span aria-hidden="true">·</span> v{pkg.version}
          </a>
        </footer>
      </section>
    </div>}
  </>;
}
