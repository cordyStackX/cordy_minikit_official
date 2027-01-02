"use client";
import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useEffect } from "react";
import { useAccount, useConnect } from "wagmi";
import { UI_Comp__css } from "../css";
import Images from "../config/Image.json";
import { isEvmEnvironmentConfigured } from "../config/walletConfig";
import { getExplorerWalletIcon, useWalletConnectExplorerIcons } from "./useWalletConnectExplorerIcons";
const ACTIVE_WALLET_SESSION_KEY = "cordy_minikit_active_wallet_session";
const LAST_USED_FAMILY_KEY = "cordy_minikit_last_used_family";
const LAST_USED_EVM_WALLET_KEY = "cordy_minikit_last_used_evm_wallet";
const ALWAYS_AVAILABLE_CONNECTOR_NAMES = new Set([
    "WalletConnect",
    "MetaMask",
    "Coinbase Wallet",
    "Trust Wallet",
]);
export default function WalletButton({ onStatusChange, onBeforeConnect, connectorGroup = "all", searchTerm, disabled = false, hideCoinbaseWallet = false, hideMetaMask = false, hideUnavailableInjected = false, onWalletConnectPendingChange, onWalletConnectCancelled, }) {
    const { connectors, connectAsync } = useConnect();
    const { isConnected } = useAccount();
    const explorerIcons = useWalletConnectExplorerIcons();
    const isConnectedRef = React.useRef(isConnected);
    const mountedRef = React.useRef(true);
    const pendingConnectorRef = React.useRef(null);
    const [pendingConnector, setPendingConnector] = React.useState(null);
    const [errorMsg, setErrorMsg] = React.useState(undefined);
    const [isConnecting, setIsConnecting] = React.useState(false);
    const normalizedSearchTerm = searchTerm?.trim().toLowerCase() ?? "";
    const lastUsedFamily = typeof window !== "undefined" ? window.localStorage.getItem(LAST_USED_FAMILY_KEY) : null;
    const lastUsedWallet = typeof window !== "undefined" && lastUsedFamily === "evm" ? window.localStorage.getItem(LAST_USED_EVM_WALLET_KEY) : null;
    isConnectedRef.current = isConnected;
    const seenWalletNames = new Set();
    const visibleConnectors = connectors.filter((connector) => {
        const normalizedName = connector.name.toLowerCase();
        if (normalizedName.includes("phantom")) {
            if (seenWalletNames.has("phantom"))
                return false;
            seenWalletNames.add("phantom");
        }
        if (hideCoinbaseWallet && connector.name.toLowerCase().includes("coinbase"))
            return false;
        if (hideMetaMask && connector.name.toLowerCase().includes("metamask"))
            return false;
        const isWalletConnect = connector.name.toLowerCase().includes("walletconnect");
        const matchesGroup = connectorGroup === "walletconnect"
            ? isWalletConnect
            : connectorGroup === "browser" ? !isWalletConnect : true;
        return matchesGroup && (!normalizedSearchTerm || connector.name.toLowerCase().includes(normalizedSearchTerm));
    }).sort((left, right) => Number(right.name.toLowerCase() === lastUsedWallet?.toLowerCase()) - Number(left.name.toLowerCase() === lastUsedWallet?.toLowerCase()));
    useEffect(() => {
        onStatusChange?.({ isPending: isConnecting, error: errorMsg });
    }, [isConnecting, errorMsg, onStatusChange]);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            pendingConnectorRef.current = null;
        };
    }, []);
    return (_jsxs(_Fragment, { children: [visibleConnectors.length === 0 && normalizedSearchTerm && _jsxs("p", { className: UI_Comp__css.wallet_search_empty, role: "status", children: ["No wallets match \u201C", searchTerm?.trim(), "\u201D."] }), visibleConnectors.map((connector) => (_jsx(WalletOption, { connector: connector, explorerIcon: getExplorerWalletIcon(explorerIcons, connector.name), disabled: disabled || isConnecting, hideIfUnavailable: hideUnavailableInjected, onClick: async () => {
                    const isWalletConnect = connector.name.toLowerCase().includes("walletconnect");
                    setIsConnecting(true);
                    setErrorMsg(undefined);
                    setPendingConnector(connector);
                    pendingConnectorRef.current = connector;
                    if (isWalletConnect)
                        onWalletConnectPendingChange?.(true);
                    let connectionRequested = false;
                    let connectionTimeout;
                    try {
                        await onBeforeConnect?.();
                        if (!isEvmEnvironmentConfigured()) {
                            throw new Error("EVM is not configured. Add an EVM network and at least one asset to the JSON passed to ProvidersClientWrapper.");
                        }
                        connectionRequested = true;
                        const connectWithRetry = async () => {
                            try {
                                return await connectAsync({ connector });
                            }
                            catch (err) {
                                if (err instanceof Error && err.message.toLowerCase().includes("already connected")) {
                                    await connector.disconnect().catch(() => undefined);
                                    return await connectAsync({ connector });
                                }
                                throw err;
                            }
                        };
                        const connection = connectWithRetry();
                        if (isWalletConnect) {
                            await Promise.race([
                                connection,
                                new Promise((_, reject) => {
                                    connectionTimeout = setTimeout(() => reject(new Error("WalletConnect connection timed out.")), 120000);
                                }),
                            ]);
                        }
                        else {
                            await connection;
                        }
                        pendingConnectorRef.current = null;
                        if (typeof window !== "undefined") {
                            window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "evm");
                            window.localStorage.setItem(LAST_USED_FAMILY_KEY, "evm");
                            window.localStorage.setItem(LAST_USED_EVM_WALLET_KEY, connector.name);
                        }
                    }
                    catch (err) {
                        setErrorMsg(err?.message || "Connection failed");
                        if (isWalletConnect && connectionRequested && mountedRef.current)
                            onWalletConnectCancelled?.();
                    }
                    finally {
                        if (connectionTimeout !== undefined)
                            clearTimeout(connectionTimeout);
                        pendingConnectorRef.current = null;
                        if (isWalletConnect)
                            onWalletConnectPendingChange?.(false);
                        setIsConnecting(false);
                        setPendingConnector(null);
                    }
                }, isPending: pendingConnector?.uid === connector.uid && isConnecting, isLastUsed: connector.name.toLowerCase() === lastUsedWallet?.toLowerCase() }, connector.uid)))] }));
}
function WalletOption({ connector, explorerIcon, disabled, hideIfUnavailable, onClick, isPending, isLastUsed, }) {
    const [installed, setInstalled] = React.useState(() => connector.type !== "injected" || ALWAYS_AVAILABLE_CONNECTOR_NAMES.has(connector.name));
    const [availabilityChecked, setAvailabilityChecked] = React.useState(false);
    const isTrustWallet = connector.name.toLowerCase().includes("trust");
    const isPhantom = connector.name.toLowerCase().includes("phantom");
    const imageSource = explorerIcon || (connector.name === "WalletConnect" ? Images.WalletConnect : undefined);
    const [imageFailed, setImageFailed] = React.useState(false);
    const displayName = isTrustWallet ? "Trust Wallet" : isPhantom ? "Phantom" : connector.name;
    const walletName = isTrustWallet ? "Trust Wallet" : connector.name === "WalletConnect" ? "WalletConnect" : isPhantom ? "Phantom" : !installed ? `${connector.name} (Not installed)` : connector.name;
    const fallbackInitial = displayName.trim().charAt(0).toUpperCase() || "?";
    useEffect(() => {
        void (async () => {
            try {
                if (connector.type !== "injected" || ALWAYS_AVAILABLE_CONNECTOR_NAMES.has(connector.name) || isTrustWallet) {
                    setInstalled(true);
                    setAvailabilityChecked(true);
                    return;
                }
                setInstalled(Boolean(await connector.getProvider()));
            }
            catch {
                setInstalled(false);
            }
            finally {
                setAvailabilityChecked(true);
            }
        })();
    }, [connector, isTrustWallet]);
    if (hideIfUnavailable && connector.type === "injected" && (!availabilityChecked || !installed))
        return null;
    return (_jsxs("button", { type: "button", disabled: !installed || disabled || isPending, "aria-busy": isPending, onClick: onClick, children: [imageSource && !imageFailed
                ? _jsx("img", { src: imageSource, alt: "", "aria-hidden": "true", title: displayName, width: 23, height: 23, onError: () => setImageFailed(true) })
                : _jsx("span", { className: UI_Comp__css.wallet_icon_fallback, "aria-hidden": "true", children: fallbackInitial }), _jsxs("span", { className: UI_Comp__css.wallet_option_identity, children: [_jsx("span", { children: walletName }), _jsx("span", { className: UI_Comp__css.choice_hint, children: "EVM" }), isLastUsed && _jsx("span", { className: UI_Comp__css.last_used_badge, children: "Last used" })] })] }));
}
