"use client";
import { useEffect, useState } from "react";
import { getCordyRuntimeConfig } from "../client/runtimeConfig";
const iconsByProject = new Map();
export function normalizeWalletName(name) {
    return name.toLowerCase().replace(/\bwallet\b/g, "").replace(/[^a-z0-9]/g, "");
}
function loadWalletIcons(projectId) {
    const cached = iconsByProject.get(projectId);
    if (cached)
        return cached;
    const request = fetch(`https://explorer-api.walletconnect.com/v3/wallets?projectId=${encodeURIComponent(projectId)}`)
        .then(async (response) => {
        if (!response.ok)
            throw new Error("WalletConnect Explorer request failed.");
        const data = await response.json();
        const icons = {};
        for (const listing of Object.values(data.listings ?? {})) {
            if (typeof listing.name !== "string" || typeof listing.image_id !== "string")
                continue;
            icons[normalizeWalletName(listing.name)] = `https://explorer-api.walletconnect.com/v3/logo/md/${encodeURIComponent(listing.image_id)}?projectId=${encodeURIComponent(projectId)}`;
        }
        return icons;
    })
        .catch(() => ({}));
    iconsByProject.set(projectId, request);
    return request;
}
export function getExplorerWalletIcon(icons, walletName) {
    return icons[normalizeWalletName(walletName)];
}
export function useWalletConnectExplorerIcons() {
    const config = getCordyRuntimeConfig();
    const evmProjectId = config?.walletConnectProjectId;
    const stellarProjectId = config?.stellarWalletConnectProjectId ?? evmProjectId;
    const [icons, setIcons] = useState({});
    useEffect(() => {
        let active = true;
        setIcons({});
        const projectIds = [...new Set([evmProjectId, stellarProjectId].filter((value) => Boolean(value)))];
        if (!projectIds.length)
            return () => { active = false; };
        void Promise.all(projectIds.map(loadWalletIcons)).then((results) => {
            if (!active)
                return;
            setIcons(Object.assign({}, ...results));
        });
        return () => { active = false; };
    }, [evmProjectId, stellarProjectId]);
    return icons;
}
