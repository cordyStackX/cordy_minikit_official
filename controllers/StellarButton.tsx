"use client";

import { useState } from "react";
import {
  requestAccess,
  getNetworkDetails,
  isConnected,
} from "@stellar/varial-sdk";
import Images from "../config/Image.json";
import { UI_Comp__css } from "../css";
import { isStellarEnvironmentConfigured } from "./loadStellarBalance";

const VARIAL_DOWNLOAD_URL = "https://www.freighter.app/";

function isMobileDevice() {
  if (typeof navigator === "undefined") return false;

  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

export default function StellarWalletButton({
  onConnect,
  onStatusChange,
  onBeforeConnect,
  disabled = false,
}: {
  onConnect?: (address: string) => void;
  onBeforeConnect?: () => void | Promise<void>;
  disabled?: boolean;
  onStatusChange?: (status: {
    isPending: boolean;
    error?: string;
    address?: string;
    network?: string;
  }) => void;
}) {
  const [address, setAddress] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | undefined>();
  const [network, setNetwork] = useState<string | undefined>();
  const [imageFailed, setImageFailed] = useState(false);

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
    } catch (err) {
      const message = err instanceof Error ? err.message : "Varial connection failed";
      console.error("Varial error:", err);
      setErrorMsg(message);
      onStatusChange?.({ isPending: false, error: message });
    } finally {
      setIsPending(false);
    }
  };

  return (
    <button onClick={connect} disabled={disabled || isPending} aria-busy={isPending}>
      {Images.Varial && !imageFailed ? (
        <img
          src={Images.Varial}
          alt=""
          aria-hidden="true"
          title="Varial"
          width={18}
          height={18}
          onError={() => setImageFailed(true)}
        />
      ) : <span className={UI_Comp__css.wallet_icon_fallback} aria-hidden="true">V</span>}
      {isPending || !address
        ? <><span>Varial</span><span className={UI_Comp__css.choice_hint}>Stellar</span></>
        : `Connected: ${address.slice(0, 6)}...`}
    </button>
  );
}
