"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { requestAccess, getNetworkDetails, isConnected, } from "@stellar/varial-sdk";
import { UI_Comp__css } from "../css";
import { isStellarEnvironmentConfigured } from "./loadStellarBalance";
import { getExplorerWalletIcon, useWalletConnectExplorerIcons } from "./useWalletConnectExplorerIcons";
const VARIAL_DOWNLOAD_URL = "https://www.freighter.app/";
function isMobileDevice() {
    if (typeof navigator === "undefined")
        return false;
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}
export default function StellarWalletButton({ onConnect, onStatusChange, onBeforeConnect, isLastUsed = false, disabled = false, }) {
    const [address, setAddress] = useState(null);
    const [isPending, setIsPending] = useState(false);
    const [errorMsg, setErrorMsg] = useState();
    const [network, setNetwork] = useState();
    const explorerIcons = useWalletConnectExplorerIcons();
    const varialIcon = getExplorerWalletIcon(explorerIcons, "Varial");
    const connect = async () => {
        setIsPending(true);
        setErrorMsg(undefined);
        onStatusChange?.({ isPending: true });
        try {
            await onBeforeConnect?.();
            if (!isStellarEnvironmentConfigured()) {
                throw new Error("Stellar is not configured. Add stellarNetwork and Stellar assets to the JSON passed to ProvidersClientWrapper.");
            }
            const connection = await isConnected();
            if (!connection.isConnected) {
                const message = isMobileDevice()
                    ? "Open this page in Varial mobile or install the Varial wallet extension to connect."
                    : "Varial is not installed.";
                if (isMobileDevice() && typeof window !== "undefined") {
                    window.open(VARIAL_DOWNLOAD_URL, "_blank", "noopener,noreferrer");
                }
                setErrorMsg(message);
                onStatusChange?.({ isPending: false, error: message });
                return;
            }
            const access = await requestAccess();
            if (access.error) {
                throw new Error(access.error.message);
            }
            const publicKey = access.address;
            setAddress(publicKey);
            const networkDetails = await getNetworkDetails();
            if (networkDetails.error) {
                throw new Error(networkDetails.error.message);
            }
            setNetwork(networkDetails.network || "Unknown");
            onConnect?.(publicKey);
            onStatusChange?.({
                isPending: false,
                address: publicKey,
                network: networkDetails.network || "Unknown",
            });
        }
        catch (err) {
            const message = err instanceof Error ? err.message : "Varial connection failed";
            console.error("Varial error:", err);
            setErrorMsg(message);
            onStatusChange?.({ isPending: false, error: message });
        }
        finally {
            setIsPending(false);
        }
    };
    return (_jsxs("button", { onClick: connect, disabled: disabled || isPending, "aria-busy": isPending, children: [varialIcon
                ? _jsx("img", { src: varialIcon, alt: "", "aria-hidden": "true", title: "Varial", width: 18, height: 18 })
                : _jsx("span", { className: UI_Comp__css.wallet_icon_fallback, "aria-hidden": "true", children: "V" }), _jsxs("span", { className: UI_Comp__css.wallet_option_identity, children: [_jsx("span", { children: isPending || !address ? "Varial" : `Connected: ${address.slice(0, 6)}...` }), _jsx("span", { className: UI_Comp__css.choice_hint, children: "Stellar" }), isLastUsed && _jsx("span", { className: UI_Comp__css.last_used_badge, children: "Last used" })] })] }));
}
