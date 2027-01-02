"use client";

import { useState } from "react";
import type { Wallet } from "@wallet-standard/base";
import { UI_Comp__css } from "../css";
import { useSolanaWallet } from "../wagmi__providers";
import { getExplorerWalletIcon, useWalletConnectExplorerIcons } from "./useWalletConnectExplorerIcons";

export default function SolanaWalletButton({ wallet, disabled = false, isLastUsed = false, onStatusChange, onBeforeConnect }: {
  wallet: Wallet;
  disabled?: boolean;
  isLastUsed?: boolean;
  onStatusChange?: (status: { isPending: boolean; error?: string }) => void;
  onBeforeConnect?: () => void | Promise<void>;
}) {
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
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not connect the Solana wallet.";
      onStatusChange?.({ isPending: false, error: message });
    } finally {
      setIsPending(false);
    }
  };

  return <button type="button" disabled={disabled || isPending} aria-busy={isPending} onClick={() => void handleConnect()}>
    {walletIcon ? <img src={walletIcon} alt="" aria-hidden="true" width={18} height={18} /> : "◎"}
    <span className={UI_Comp__css.wallet_option_identity}>
      <span>{wallet.name.toLowerCase().includes("phantom") ? "Phantom" : wallet.name}</span>
      {isLastUsed && <span className={UI_Comp__css.last_used_badge}>Last used</span>}
      <span className={UI_Comp__css.choice_hint}>Solana</span>
    </span>
  </button>;
}
