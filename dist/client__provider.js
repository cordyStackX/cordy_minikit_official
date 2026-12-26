'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from 'react';
import { configureCordyAssets, mergeCordyConfig, } from './client/transfer';
import getConfig, { config as defaultConfig, setActiveWagmiConfig } from './config/walletConfig';
import { defineChain } from 'viem';
import dynamic from 'next/dynamic';
import { setConsPath } from './client/consRuntime';
// Dynamically import WalletProviders with SSR disabled
const WalletProviders = dynamic(() => import('./wagmi__providers'), {
    ssr: false,
});
export default function ProvidersClientWrapper({ children, assets, config, evm, nonEvm, non_evm, wallets, walletTheme, postQuantum, bridge, consPath, }) {
    const hasConfig = Boolean(assets || config || evm || nonEvm || non_evm || bridge || wallets || walletTheme || postQuantum !== undefined);
    const resolvedAssets = useMemo(() => (hasConfig ? mergeCordyConfig({ assets, config, evm, nonEvm, non_evm, bridge, wallets, walletTheme, postQuantum }) : undefined), [hasConfig, assets, config, evm, nonEvm, non_evm, bridge, wallets, walletTheme, postQuantum]);
    const [isCompactViewport, setIsCompactViewport] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 790px)").matches);
    useEffect(() => {
        const mediaQuery = window.matchMedia("(max-width: 790px)");
        const updateViewport = () => setIsCompactViewport(mediaQuery.matches);
        mediaQuery.addEventListener("change", updateViewport);
        return () => mediaQuery.removeEventListener("change", updateViewport);
    }, []);
    if (resolvedAssets)
        configureCordyAssets({ assets: resolvedAssets });
    setConsPath(consPath);
    const walletConfig = useMemo(() => {
        const networks = resolvedAssets?.networks ?? [];
        if (networks.length === 0)
            return defaultConfig;
        const customChains = Object.fromEntries(networks.map((network) => [
            String(network.chainId),
            defineChain({
                id: network.chainId,
                name: network.name,
                nativeCurrency: network.nativeCurrency,
                rpcUrls: { default: { http: [network.rpcUrl] } },
                ...(network.blockExplorerUrl
                    ? { blockExplorers: { default: { name: `${network.name} Explorer`, url: network.blockExplorerUrl } } }
                    : {}),
            }),
        ]));
        return getConfig(customChains, {
            walletConnectProjectId: resolvedAssets?.walletConnectProjectId,
            showWalletConnectQrModal: resolvedAssets?.walletTheme === "theme-2" || isCompactViewport,
        });
    }, [resolvedAssets?.networks, resolvedAssets?.walletConnectProjectId, resolvedAssets?.walletTheme, isCompactViewport]);
    useEffect(() => setActiveWagmiConfig(walletConfig), [walletConfig]);
    return _jsx(WalletProviders, { config: walletConfig, consPath: consPath, solanaChain: `solana:${resolvedAssets?.solanaNetwork?.cluster ?? "mainnet"}`, bridgeRoutes: resolvedAssets?.bridge?.routes, children: children });
}
