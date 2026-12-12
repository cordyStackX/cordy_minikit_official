'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useMemo } from 'react';
import { configureCordyAssets, mergeCordyConfig, } from './client/transfer';
import getConfig, { config as defaultConfig, setActiveWagmiConfig } from './config/walletConfig';
import { defineChain } from 'viem';
import dynamic from 'next/dynamic';
import { setConsPath } from './client/consRuntime';
// Dynamically import WalletProviders with SSR disabled
const WalletProviders = dynamic(() => import('./wagmi__providers'), {
    ssr: false,
});
export default function ProvidersClientWrapper({ children, assets, config, evm, nonEvm, non_evm, wallets, walletTheme, bridge, consPath, }) {
    const hasConfig = Boolean(assets || config || evm || nonEvm || non_evm || bridge || wallets || walletTheme);
    const resolvedAssets = useMemo(() => (hasConfig ? mergeCordyConfig({ assets, config, evm, nonEvm, non_evm, bridge, wallets, walletTheme }) : undefined), [hasConfig, assets, config, evm, nonEvm, non_evm, bridge, wallets, walletTheme]);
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
            showWalletConnectQrModal: resolvedAssets?.walletTheme === "theme-2",
        });
    }, [resolvedAssets?.networks, resolvedAssets?.walletConnectProjectId, resolvedAssets?.walletTheme]);
    useEffect(() => setActiveWagmiConfig(walletConfig), [walletConfig]);
    return _jsx(WalletProviders, { config: walletConfig, consPath: consPath, solanaChain: `solana:${resolvedAssets?.solanaNetwork?.cluster ?? "mainnet"}`, children: children });
}
