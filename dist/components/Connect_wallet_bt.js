"use client";
import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAccount, useConnect } from "wagmi";
import { getTokenBalance, loadStellarBalance } from "../controllers";
import { useStellarWallet, useWalletModal } from "../wagmi__providers";
import { useSolanaWallet } from "../wagmi__providers";
import { useConsSession } from "../client/useConsSession";
import { cordy_balance } from "../client/transfer";
import { getPairedStellarMobileAddress, MOBILE_STELLAR_PAIRING_EVENT } from "../controllers/useMobileWalletPairing";
const CONS_SESSION_UI_RESET_KEY = "cordy_minikit_cons_session_ui_reset";
function ConsSessionRedirect({ navigate, setRedirecting, setSessionUiReset }) {
    const router = useRouter();
    const session = useConsSession();
    useEffect(() => {
        if (!session.authenticated)
            return;
        window.localStorage.removeItem(CONS_SESSION_UI_RESET_KEY);
        setSessionUiReset(false);
        setRedirecting(true);
        router.replace(navigate);
        const fallback = window.setTimeout(() => {
            setRedirecting(false);
            setSessionUiReset(true);
            window.localStorage.setItem(CONS_SESSION_UI_RESET_KEY, "1");
        }, 3000);
        return () => window.clearTimeout(fallback);
    }, [navigate, router, session.authenticated, setRedirecting, setSessionUiReset]);
    return null;
}
const STELLAR_BALANCE_REFRESH_EVENT = "cordy:stellar-balance-updated";
const ACTIVE_WALLET_SESSION_KEY = "cordy_minikit_active_wallet_session";
export default function ConnectWalletBT({ className, title = "Connect Wallet", cons_session = false, navigate, }) {
    const { openModal, consSession: walletModalConsSession } = useWalletModal();
    const { stellarWallet, setStellarWallet } = useStellarWallet();
    const solana = useSolanaWallet();
    const { isConnected, address, chain } = useAccount();
    const { connectors } = useConnect();
    const [balance, setBalance] = useState("");
    const [symbol, setSymbol] = useState("");
    const [solanaBalance, setSolanaBalance] = useState("");
    const [solanaSymbol, setSolanaSymbol] = useState("SOL");
    const [activeFamily, setActiveFamily] = useState(null);
    const [redirecting, setRedirecting] = useState(false);
    const [sessionUiReset, setSessionUiReset] = useState(false);
    const [mobileStellarConnected, setMobileStellarConnected] = useState(false);
    const walletConnected = Boolean((isConnected && address) || stellarWallet.address || (solana.connected && solana.address) || mobileStellarConnected);
    const sessionConnectionPending = cons_session && !sessionUiReset && walletModalConsSession && walletConnected;
    if (cons_session !== Boolean(navigate)) {
        throw new Error('ConnectWalletBT: provide both "cons_session={true}" and a "navigate" path, or neither.');
    }
    if (cons_session &&
        navigate &&
        (!navigate.startsWith("/") || navigate.startsWith("//") || navigate.includes("\\"))) {
        throw new Error('ConnectWalletBT: "navigate" must be a safe internal path starting with "/".');
    }
    useEffect(() => {
        if (cons_session || !isConnected || !address)
            return;
        void getTokenBalance(address, undefined, chain?.id).then(({ balance: nextBalance, symbol: nextSymbol }) => {
            setBalance(nextBalance);
            setSymbol(nextSymbol);
        });
    }, [address, chain?.id, isConnected, cons_session]);
    useEffect(() => {
        if (!stellarWallet.address || cons_session)
            return;
        let active = true;
        void loadStellarBalance(stellarWallet.address)
            .then((result) => {
            if (!active)
                return;
            setStellarWallet((current) => ({
                ...current,
                address: result.address,
                network: result.network,
                balance: result.balance,
            }));
        })
            .catch((error) => {
            console.error("Failed to load Stellar balance:", error);
            if (active)
                setStellarWallet((current) => ({ ...current, balance: "0" }));
        });
        return () => { active = false; };
    }, [cons_session, setStellarWallet, stellarWallet.address]);
    useEffect(() => {
        setSessionUiReset(window.localStorage.getItem(CONS_SESSION_UI_RESET_KEY) === "1");
    }, []);
    useEffect(() => {
        if (!cons_session)
            return;
        const resetAfterLogout = () => {
            if (walletModalConsSession)
                return;
            window.localStorage.setItem(CONS_SESSION_UI_RESET_KEY, "1");
            setSessionUiReset(true);
            setRedirecting(false);
        };
        window.addEventListener("cordy:cons-session-cleared", resetAfterLogout);
        return () => window.removeEventListener("cordy:cons-session-cleared", resetAfterLogout);
    }, [cons_session, walletModalConsSession]);
    useEffect(() => {
        setActiveFamily(window.localStorage.getItem(ACTIVE_WALLET_SESSION_KEY));
    }, [address, isConnected, solana.address, solana.connected, stellarWallet.address]);
    useEffect(() => {
        const updateMobilePairing = () => {
            setMobileStellarConnected(Boolean(getPairedStellarMobileAddress()));
        };
        updateMobilePairing();
        window.addEventListener(MOBILE_STELLAR_PAIRING_EVENT, updateMobilePairing);
        return () => window.removeEventListener(MOBILE_STELLAR_PAIRING_EVENT, updateMobilePairing);
    }, []);
    useEffect(() => {
        if (cons_session || !solana.connected || !solana.address || (activeFamily && activeFamily !== "solana"))
            return;
        let active = true;
        setSolanaBalance("");
        void cordy_balance().then((result) => {
            if (!active)
                return;
            if (!result.success) {
                setSolanaBalance("—");
                setSolanaSymbol("SOL");
                return;
            }
            setSolanaBalance(result.balance ?? "0");
            setSolanaSymbol(result.asset ?? "SOL");
        });
        return () => { active = false; };
    }, [activeFamily, cons_session, solana.address, solana.connected]);
    useEffect(() => {
        if (cons_session || !stellarWallet.address)
            return;
        const handler = () => {
            void loadStellarBalance(stellarWallet.address).then((result) => {
                setStellarWallet((current) => ({
                    ...current,
                    address: result.address,
                    network: result.network,
                    balance: result.balance,
                }));
            });
        };
        window.addEventListener(STELLAR_BALANCE_REFRESH_EVENT, handler);
        return () => window.removeEventListener(STELLAR_BALANCE_REFRESH_EVENT, handler);
    }, [cons_session, setStellarWallet, stellarWallet.address]);
    return (_jsxs(_Fragment, { children: [cons_session && navigate && _jsx(ConsSessionRedirect, { navigate: navigate, setRedirecting: setRedirecting, setSessionUiReset: setSessionUiReset }), _jsx("button", { className: className, onPointerEnter: () => {
                    if (isConnected)
                        return;
                    const walletConnectConnector = connectors.find((item) => item.name.toLowerCase().includes("walletconnect"));
                    if (walletConnectConnector)
                        void walletConnectConnector.getProvider().catch(() => undefined);
                }, onFocus: () => {
                    if (isConnected)
                        return;
                    const walletConnectConnector = connectors.find((item) => item.name.toLowerCase().includes("walletconnect"));
                    if (walletConnectConnector)
                        void walletConnectConnector.getProvider().catch(() => undefined);
                }, onClick: () => {
                    if (cons_session) {
                        window.localStorage.removeItem(CONS_SESSION_UI_RESET_KEY);
                        setSessionUiReset(false);
                        setRedirecting(false);
                    }
                    openModal({ consSession: cons_session, navigate });
                }, disabled: cons_session && (sessionConnectionPending || redirecting), "data-cons-session": cons_session ? "enabled" : undefined, type: "button", title: title, children: cons_session
                    ? sessionConnectionPending || redirecting ? "Redirecting..." : title
                    : activeFamily === "solana" && solana.connected && solana.address
                        ? `BAL ${solanaBalance || "0"} ${solanaSymbol}`
                        : activeFamily === "stellar" && stellarWallet.address
                            ? `BAL ${stellarWallet.balance ?? "0"} XLM`
                            : isConnected
                                ? `BAL ${balance} ${symbol}`
                                : stellarWallet.address
                                    ? `BAL ${stellarWallet.balance ?? "0"} XLM`
                                    : solana.connected && solana.address
                                        ? `BAL ${solanaBalance || "0"} ${solanaSymbol}`
                                        : title })] }));
}
