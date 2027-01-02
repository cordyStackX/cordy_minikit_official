"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { UI_Comp__css } from "../css";
import { useSolanaWallet } from "../wagmi__providers";
import { getExplorerWalletIcon, useWalletConnectExplorerIcons } from "./useWalletConnectExplorerIcons";
export default function SolanaWalletButton({ wallet, disabled = false, isLastUsed = false, onStatusChange, onBeforeConnect }) {
    const { connect } = useSolanaWallet();
    const [isPending, setIsPending] = useState(false);
    const explorerIcons = useWalletConnectExplorerIcons();
    const walletIcon = wallet.icon || getExplorerWalletIcon(explorerIcons, wallet.name);
    const handleConnect = async () => {
        setIsPending(true);
        onStatusChange?.({ isPending: true });
        try {
            await onBeforeConnect?.();
            await connect(wallet.name);
            onStatusChange?.({ isPending: false });
        }
        catch (error) {
            const message = error instanceof Error ? error.message : "Could not connect the Solana wallet.";
            onStatusChange?.({ isPending: false, error: message });
        }
        finally {
            setIsPending(false);
        }
    };
    return _jsxs("button", { type: "button", disabled: disabled || isPending, "aria-busy": isPending, onClick: () => void handleConnect(), children: [walletIcon ? _jsx("img", { src: walletIcon, alt: "", "aria-hidden": "true", width: 18, height: 18 }) : "◎", _jsxs("span", { className: UI_Comp__css.wallet_option_identity, children: [_jsx("span", { children: wallet.name.toLowerCase().includes("phantom") ? "Phantom" : wallet.name }), _jsx("span", { className: UI_Comp__css.choice_hint, children: "Solana" }), isLastUsed && _jsx("span", { className: UI_Comp__css.last_used_badge, children: "Last used" })] })] });
}
