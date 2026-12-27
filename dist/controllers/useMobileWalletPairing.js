"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { getCordyRuntimeConfig } from "../client/runtimeConfig";
let stellarWalletConnectModule = null;
let stellarWalletConnectProjectId = null;
let stellarWalletConnectAppKitOpen = null;
let stellarPairingReloadTimer = null;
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
async function fetchVarialWalletId(projectId) {
    try {
        const response = await fetch(`https://explorer-api.walletconnect.com/v3/wallets?projectId=${encodeURIComponent(projectId)}&search=Varial`);
        if (!response.ok)
            return undefined;
        const data = await response.json();
        const entries = Object.values(data.listings ?? {});
        const exact = entries.find((entry) => entry.name?.trim().toLowerCase() === "varial");
        return exact?.id ?? entries[0]?.id;
    }
    catch {
        return undefined;
    }
}
export function useMobileWalletPairing(enabled, autoStart = true) {
    const [state, setState] = useState(() => getPairedStellarMobileAddress() ? "paired" : "idle");
    const [qrImage, setQrImage] = useState();
    const [pairingUri, setPairingUri] = useState();
    const [address, setAddress] = useState(() => getPairedStellarMobileAddress() ?? undefined);
    const [error, setError] = useState();
    const [startRequest, setStartRequest] = useState(0);
    const pairingGeneration = useRef(0);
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
        const resetAfterDisconnect = () => {
            if (getPairedStellarMobileAddress())
                return;
            pairingGeneration.current += 1;
            setState("idle");
            setQrImage(undefined);
            setPairingUri(undefined);
            setAddress(undefined);
            setError(undefined);
            if (!autoStart)
                setStartRequest(0);
        };
        window.addEventListener(MOBILE_STELLAR_PAIRING_EVENT, resetAfterDisconnect);
        return () => window.removeEventListener(MOBILE_STELLAR_PAIRING_EVENT, resetAfterDisconnect);
    }, [autoStart]);
    useEffect(() => {
        let active = true;
        const generation = ++pairingGeneration.current;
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
        const existingPairedAddress = getPairedStellarMobileAddress();
        if (enabled && existingPairedAddress && startRequest === 0) {
            setAddress(existingPairedAddress);
            setState("paired");
            return () => { active = false; };
        }
        setQrImage(undefined);
        setPairingUri(undefined);
        setAddress(undefined);
        setError(undefined);
        if (!enabled || (!autoStart && startRequest === 0)) {
            setState("idle");
            if (!enabled && !autoStart && startRequest !== 0)
                setStartRequest(0);
            return () => { active = false; };
        }
        setState("starting");
        const start = async () => {
            const config = getCordyRuntimeConfig();
            const projectId = config?.stellarWalletConnectProjectId ?? config?.walletConnectProjectId;
            if (!projectId)
                throw new Error("Add walletConnectProjectId or stellarWalletConnectProjectId to the Cordy config to enable Stellar mobile pairing.");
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
                const varialWalletId = await fetchVarialWalletId(projectId);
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
                    ...(varialWalletId
                        ? {
                            appKitOptions: {
                                includeWalletIds: [varialWalletId],
                                featuredWalletIds: [varialWalletId],
                                allWallets: "HIDE",
                            },
                        }
                        : {}),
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
            let sessionApproved = false;
            const openMobileWalletPicker = (...args) => {
                mobilePickerOpened = true;
                if (stellarPairingReloadTimer !== null) {
                    clearTimeout(stellarPairingReloadTimer);
                    stellarPairingReloadTimer = null;
                }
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
            const unsubscribeModalState = module.modal.subscribeState(({ open }) => {
                if (open || !mobilePickerOpened || sessionApproved || !active)
                    return;
                mobilePickerOpened = false;
                setPairingUri(undefined);
                setQrImage(undefined);
                setError(undefined);
                setState("idle");
                if (stellarPairingReloadTimer !== null) {
                    clearTimeout(stellarPairingReloadTimer);
                    stellarPairingReloadTimer = null;
                }
                window.location.reload();
            });
            // Use the same responsive decision as the wallet UI. Desktop stays on
            // Cordy's embedded QR; only phone layout opens the WalletConnect picker.
            module.modal.open = autoStart ? suppressDesktopPicker : openMobileWalletPicker;
            dispose = () => {
                unsubscribeModalState();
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
                sessionApproved = true;
            }
            const accountEntry = session.namespaces.stellar?.accounts?.find((entry) => entry.startsWith(`${targetChain}:`));
            const accountParts = accountEntry?.split(":");
            const account = accountParts?.[accountParts.length - 1];
            if (!account)
                throw new Error("The Stellar wallet approved pairing without a Stellar account.");
            connectedTopic = session.topic;
            if (!connectedTopic)
                throw new Error("The Stellar wallet session was not registered after pairing.");
            if (!active || generation !== pairingGeneration.current) {
                if (!existingSession)
                    await module.closeSession(connectedTopic, "Cordy wallet dialog closed");
                return;
            }
            pairedStellarMobileSession = { module, topic: connectedTopic, address: account, networkPassphrase: expectedNetworkPassphrase, targetChain };
            window.localStorage.setItem(MOBILE_STELLAR_SOURCE_KEY, "walletconnect");
            window.dispatchEvent(new Event(MOBILE_STELLAR_PAIRING_EVENT));
            setPairingUri("");
            setAddress(account);
            if (stellarPairingReloadTimer !== null) {
                clearTimeout(stellarPairingReloadTimer);
                stellarPairingReloadTimer = null;
            }
            setState("paired");
        };
        void start().catch((cause) => {
            if (!active || generation !== pairingGeneration.current)
                return;
            setError(cause instanceof Error ? cause.message : "Mobile wallet pairing failed.");
            setState("error");
            if (!autoStart)
                window.location.reload();
        });
        return () => {
            active = false;
            pairingGeneration.current += 1;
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
        connect: () => {
            if (stellarPairingReloadTimer !== null) {
                clearTimeout(stellarPairingReloadTimer);
                stellarPairingReloadTimer = null;
            }
            setStartRequest((current) => current + 1);
        },
    };
}
