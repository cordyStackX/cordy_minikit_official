"use client";
import React, { useEffect } from "react";
import { useConnect } from "wagmi";
import type { Connector } from "wagmi";
import Images from "../config/Image.json";
import { UI_Comp__css } from "../css";
import { isEvmEnvironmentConfigured } from "../config/walletConfig";

const ACTIVE_WALLET_SESSION_KEY = "cordy_minikit_active_wallet_session";
const ALWAYS_AVAILABLE_CONNECTOR_NAMES = new Set([
  "WalletConnect",
  "MetaMask",
  "Coinbase Wallet",
  "Trust Wallet",
]);

export default function WalletButton({
  onStatusChange,
  onBeforeConnect,
  connectorGroup = "all",
  searchTerm,
  disabled = false,
  hideCoinbaseWallet = false,
}: {
  onStatusChange?: (status: { isPending: boolean; error?: string }) => void;
  onBeforeConnect?: () => void | Promise<void>;
  connectorGroup?: "all" | "browser" | "walletconnect";
  searchTerm?: string;
  disabled?: boolean;
  hideCoinbaseWallet?: boolean;
}) {
  const { connectors, connectAsync } = useConnect();
  const [pendingConnector, setPendingConnector] = React.useState<Connector | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | undefined>(undefined);
  const [isConnecting, setIsConnecting] = React.useState(false);
  const normalizedSearchTerm = searchTerm?.trim().toLowerCase() ?? "";
  const visibleConnectors = connectors.filter((connector) => {
    if (hideCoinbaseWallet && connector.name.toLowerCase().includes("coinbase")) return false;
    const isWalletConnect = connector.name.toLowerCase().includes("walletconnect");
    const matchesGroup = connectorGroup === "walletconnect"
      ? isWalletConnect
      : connectorGroup === "browser" ? !isWalletConnect : true;
    return matchesGroup && (!normalizedSearchTerm || connector.name.toLowerCase().includes(normalizedSearchTerm));
  });

  useEffect(() => {
    onStatusChange?.({ isPending: isConnecting, error: errorMsg });
  }, [isConnecting, errorMsg, onStatusChange]);

  return (
    <>
      {visibleConnectors.length === 0 && normalizedSearchTerm && <p className={UI_Comp__css.wallet_search_empty} role="status">No wallets match “{searchTerm?.trim()}”.</p>}
      {visibleConnectors.map((connector) => (
        <WalletOption
          key={connector.uid}
          connector={connector}
          disabled={disabled || isConnecting}
          onClick={async () => {
            setIsConnecting(true);
            setErrorMsg(undefined);
            setPendingConnector(connector);
            try {
              await onBeforeConnect?.();
              if (!isEvmEnvironmentConfigured()) {
                throw new Error("EVM is not configured. Add an EVM network and at least one asset to the JSON passed to ProvidersClientWrapper.");
              }
              await connectAsync({ connector });
              if (typeof window !== "undefined") window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "evm");
            } catch (err) {
              setErrorMsg((err as Error)?.message || "Connection failed");
            } finally {
              setIsConnecting(false);
              setPendingConnector(null);
            }
          }}
          isPending={pendingConnector?.uid === connector.uid && isConnecting}
        />
      ))}
    </>
  );
}

function WalletOption({
  connector,
  disabled,
  onClick,
  isPending,
}: {
  connector: Connector;
  disabled: boolean;
  onClick: () => void;
  isPending: boolean;
}) {
  const [installed, setInstalled] = React.useState(true);
  const isTrustWallet = connector.name.toLowerCase().includes("trust");
  const isPhantom = connector.name.toLowerCase().includes("phantom");
  const imageSource = (isPhantom ? (Images as Record<string, string>).Phantom : undefined)
    || (Images as Record<string, string>)[connector.name]
    || (isTrustWallet ? (Images as Record<string, string>)["Trust Wallet"] : undefined);
  const [imageFailed, setImageFailed] = React.useState(false);
  const displayName = isTrustWallet ? "Trust Wallet" : connector.name;
  const fallbackInitial = displayName.trim().charAt(0).toUpperCase() || "?";

  useEffect(() => {
    void (async () => {
      try {
        if (connector.type !== "injected" || ALWAYS_AVAILABLE_CONNECTOR_NAMES.has(connector.name) || isTrustWallet) {
          setInstalled(true);
          return;
        }
        setInstalled(Boolean(await connector.getProvider()));
      } catch {
        setInstalled(false);
      }
    })();
  }, [connector, isTrustWallet]);

  return (
    <button type="button" disabled={!installed || disabled || isPending} aria-busy={isPending} onClick={onClick}>
      {imageSource && !imageFailed
        ? <img src={imageSource} alt="" aria-hidden="true" title={displayName} width={23} height={23} onError={() => setImageFailed(true)} />
        : <span className={UI_Comp__css.wallet_icon_fallback} aria-hidden="true">{fallbackInitial}</span>}
      {isTrustWallet ? "Trust Wallet" : connector.name === "WalletConnect" ? "WalletConnect" : !installed ? `${connector.name} (Not installed)` : connector.name}
    </button>
  );
}
