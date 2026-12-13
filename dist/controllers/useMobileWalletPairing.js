"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { getCordyRuntimeConfig } from "../client/runtimeConfig";
const STELLAR_SIGNATURE_TIMEOUT_MS = 90000;
function signWithTimeout(sign) {
    return new Promise((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error("Varial did not return the signed SEP-10 challenge within 90 seconds. Reopen the QR pairing and try again.")), STELLAR_SIGNATURE_TIMEOUT_MS);
        sign().then((value) => { window.clearTimeout(timeout); resolve(value); }, (error) => { window.clearTimeout(timeout); reject(error); });
    });
}
export function useMobileWalletPairing(enabled) {
    const [state, setState] = useState("idle");
    const [qrImage, setQrImage] = useState();
    const [pairingUri, setPairingUri] = useState();
    const [address, setAddress] = useState();
    const [error, setError] = useState();
    const [retryCount, setRetryCount] = useState(0);
    const stellarChallengeSigner = useRef(null);
    const retry = useCallback(() => setRetryCount((value) => value + 1), []);
    const signStellarChallenge = useCallback(async (xdr, networkPassphrase) => {
        const signer = stellarChallengeSigner.current;
        if (!signer)
            throw new Error("The Stellar mobile wallet session is not ready to sign.");
        return signer(xdr, networkPassphrase);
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
        stellarChallengeSigner.current = null;
        if (!enabled) {
            setState("idle");
            return () => { active = false; };
        }
        setState("starting");
        const start = async () => {
            const config = getCordyRuntimeConfig();
            const projectId = config?.walletConnectProjectId;
            if (!projectId)
                throw new Error("Add walletConnectProjectId to the Cordy config to enable mobile pairing.");
            const [{ WalletConnectModule, WalletConnectTargetChain }] = await Promise.all([
                import("@creit.tech/stellar-wallets-kit/modules/wallet-connect"),
            ]);
            const testnet = config?.stellarNetwork?.networkPassphrase?.toLowerCase().includes("test") ?? false;
            const targetChain = testnet ? WalletConnectTargetChain.TESTNET : WalletConnectTargetChain.PUBLIC;
            const expectedNetworkPassphrase = config?.stellarNetwork?.networkPassphrase;
            if (!expectedNetworkPassphrase)
                throw new Error("Configure stellarNetwork.networkPassphrase before using Stellar QR sign-in.");
            const module = new WalletConnectModule({
                projectId,
                allowedChains: [targetChain],
                metadata: {
                    name: "Cordy Minikit",
                    description: "Connect a Stellar wallet to Cordy Minikit",
                    url: window.location.origin,
                    icons: [],
                },
            });
            let connectedTopic;
            dispose = () => {
                if (connectedTopic)
                    void module.closeSession(connectedTopic, "Cordy wallet dialog closed").catch(() => undefined);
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
            const { address: account } = await module.getAddress();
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
                await module.closeSession(connectedTopic, "Cordy wallet dialog closed");
                return;
            }
            stellarChallengeSigner.current = async (xdr, networkPassphrase) => {
                const isTestnetRequest = networkPassphrase.toLowerCase().includes("test");
                if (networkPassphrase !== expectedNetworkPassphrase || isTestnetRequest !== testnet) {
                    throw new Error("The SEP-10 challenge network does not match the paired Stellar network.");
                }
                const activeSession = (await module.getSessions()).find((candidate) => candidate.topic === connectedTopic);
                if (!activeSession)
                    throw new Error("The Varial WalletConnect session expired before SEP-10 signing. Reconnect and try again.");
                const result = await signWithTimeout(() => module.signClient.request({
                    topic: activeSession.topic,
                    chainId: targetChain,
                    request: { method: "stellar_signXDR", params: { xdr } },
                }));
                if (typeof result?.signedXDR !== "string" || !result.signedXDR)
                    throw new Error("Varial did not return a signed SEP-10 challenge.");
                return result.signedXDR;
            };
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
            stellarChallengeSigner.current = null;
            dispose?.();
            if (imageUrl)
                URL.revokeObjectURL(imageUrl);
        };
    }, [enabled, retryCount]);
    return { state, qrImage, pairingUri, address, error, retry, signStellarChallenge };
}
