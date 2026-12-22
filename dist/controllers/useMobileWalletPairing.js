"use client";
import { useCallback, useEffect, useState } from "react";
import { getCordyRuntimeConfig } from "../client/runtimeConfig";
let stellarWalletConnectModule = null;
let stellarWalletConnectProjectId = null;
let pairedStellarMobileSession = null;
export const MOBILE_STELLAR_SOURCE_KEY = "cordy_minikit_stellar_wallet_source";
export const MOBILE_STELLAR_PAIRING_EVENT = "cordy:mobile-stellar-pairing-changed";
export function getPairedStellarMobileAddress() {
    return pairedStellarMobileSession?.address ?? null;
}
export async function signWithPairedStellarMobileWallet(xdr, networkPassphrase, address, requestLabel = "stellar") {
    const paired = pairedStellarMobileSession;
    if (!paired || paired.address !== address)
        return null;
    if (paired.networkPassphrase !== networkPassphrase)
        throw new Error("The Stellar transaction network does not match the paired Varial wallet.");
    const session = (await paired.module.getSessions()).find((candidate) => candidate.topic === paired.topic);
    if (!session)
        throw new Error("The paired Varial WalletConnect session is no longer active. Reconnect the wallet.");
    console.log(`[${requestLabel}] sending stellar_signXDR`);
    const response = await paired.module.signClient.request({
        topic: session.topic,
        chainId: paired.targetChain,
        request: { method: "stellar_signXDR", params: { xdr } },
    });
    console.log(requestLabel === "sep10" ? "[sep10] got response" : "[stellar] got stellar_signXDR response", response);
    if (typeof response?.signedXDR !== "string" || !response.signedXDR)
        throw new Error("Varial did not return a signed Stellar transaction.");
    return response.signedXDR;
}
export async function signMessageWithPairedStellarMobileWallet(message, address) {
    const paired = pairedStellarMobileSession;
    if (!paired || paired.address !== address)
        return null;
    const signed = await paired.module.signMessage(message, {
        networkPassphrase: paired.networkPassphrase,
        address,
    });
    if ((signed.signerAddress && signed.signerAddress !== address) || !signed.signedMessage)
        throw new Error("The paired Stellar wallet did not return a signature for this account.");
    return signed.signedMessage;
}
export async function disconnectPairedStellarMobileWallet() {
    const paired = pairedStellarMobileSession;
    pairedStellarMobileSession = null;
    if (typeof window !== "undefined") {
        window.localStorage.removeItem(MOBILE_STELLAR_SOURCE_KEY);
        window.dispatchEvent(new Event(MOBILE_STELLAR_PAIRING_EVENT));
    }
    if (paired)
        await paired.module.closeSession(paired.topic, "Cordy wallet disconnected").catch(() => undefined);
}
export function useMobileWalletPairing(enabled) {
    const [state, setState] = useState("idle");
    const [qrImage, setQrImage] = useState();
    const [pairingUri, setPairingUri] = useState();
    const [address, setAddress] = useState();
    const [error, setError] = useState();
    const signStellarChallenge = useCallback(async (xdr, networkPassphrase) => {
        const paired = pairedStellarMobileSession;
        if (!paired)
            throw new Error("The Stellar mobile wallet session is not ready to sign.");
        const signedXDR = await signWithPairedStellarMobileWallet(xdr, networkPassphrase, paired.address, "sep10");
        if (!signedXDR)
            throw new Error("The Stellar mobile wallet session is not ready to sign.");
        return signedXDR;
    }, []);
    useEffect(() => {
        let active = true;
        let dispose;
        let imageUrl;
        const setImage = (blob) => {
            if (!active)
                return;
            if (imageUrl)
                URL.revokeObjectURL(imageUrl);
            imageUrl = URL.createObjectURL(blob instanceof Blob ? blob : new Blob([new Uint8Array(blob)]));
            setQrImage(imageUrl);
        };
        setQrImage(undefined);
        setPairingUri(undefined);
        setAddress(undefined);
        setError(undefined);
        if (!enabled) {
            setState("idle");
            return () => { active = false; };
        }
        setState("starting");
        const start = async () => {
            const config = getCordyRuntimeConfig();
            const projectId = config?.stellarWalletConnectProjectId;
            if (!projectId)
                throw new Error("Add a separate stellarWalletConnectProjectId to the Cordy config to enable Stellar mobile pairing.");
            if (projectId === config?.walletConnectProjectId)
                throw new Error("Use a separate WalletConnect project ID for Stellar and EVM.");
            const [{ WalletConnectModule, WalletConnectTargetChain }] = await Promise.all([
                import("@creit.tech/stellar-wallets-kit/modules/wallet-connect"),
            ]);
            const testnet = config?.stellarNetwork?.networkPassphrase?.toLowerCase().includes("test") ?? false;
            const targetChain = testnet ? WalletConnectTargetChain.TESTNET : WalletConnectTargetChain.PUBLIC;
            const expectedNetworkPassphrase = config?.stellarNetwork?.networkPassphrase;
            if (!expectedNetworkPassphrase)
                throw new Error("Configure stellarNetwork.networkPassphrase before using Stellar QR sign-in.");
            if (stellarWalletConnectModule && stellarWalletConnectProjectId !== projectId) {
                throw new Error("Stellar WalletConnect was already initialized with a different project ID. Reload after updating the Cordy config.");
            }
            if (!stellarWalletConnectModule) {
                console.log("[stellar] creating WalletConnectModule and isolated Core");
                stellarWalletConnectModule = new WalletConnectModule({
                    projectId,
                    allowedChains: [targetChain],
                    metadata: {
                        name: "Cordy Minikit",
                        description: "Connect a Stellar wallet to Cordy Minikit",
                        url: window.location.origin,
                        icons: [],
                    },
                    signClientOptions: { projectId, customStoragePrefix: "cordy-stellar-walletconnect" },
                });
                stellarWalletConnectProjectId = projectId;
            }
            const module = stellarWalletConnectModule;
            module.wcParams.allowedChains = [targetChain];
            let connectedTopic;
            dispose = () => {
                module.modal.close();
            };
            const openCustomQr = ({ uri }) => {
                if (active && uri) {
                    setQrImage(undefined);
                    setState("waiting");
                    setPairingUri(uri);
                }
            };
            // Keep the kit's transport and session handling while displaying its URI in Cordy's own panel.
            for (let attempt = 0; attempt < 100 && active && !(await module.isAvailable()); attempt++) {
                await new Promise((resolve) => window.setTimeout(resolve, 50));
            }
            if (!active) {
                module.modal.close();
                return;
            }
            if (!(await module.isAvailable()))
                throw new Error("Stellar WalletConnect could not initialize.");
            module.modal.open = openCustomQr;
            // Keep Cordy's QR panel while letting the wallet kit register its session.
            const existingSession = (await module.getSessions()).filter((candidate) => candidate.namespaces.stellar?.accounts?.some((entry) => entry.startsWith(`${targetChain}:`))).pop();
            const existingAccount = existingSession?.namespaces.stellar?.accounts?.[0]?.split(":");
            const accountFromSession = existingAccount?.[existingAccount.length - 1];
            const account = accountFromSession || (await module.getAddress()).address;
            if (!account)
                throw new Error("The Stellar wallet approved pairing without a Stellar account.");
            const session = (await module.getSessions()).filter((candidate) => candidate.namespaces.stellar?.accounts?.some((entry) => {
                const accountParts = entry.split(":");
                return accountParts[accountParts.length - 1] === account;
            })).pop();
            connectedTopic = session?.topic;
            if (!connectedTopic)
                throw new Error("The Stellar wallet session was not registered after pairing.");
            if (!active) {
                if (!existingSession)
                    await module.closeSession(connectedTopic, "Cordy wallet dialog closed");
                return;
            }
            pairedStellarMobileSession = { module, topic: connectedTopic, address: account, networkPassphrase: expectedNetworkPassphrase, targetChain };
            window.localStorage.setItem(MOBILE_STELLAR_SOURCE_KEY, "walletconnect");
            window.dispatchEvent(new Event(MOBILE_STELLAR_PAIRING_EVENT));
            setPairingUri("");
            setAddress(account);
            setState("paired");
        };
        void start().catch((cause) => {
            if (!active)
                return;
            setError(cause instanceof Error ? cause.message : "Mobile wallet pairing failed.");
            setState("error");
        });
        return () => {
            active = false;
            dispose?.();
            if (imageUrl)
                URL.revokeObjectURL(imageUrl);
        };
    }, [enabled]);
    return { state, qrImage, pairingUri, address, error, signStellarChallenge };
}
