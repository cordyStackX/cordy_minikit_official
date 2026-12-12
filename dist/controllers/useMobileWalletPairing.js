"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { getCordyRuntimeConfig } from "../client/runtimeConfig";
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
            let pendingPairingTopic;
            dispose = () => {
                if (connectedTopic)
                    void module.signClient.disconnect({ topic: connectedTopic, reason: { code: 6000, message: "Pairing closed" } }).catch(() => undefined);
                else if (pendingPairingTopic)
                    void module.signClient.core.pairing.disconnect({ topic: pendingPairingTopic }).catch(() => undefined);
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
            const existingPairings = new Set(module.signClient.core.pairing.getPairings().map((pairing) => pairing.topic));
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
            pendingPairingTopic = module.signClient.core.pairing.getPairings().find((pairing) => !existingPairings.has(pairing.topic))?.topic;
            if (connection.uri)
                openCustomQr({ uri: connection.uri });
            const session = await connection.approval();
            connectedTopic = session.topic;
            const accountParts = session.namespaces.stellar?.accounts?.[0]?.split(":");
            const account = accountParts?.[accountParts.length - 1];
            if (!account)
                throw new Error("The Stellar wallet approved pairing without a Stellar account.");
            if (!active) {
                await module.signClient.disconnect({ topic: session.topic, reason: { code: 6000, message: "Pairing closed" } });
                return;
            }
            stellarChallengeSigner.current = async (xdr, networkPassphrase) => {
                const isTestnetRequest = networkPassphrase.toLowerCase().includes("test");
                if (networkPassphrase !== expectedNetworkPassphrase || isTestnetRequest !== testnet) {
                    throw new Error("The SEP-10 challenge network does not match the paired Stellar network.");
                }
                const result = await module.signClient.request({
                    topic: session.topic,
                    chainId: targetChain,
                    request: { method: "stellar_signXDR", params: { xdr } },
                });
                if (typeof result?.signedXDR !== "string")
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
