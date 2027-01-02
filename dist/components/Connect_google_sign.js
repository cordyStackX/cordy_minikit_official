"use client";
import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SiStellar } from "react-icons/si";
import { getCordyRuntimeConfig } from "../client/runtimeConfig";
import { getConsUrl } from "../client/consRuntime";
import { parseConsNetwork, writeConsNetworkPreference } from "../client/consNetwork";
import pkg from "../package.json";
import links from "../config/links.json";
import UI_Comp__css from "../css/UI_Comp/styles.module.css";
const googleChallengePromises = new Map();
function getGoogleChallenge(network, forceRefresh = false) {
    const cacheKey = network ?? "__no-network-preference__";
    if (forceRefresh)
        googleChallengePromises.delete(cacheKey);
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
        }).catch((error) => {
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
const walletConnectNetworkLogoIds = {
    "evm:1": "692ed6ba-e569-459a-556a-776476829e00",
    "evm:11155111": "692ed6ba-e569-459a-556a-776476829e00",
    "evm:8453": "7289c336-3981-4081-c5f4-efc26ac64a00",
    "evm:84532": "7289c336-3981-4081-c5f4-efc26ac64a00",
    "evm:56": "93564157-2e8e-4ce7-81df-b264dbee9b00",
    "evm:97": "93564157-2e8e-4ce7-81df-b264dbee9b00",
    "solana": "a1b58899-f671-4276-6a5e-56ca5bd59700",
};
function getNetworkLogoUrl(choice, projectId) {
    if (!projectId)
        return undefined;
    const imageId = choice.chain === "solana"
        ? walletConnectNetworkLogoIds.solana
        : choice.chain === "evm"
            ? walletConnectNetworkLogoIds[`evm:${choice.chainId}`]
            : undefined;
    if (!imageId)
        return undefined;
    const url = new URL(`https://api.web3modal.org/public/getAssetImage/${imageId}`);
    url.searchParams.set("projectId", projectId);
    // Match the query metadata used by Reown AppKit's own AssetUtil requests.
    url.searchParams.set("st", "appkit");
    url.searchParams.set("sv", "cordy-minikit-3.8.0");
    return url.toString();
}
function NetworkLogo({ choice, projectId }) {
    const logoUrl = getNetworkLogoUrl(choice, projectId);
    const [failedUrl, setFailedUrl] = useState();
    const showImage = Boolean(logoUrl && failedUrl !== logoUrl);
    return _jsx("span", { className: UI_Comp__css.google_network_logo, "aria-hidden": "true", children: showImage
            ? _jsx("img", { src: logoUrl, alt: "", onError: () => setFailedUrl(logoUrl) })
            : choice.chain === "stellar"
                ? _jsx(SiStellar, { className: UI_Comp__css.google_network_logo_stellar })
                : _jsx("span", { className: UI_Comp__css.google_network_logo_fallback, children: choice.label.trim().charAt(0).toUpperCase() }) });
}
function GoogleSignButton({ className, cons_session, navigate, network, onPendingChange }) {
    const router = useRouter();
    const buttonHost = useRef(null);
    const [error, setError] = useState("");
    const [pending, setPending] = useState(false);
    const clientId = getCordyRuntimeConfig()?.googleClientId?.trim();
    if (cons_session !== true)
        throw new Error("ConnectGoogleSign requires cons_session={true}.");
    if (!navigate.startsWith("/") || navigate.startsWith("//") || navigate.includes("\\")) {
        throw new Error('ConnectGoogleSign: "navigate" must be a safe internal path starting with "/".');
    }
    useEffect(() => {
        let cancelled = false;
        let script = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
        const ensureGoogleScript = () => {
            if (window.google)
                return Promise.resolve();
            return new Promise((resolve, reject) => {
                if (!script) {
                    script = document.createElement("script");
                    script.src = "https://accounts.google.com/gsi/client";
                    script.async = true;
                    script.defer = true;
                    document.head.appendChild(script);
                }
                script.addEventListener("load", () => resolve(), { once: true });
                script.addEventListener("error", () => reject(new Error("Google sign-in could not load.")), { once: true });
                if (window.google)
                    resolve();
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
                if (cancelled || !buttonHost.current || !window.google)
                    return;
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
                            if (!response.ok || result.success !== true || result.provider !== "google")
                                throw new Error(result.message || "Google sign-in could not be verified.");
                            googleChallengePromises.delete(network ?? "__no-network-preference__");
                            const selectedNetwork = parseConsNetwork(challenge.network);
                            if (selectedNetwork)
                                writeConsNetworkPreference(selectedNetwork);
                            window.dispatchEvent(new Event("cordy:cons-session-authenticated"));
                            router.replace(navigate);
                        }
                        catch (cause) {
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
            }
            catch (cause) {
                if (!cancelled)
                    setError(cause instanceof Error ? cause.message : "Google sign-in could not be initialized.");
            }
        }
        const handleSessionCleared = () => window.google?.accounts.id.disableAutoSelect();
        const handlePageShow = (event) => {
            if (!event.persisted)
                return;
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
    return _jsxs("div", { className: className, "aria-busy": pending, children: [_jsx("div", { ref: buttonHost, className: UI_Comp__css.google_sign_button }), pending && _jsx("p", { role: "status", children: "Verifying Google sign-in\u2026" }), error && _jsx("p", { role: "alert", className: UI_Comp__css.google_sign_error, children: error })] });
}
export default function ConnectGoogleSign(props) {
    if (props.cons_session !== true)
        throw new Error("ConnectGoogleSign requires cons_session={true}.");
    if (!props.navigate.startsWith("/") || props.navigate.startsWith("//") || props.navigate.includes("\\")) {
        throw new Error('ConnectGoogleSign: "navigate" must be a safe internal path starting with "/".');
    }
    const config = getCordyRuntimeConfig();
    const walletConnectProjectId = config?.walletConnectProjectId?.trim();
    const [open, setOpen] = useState(false);
    const [selected, setSelected] = useState();
    const [signPending, setSignPending] = useState(false);
    const networks = useMemo(() => {
        const choices = (config?.networks ?? []).map((network) => ({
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
        if (cluster)
            choices.push({ id: `solana:${cluster}`, chain: "solana", chainId: cluster, label: `Solana ${cluster[0].toUpperCase()}${cluster.slice(1)}` });
        return choices;
    }, [config]);
    useEffect(() => {
        if (!open)
            return;
        const onKeyDown = (event) => {
            if (event.key !== "Escape" || signPending)
                return;
            setOpen(false);
            setSignPending(false);
        };
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, [open, signPending]);
    if (props.network)
        return _jsx(GoogleSignButton, { ...props });
    const evmNetworks = networks.filter((choice) => choice.chain === "evm");
    const otherNetworks = networks.filter((choice) => choice.chain !== "evm");
    const renderNetwork = (choice) => {
        return _jsxs("button", { type: "button", "aria-pressed": selected === choice.id, disabled: signPending, className: selected === choice.id ? `${UI_Comp__css.google_network_card} ${UI_Comp__css.google_network_card_selected}` : UI_Comp__css.google_network_card, onClick: () => setSelected(choice.id), children: [_jsx(NetworkLogo, { choice: choice, projectId: walletConnectProjectId }), _jsx("strong", { children: choice.label }), _jsx("small", { children: choice.chain === "evm" ? `Chain ID ${choice.chainId}` : choice.chain })] }, choice.id);
    };
    return _jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: props.className ?? UI_Comp__css.google_network_trigger, onClick: () => { setSignPending(false); setOpen(true); }, title: props.title, children: props.title ?? props.label ?? "Continue with Google" }), open && _jsx("div", { className: UI_Comp__css.google_network_overlay, onMouseDown: (event) => { if (!signPending && event.target === event.currentTarget) {
                    setOpen(false);
                    setSignPending(false);
                } }, children: _jsxs("section", { className: UI_Comp__css.google_network_modal, role: "dialog", "aria-modal": "true", "aria-labelledby": "cordy-google-network-title", children: [signPending && _jsxs("div", { className: UI_Comp__css.loading_notice, role: "status", children: [_jsx("span", { className: UI_Comp__css.spinner }), "Verifying Google sign-in\u2026"] }), _jsxs("header", { className: UI_Comp__css.google_network_header, children: [_jsxs("div", { children: [_jsx("p", { children: "Google sign-in" }), _jsx("h2", { id: "cordy-google-network-title", children: "Available networks" })] }), _jsx("button", { type: "button", className: UI_Comp__css.google_network_close, "aria-label": "Close network picker", disabled: signPending, onClick: () => { setOpen(false); setSignPending(false); }, children: "\u00D7" })] }), _jsx("p", { className: UI_Comp__css.google_network_description, children: "Choose a network, then continue with Google." }), evmNetworks.length > 0 && _jsxs("div", { className: UI_Comp__css.google_network_group, children: [_jsx("h3", { children: "EVM networks" }), _jsx("div", { className: UI_Comp__css.google_network_gallery, children: evmNetworks.map(renderNetwork) })] }), otherNetworks.length > 0 && _jsxs("div", { className: UI_Comp__css.google_network_group, children: [_jsx("h3", { children: "Stellar / Solana" }), _jsx("div", { className: UI_Comp__css.google_network_gallery, children: otherNetworks.map(renderNetwork) })] }), networks.length === 0 ? _jsx("p", { className: UI_Comp__css.google_network_empty, children: "No networks are configured in Cordy Minikit." }) : selected && _jsxs("div", { className: UI_Comp__css.google_network_continue, children: [_jsxs("p", { children: ["Selected: ", networks.find((choice) => choice.id === selected)?.label] }), _jsx(GoogleSignButton, { ...props, className: UI_Comp__css.google_network_sign, network: selected, onPendingChange: setSignPending })] }), _jsxs("footer", { className: UI_Comp__css.google_network_footer, children: [_jsx("span", { children: "Connecting only shares your public wallet address." }), _jsxs("a", { href: links.NPM_Pack_links, target: "_blank", rel: "noreferrer", className: UI_Comp__css.footer_link, children: ["Cordy Minikit ", _jsx("span", { "aria-hidden": "true", children: "\u00B7" }), " v", pkg.version] })] })] }) })] });
}
