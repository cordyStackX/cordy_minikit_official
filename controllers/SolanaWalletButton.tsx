"use client";

import { useState } from "react";
import type { Wallet } from "@wallet-standard/base";
import Images from "../config/Image.json";
import { UI_Comp__css } from "../css";
import { useSolanaWallet } from "../wagmi__providers";

export default function SolanaWalletButton({ wallet, disabled = false, onStatusChange, onBeforeConnect }: {
  wallet: Wallet;
  disabled?: boolean;
  onStatusChange?: (status: { isPending: boolean; error?: string }) => void;
  onBeforeConnect?: () => void | Promise<void>;
}) {
  const { connect } = useSolanaWallet();
  const [isPending, setIsPending] = useState(false);
  const walletIcon = wallet.name.toLowerCase().includes("phantom")
    ? (Images as Record<string, string>).Phantom
    : wallet.icon;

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
    {wallet.name} <span className={UI_Comp__css.choice_hint}>Solana</span>
  </button>;
}
