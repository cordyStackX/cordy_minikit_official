"use client";

import { useEffect, useState } from "react";
import { getCordyRuntimeConfig } from "../client/runtimeConfig";

type ExplorerListing = { name?: unknown; image_id?: unknown };
type ExplorerWalletResponse = { listings?: Record<string, ExplorerListing> };
const iconsByProject = new Map<string, Promise<Record<string, string>>>();

export function normalizeWalletName(name: string): string {
  return name.toLowerCase().replace(/\bwallet\b/g, "").replace(/[^a-z0-9]/g, "");
}

function loadWalletIcons(projectId: string): Promise<Record<string, string>> {
  const cached = iconsByProject.get(projectId);
  if (cached) return cached;
  const request = fetch(`https://explorer-api.walletconnect.com/v3/wallets?projectId=${encodeURIComponent(projectId)}`)
    .then(async (response) => {
      if (!response.ok) throw new Error("WalletConnect Explorer request failed.");
      const data = await response.json() as ExplorerWalletResponse;
      const icons: Record<string, string> = {};
      for (const listing of Object.values(data.listings ?? {})) {
        if (typeof listing.name !== "string" || typeof listing.image_id !== "string") continue;
        icons[normalizeWalletName(listing.name)] = `https://explorer-api.walletconnect.com/v3/logo/md/${encodeURIComponent(listing.image_id)}?projectId=${encodeURIComponent(projectId)}`;
      }
      return icons;
    })
    .catch(() => ({}));
  iconsByProject.set(projectId, request);
  return request;
}

export function getExplorerWalletIcon(icons: Record<string, string>, walletName: string): string | undefined {
  return icons[normalizeWalletName(walletName)];
}

export function useWalletConnectExplorerIcons(): Record<string, string> {
  const config = getCordyRuntimeConfig();
  const evmProjectId = config?.walletConnectProjectId;
  const stellarProjectId = config?.stellarWalletConnectProjectId ?? evmProjectId;
  const [icons, setIcons] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    setIcons({});
    const projectIds = [...new Set([evmProjectId, stellarProjectId].filter((value): value is string => Boolean(value)))];
    if (!projectIds.length) return () => { active = false; };
    void Promise.all(projectIds.map(loadWalletIcons)).then((results) => {
      if (!active) return;
      setIcons(Object.assign({}, ...results));
    });
    return () => { active = false; };
  }, [evmProjectId, stellarProjectId]);

  return icons;
}
