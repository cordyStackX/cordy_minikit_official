"use client";
import { useWalletModal, useStellarWallet } from "../wagmi__providers";
import { requestConsDisconnect } from "../client/consRuntime";
import { setActiveSolanaAddress } from "../client/runtimeConfig";
const ACTIVE_WALLET_SESSION_KEY = "cordy_minikit_active_wallet_session";
const STELLAR_WALLET_SOURCE_KEY = "cordy_minikit_stellar_wallet_source";
const STELLAR_WALLET_STORAGE_KEY = "cordy_minikit_stellar_wallet";
const SOLANA_WALLET_STORAGE_KEY = "cordy_minikit_solana_wallet";
async function revokeAllEvm() {
    const { disconnect } = await import("wagmi/actions");
    const { getActiveWagmiConfig } = await import("../config/walletConfig");
    const config = getActiveWagmiConfig();
    // 1. Revoke browser extensions
    for (const connector of config.connectors) {
        if (connector.type === "walletConnect")
            continue;
        try {
            const provider = (await connector.getProvider());
            if (!provider?.request)
                continue;
            const accounts = await provider.request({ method: "eth_accounts" });
            if (!accounts?.length)
                continue;
            await provider.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] });
        }
        catch (err) {
            console.warn(`Could not revoke ${connector.name}:`, err);
        }
    }
    // 2. Disconnect what wagmi tracks
    for (const { connector } of Array.from(config.state.connections.values())) {
        try {
            await disconnect(config, { connector });
        }
        catch (err) {
            console.warn(`Could not disconnect ${connector.name}:`, err);
        }
    }
    // 3. End any leftover WalletConnect session (the phone app)
    for (const connector of config.connectors) {
        if (connector.type !== "walletConnect")
            continue;
        const provider = (await connector.getProvider());
        if (provider?.session)
            await provider.disconnect();
    }
}
async function disconnectVarialWallet() {
    if (window.localStorage.getItem(STELLAR_WALLET_SOURCE_KEY) !== "extension")
        return;
    const { disconnect } = await import("@stellar/varial-sdk");
    const result = await disconnect();
    if (result.error)
        throw result.error;
}
async function disconnectStellarMobile() {
    const { disconnectPairedStellarMobileWallet } = await import("./useMobileWalletPairing");
    await disconnectPairedStellarMobileWallet();
}
async function disconnectSolana() {
    const { disconnectActiveSolanaWallet } = await import("./useSolanaWalletController");
    await disconnectActiveSolanaWallet();
}
export async function disconnectAllWallets() {
    const results = await Promise.allSettled([
        revokeAllEvm(),
        disconnectVarialWallet(),
        disconnectStellarMobile(),
        disconnectSolana(),
    ]);
    results.forEach((r) => r.status === "rejected" && console.warn("Wallet disconnect failed:", r.reason));
    [ACTIVE_WALLET_SESSION_KEY, STELLAR_WALLET_SOURCE_KEY, STELLAR_WALLET_STORAGE_KEY, SOLANA_WALLET_STORAGE_KEY]
        .forEach((key) => window.localStorage.removeItem(key));
    setActiveSolanaAddress(null);
    window.dispatchEvent(new Event("cordy:disconnect-stellar-wallet"));
    window.dispatchEvent(new Event("cordy:disconnect-solana-wallet"));
    return results.every((r) => r.status === "fulfilled");
}
export function reloadBrowserAfterDisconnect() {
    if (typeof window !== "undefined")
        window.setTimeout(() => window.location.reload(), 0);
}
export default function useDisconnectWallets() {
    const { closeModal, consSession, consSessionEnabled, consPath } = useWalletModal();
    const { clearStellarWallet } = useStellarWallet();
    const run = async (wallets, closeAfter, reloadAfter = false) => {
        try {
            const sessionCleanup = consSession || consSessionEnabled
                ? requestConsDisconnect(consPath)
                : Promise.resolve(true);
            const walletCleanup = wallets().then((result) => result !== false);
            const [sessionOk, walletOk] = await Promise.all([sessionCleanup, walletCleanup]);
            window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
            if (closeAfter)
                closeModal();
            if (reloadAfter)
                reloadBrowserAfterDisconnect();
            return sessionOk && walletOk;
        }
        catch (err) {
            console.error("Failed to disconnect:", err);
            if (reloadAfter)
                reloadBrowserAfterDisconnect();
            return false;
        }
    };
    const disconnectEVM = (closeAfter = true) => run(revokeAllEvm, closeAfter);
    const disconnectStellar = (closeAfter = true) => run(async () => {
        await disconnectVarialWallet().catch(() => undefined);
        await disconnectStellarMobile();
        clearStellarWallet();
    }, closeAfter);
    const disconnectAll = (closeAfter = true, reloadAfter = false) => run(async () => {
        const ok = await disconnectAllWallets();
        clearStellarWallet();
        return ok;
    }, closeAfter, reloadAfter);
    return { disconnectEVM, disconnectStellar, disconnectAll };
}
