"use client";
import { useCallback, useEffect, useState } from "react";
import { getCordyRuntimeConfig } from "../client/runtimeConfig";
let stellarWalletConnectModule = null;
let stellarWalletConnectProjectId = null;
let stellarWalletConnectAppKitOpen = null;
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
    const signed = await paired.module.signClient.request({
        topic: paired.topic,
        chainId: paired.targetChain,
        request: { method: "stellar_signMessage", params: { message } },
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
export function useMobileWalletPairing(enabled, autoStart = true) {
    const [state, setState] = useState("idle");
    const [qrImage, setQrImage] = useState();
    const [pairingUri, setPairingUri] = useState();
    const [address, setAddress] = useState();
    const [error, setError] = useState();
    const [startRequest, setStartRequest] = useState(0);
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
        if (!enabled || (!autoStart && startRequest === 0)) {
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
                stellarWalletConnectAppKitOpen = stellarWalletConnectModule.modal.open.bind(stellarWalletConnectModule.modal);
                stellarWalletConnectProjectId = projectId;
            }
            const module = stellarWalletConnectModule;
            if (!stellarWalletConnectAppKitOpen) {
                stellarWalletConnectAppKitOpen = module.modal.open.bind(module.modal);
            }
            const appKitOpen = stellarWalletConnectAppKitOpen;
            module.wcParams.allowedChains = [targetChain];
            let connectedTopic;
            let mobilePickerOpened = false;
            const openMobileWalletPicker = (...args) => {
                mobilePickerOpened = true;
                if (active)
                    setState("waiting");
                return appKitOpen(...args);
            };
            const suppressDesktopPicker = (async () => undefined);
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
            // Use the same responsive decision as the wallet UI. Desktop stays on
            // Cordy's embedded QR; only phone layout opens the WalletConnect picker.
            module.modal.open = autoStart ? suppressDesktopPicker : openMobileWalletPicker;
            dispose = () => {
                module.modal.open = appKitOpen;
                module.modal.close();
            };
            // Existing sessions do not need a new picker. New sessions use SignClient
            // directly so Stellar Wallets Kit cannot open a second desktop AppKit QR.
            const existingSession = (await module.getSessions()).filter((candidate) => candidate.namespaces.stellar?.accounts?.some((entry) => entry.startsWith(`${targetChain}:`))).pop();
            let session = existingSession;
            if (!session) {
                module.modal.open = autoStart ? suppressDesktopPicker : openMobileWalletPicker;
                const connection = await module.signClient.connect({
                    requiredNamespaces: {
                        stellar: { methods: ["stellar_signXDR"], chains: [targetChain], events: [] },
                    },
                    optionalNamespaces: {
                        stellar: {
                            methods: ["stellar_signAndSubmitXDR", "stellar_signAuthEntry", "stellar_signMessage"],
                            chains: [targetChain],
                            events: [],
                        },
                    },
                });
                if (connection.uri) {
                    if (autoStart) {
                        setQrImage(undefined);
                        setPairingUri(connection.uri);
                        setState("waiting");
                    }
                    else if (!mobilePickerOpened) {
                        void openMobileWalletPicker({ uri: connection.uri });
                    }
                }
                session = await connection.approval();
            }
            const accountEntry = session.namespaces.stellar?.accounts?.find((entry) => entry.startsWith(`${targetChain}:`));
            const accountParts = accountEntry?.split(":");
            const account = accountParts?.[accountParts.length - 1];
            if (!account)
                throw new Error("The Stellar wallet approved pairing without a Stellar account.");
            connectedTopic = session.topic;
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
    }, [enabled, autoStart, startRequest]);
    return {
        state,
        qrImage,
        pairingUri,
        address,
        error,
        signStellarChallenge,
        connect: () => setStartRequest((current) => current + 1),
    };
}
