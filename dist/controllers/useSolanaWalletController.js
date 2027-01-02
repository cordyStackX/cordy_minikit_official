"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getWallets } from "@wallet-standard/app";
import { createSignInMessageText } from "@solana/wallet-standard-util";
import { setActiveSolanaAddress } from "../client/runtimeConfig";
const SOLANA_WALLET_STORAGE_KEY = "cordy_minikit_solana_wallet";
const ACTIVE_WALLET_SESSION_KEY = "cordy_minikit_active_wallet_session";
const LAST_USED_FAMILY_KEY = "cordy_minikit_last_used_family";
const LAST_USED_SOLANA_WALLET_KEY = "cordy_minikit_last_used_solana_wallet";
async function disconnectWallet(wallet) {
    if (!wallet)
        return;
    const feature = wallet.features["standard:disconnect"];
    let standardDisconnectError;
    if (feature) {
        try {
            await feature.disconnect();
        }
        catch (error) {
            standardDisconnectError = error;
        }
    }
    if (wallet.name.toLowerCase().includes("phantom") && typeof window !== "undefined") {
        const provider = window.phantom?.solana ?? (window.solana?.isPhantom ? window.solana : undefined);
        if (provider && provider.isConnected !== false) {
            try {
                await provider.disconnect();
                return;
            }
            catch (error) {
                if (!standardDisconnectError)
                    standardDisconnectError = error;
            }
        }
        else if (!standardDisconnectError) {
            return;
        }
    }
    if (standardDisconnectError)
        throw standardDisconnectError;
}
/** Disconnect the stored Wallet Standard wallet during SDK logout. */
export async function disconnectActiveSolanaWallet() {
    if (typeof window === "undefined")
        return;
    const storedName = window.localStorage.getItem(SOLANA_WALLET_STORAGE_KEY);
    if (!storedName)
        return;
    const wallet = getWallets().get().find((candidate) => candidate.name === storedName);
    await disconnectWallet(wallet);
}
/** Owns Wallet Standard discovery, connection state, reconnect, events, and signing. */
export function useSolanaWalletController(solanaChain) {
    const [wallets, setWallets] = useState([]);
    const [selection, setSelection] = useState(null);
    useEffect(() => {
        const registry = getWallets();
        const refresh = () => setWallets(registry.get().filter((wallet) => wallet.chains.includes(solanaChain)));
        refresh();
        const unregisterRegister = registry.on("register", refresh);
        const unregisterUnregister = registry.on("unregister", refresh);
        return () => { unregisterRegister(); unregisterUnregister(); };
    }, [solanaChain]);
    const connect = useCallback(async (name) => {
        const wallet = wallets.find((candidate) => candidate.name === name);
        if (!wallet)
            throw new Error("The selected Solana wallet is no longer available.");
        const feature = wallet.features["standard:connect"];
        if (!feature)
            throw new Error(`${wallet.name} does not support Wallet Standard connection.`);
        const result = await feature.connect();
        const account = result.accounts.find((candidate) => candidate.chains.includes(solanaChain));
        if (!account)
            throw new Error(`${wallet.name} returned no account for ${solanaChain}.`);
        setSelection({ wallet, account });
        setActiveSolanaAddress(account.address);
        window.localStorage.setItem(SOLANA_WALLET_STORAGE_KEY, wallet.name);
        window.localStorage.setItem(ACTIVE_WALLET_SESSION_KEY, "solana");
        window.localStorage.setItem(LAST_USED_FAMILY_KEY, "solana");
        window.localStorage.setItem(LAST_USED_SOLANA_WALLET_KEY, wallet.name);
    }, [solanaChain, wallets]);
    const disconnect = useCallback(async () => {
        const selected = selection?.wallet;
        try {
            await disconnectWallet(selected);
        }
        finally {
            setSelection(null);
            setActiveSolanaAddress(null);
            if (typeof window !== "undefined") {
                window.localStorage.removeItem(SOLANA_WALLET_STORAGE_KEY);
                window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
            }
        }
    }, [selection]);
    const signIn = useCallback(async (input) => {
        if (!selection)
            return undefined;
        const boundInput = { ...input, address: selection.account.address };
        const signInFeature = selection.wallet.features["solana:signIn"];
        if (signInFeature) {
            const offchainOption = signInFeature.version === "1.1.0" ? { useOffchainMessage: { messageVersion: 1 } } : {};
            const [output] = await signInFeature.signIn({ ...boundInput, ...offchainOption });
            return output;
        }
        const signMessageFeature = selection.account.features.includes("solana:signMessage")
            ? selection.wallet.features["solana:signMessage"]
            : undefined;
        if (!signMessageFeature)
            return undefined;
        const message = new TextEncoder().encode(createSignInMessageText(boundInput));
        const [signed] = await signMessageFeature.signMessage({ account: selection.account, message });
        return signed ? { account: selection.account, signedMessage: signed.signedMessage, signature: signed.signature } : undefined;
    }, [selection]);
    useEffect(() => {
        if (selection || typeof window === "undefined")
            return;
        const storedName = window.localStorage.getItem(SOLANA_WALLET_STORAGE_KEY);
        const wallet = wallets.find((candidate) => candidate.name === storedName);
        if (!wallet)
            return;
        const feature = wallet.features["standard:connect"];
        if (!feature)
            return;
        let active = true;
        void feature.connect({ silent: true }).then(({ accounts }) => {
            if (!active)
                return;
            const account = accounts.find((candidate) => candidate.chains.includes(solanaChain));
            if (account) {
                setSelection({ wallet, account });
                setActiveSolanaAddress(account.address);
            }
        }).catch(() => { });
        return () => { active = false; };
    }, [solanaChain, selection, wallets]);
    useEffect(() => {
        if (!selection)
            return;
        const events = selection.wallet.features["standard:events"];
        if (!events)
            return;
        return events.on("change", (change) => {
            const account = change.accounts?.find((candidate) => candidate.chains.includes(solanaChain));
            if (account) {
                setSelection({ wallet: selection.wallet, account });
                setActiveSolanaAddress(account.address);
            }
            else {
                setSelection(null);
                setActiveSolanaAddress(null);
                if (typeof window !== "undefined") {
                    window.localStorage.removeItem(SOLANA_WALLET_STORAGE_KEY);
                    window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);
                }
            }
        });
    }, [selection, solanaChain]);
    useEffect(() => {
        const handleDisconnect = () => {
            setSelection(null);
            setActiveSolanaAddress(null);
        };
        window.addEventListener("cordy:disconnect-solana-wallet", handleDisconnect);
        return () => window.removeEventListener("cordy:disconnect-solana-wallet", handleDisconnect);
    }, []);
    return useMemo(() => ({
        wallets,
        connected: Boolean(selection),
        address: selection?.account.address ?? null,
        account: selection?.account ?? null,
        connect,
        disconnect,
        signIn,
    }), [wallets, selection, connect, disconnect, signIn]);
}
