"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BridgeEvmWalletModal, cordy, useConsSession } from "@cordystackx/cordy_minikit";
import bridgeJson from "@/config/bridge.json";
const DEMO_V3_FEE_TIERS = [
    { value: 500, label: "0.05%" },
    { value: 3000, label: "0.30%" },
    { value: 10000, label: "1.00%" },
];
const DEMO_BRIDGE_ROUTES = bridgeJson.routes ?? [];
export default function Dashboard() {
    const router = useRouter();
    const authSession = useConsSession();
    const [amount, setAmount] = useState("1");
    const [recipient, setRecipient] = useState("");
    const [asset, setAsset] = useState("");
    const [swapFrom, setSwapFrom] = useState("USDT");
    const [swapTo, setSwapTo] = useState("BOT");
    const [swapVersion, setSwapVersion] = useState("auto");
    const [swapFeeTiers, setSwapFeeTiers] = useState(DEMO_V3_FEE_TIERS.map((tier) => tier.value));
    const [bridgeRouteId, setBridgeRouteId] = useState(DEMO_BRIDGE_ROUTES[0]?.id ?? "");
    const [bridgeFrom, setBridgeFrom] = useState("internal");
    const [bridgeAmount, setBridgeAmount] = useState("10.5");
    const [bridgeRecipient, setBridgeRecipient] = useState("");
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(false);
    const selectedBridgeRoute = DEMO_BRIDGE_ROUTES.find((route) => route.id === bridgeRouteId);
    const bridgeTo = bridgeFrom === "internal" ? "external" : "internal";
    const sourceNetwork = selectedBridgeRoute?.[bridgeFrom];
    const destinationNetwork = selectedBridgeRoute?.[bridgeTo];
    const sourceMinimumAmount = sourceNetwork && "minimumAmountExclusive" in sourceNetwork
        ? sourceNetwork.minimumAmountExclusive
        : undefined;
    useEffect(() => {
        if (!authSession.loading && !authSession.authenticated)
            router.replace("/");
    }, [authSession.authenticated, authSession.loading, router]);
    async function readBalance(symbol) {
        setBusy(true);
        try {
            const balance = symbol
                ? await cordy.balance({ asset: symbol })
                : await cordy.balance();
            setResult({ title: symbol ? `${symbol} balance` : "Default balance", data: balance });
        }
        finally {
            setBusy(false);
        }
    }
    async function runSwap() {
        setBusy(true);
        try {
            const swap = await cordy.swap(amount, swapFrom, swapTo, 0.5, {
                version: swapVersion,
                feeTiers: swapFeeTiers,
            });
            const networkLabel = swap.network === "stellar" ? "Stellar" : "EVM";
            setResult({ title: `${networkLabel} swap · ${swapFrom} → ${swapTo}`, data: swap });
        }
        finally {
            setBusy(false);
        }
    }
    async function runBridge() {
        if (!selectedBridgeRoute) {
            setResult({ title: "Bridge", data: { success: false, error: "Choose a configured bridge route first." } });
            return;
        }
        setBusy(true);
        try {
            const bridge = await cordy.bridge(bridgeAmount, bridgeFrom, bridgeTo, bridgeRecipient.trim(), { routeId: bridgeRouteId });
            setResult({
                title: `${bridge.asset ?? selectedBridgeRoute[bridgeFrom].assetSymbol} bridge · ${bridge.fromNetwork ?? selectedBridgeRoute[bridgeFrom].networkName} → ${bridge.toNetwork ?? selectedBridgeRoute[bridgeTo].networkName}`,
                data: bridge,
            });
        }
        catch (error) {
            setResult({
                title: "Bridge",
                data: { success: false, error: error instanceof Error ? error.message : "Bridge failed." },
            });
        }
        finally {
            setBusy(false);
        }
    }
    async function sendTransfer() {
        if (!recipient.trim()) {
            setResult({ title: "Transfer", data: { success: false, error: "Enter a recipient address first." } });
            return;
        }
        setBusy(true);
        try {
            const transfer = await cordy.transfer(amount, recipient.trim(), asset.trim() ? { asset: asset.trim() } : {});
            setResult({ title: "Transfer", data: transfer });
        }
        finally {
            setBusy(false);
        }
    }
    return (_jsxs("main", { className: "demo-dashboard", children: [_jsxs("header", { className: "demo-dashboard-header", children: [_jsxs("div", { children: [_jsx("p", { className: "demo-eyebrow", children: "CORDY MINIKIT \u00B7 API EXAMPLES" }), _jsx("h1", { children: "Wallet dashboard" }), _jsx("p", { children: "Read the active wallet balance or send a token using the connected wallet." })] }), _jsx("button", { className: "demo-secondary-button", type: "button", onClick: async () => {
                            const response = await cordy.cons_disconnect();
                            setResult({
                                title: "Log out",
                                data: response.success ? response : { ...response, error: response.error ?? "Logout failed." },
                            });
                            if (response.success)
                                router.replace("/");
                        }, children: "Log out" })] }), _jsxs("section", { className: "demo-api-card", children: [_jsxs("div", { className: "demo-section-heading", children: [_jsxs("div", { children: [_jsx("p", { className: "demo-eyebrow", children: "useConsSession()" }), _jsx("h2", { children: "Authenticated wallet session" })] }), _jsx("span", { className: "demo-tag", children: "HTTP-only session cookie" })] }), _jsx("p", { className: "demo-help", children: "The SDK checks the server session and exposes the authenticated wallet identity." }), _jsxs("p", { children: [_jsx("strong", { children: "Address:" }), " ", _jsx("code", { children: authSession.loading ? "Loading…" : authSession.address ?? "Not authenticated" })] }), _jsxs("p", { children: [_jsx("strong", { children: "Wallet:" }), " ", authSession.chain ?? "—"] }), _jsx("pre", { className: "demo-code", children: "const { authenticated, address, chain } = useConsSession();\nconsole.log(authenticated, address, chain);" })] }), _jsxs("section", { className: "demo-api-card", children: [_jsxs("div", { className: "demo-section-heading", children: [_jsxs("div", { children: [_jsx("p", { className: "demo-eyebrow", children: "cordy.balance()" }), _jsx("h2", { children: "Read a balance" })] }), _jsx("span", { className: "demo-tag", children: "Full precision" })] }), _jsx("p", { className: "demo-help", children: "Reads the default EVM token, native BOT, test WBOT, test USDT, or Stellar XLM. This demo uses BOT Chain Testnet (chain ID 968); test USDT is also configured for Sepolia bridge testing." }), _jsxs("div", { className: "demo-button-row", children: [_jsx("button", { type: "button", onClick: () => void readBalance(), disabled: busy, children: "Default asset" }), _jsx("button", { type: "button", onClick: () => void readBalance("BOT"), disabled: busy, children: "BOT" }), _jsx("button", { type: "button", onClick: () => void readBalance("WBOT"), disabled: busy, children: "WBOT" }), _jsx("button", { type: "button", onClick: () => void readBalance("USDT"), disabled: busy, children: "USDT" }), _jsx("button", { type: "button", onClick: () => void readBalance("USDC"), disabled: busy, children: "USDC" })] }), _jsx("pre", { className: "demo-code", children: `const result = await cordy.balance();
console.log(result.network, result.balance, result.asset);` })] }), _jsxs("section", { className: "demo-api-card", children: [_jsxs("div", { className: "demo-section-heading", children: [_jsxs("div", { children: [_jsx("p", { className: "demo-eyebrow", children: "cordy.swap()" }), _jsx("h2", { children: "Swap configured assets" })] }), _jsx("span", { className: "demo-tag", children: "Wallet confirmation required" })] }), _jsx("p", { className: "demo-help", children: "Enter configured asset symbols. For EVM, choose V2, V3, or auto to compare both configured routes. Select which V3 pool fees to quote; slippage remains 0.5%. Stellar continues to use its Horizon path-payment route." }), _jsxs("div", { className: "demo-form-grid", children: [_jsxs("label", { children: ["Amount to swap", _jsx("input", { value: amount, onChange: (event) => setAmount(event.target.value), inputMode: "decimal" })] }), _jsxs("label", { children: ["From asset symbol", _jsx("input", { value: swapFrom, onChange: (event) => setSwapFrom(event.target.value), placeholder: "USDT" })] }), _jsxs("label", { children: ["To asset symbol", _jsx("input", { value: swapTo, onChange: (event) => setSwapTo(event.target.value), placeholder: "BOT" })] }), _jsxs("label", { children: ["EVM router version", _jsxs("select", { value: swapVersion, onChange: (event) => setSwapVersion(event.target.value), children: [_jsx("option", { value: "auto", children: "Auto \u00B7 best configured quote" }), _jsx("option", { value: "v2", children: "V2" }), _jsx("option", { value: "v3", children: "V3" })] })] })] }), _jsxs("fieldset", { className: "demo-fee-tier-fieldset", disabled: swapVersion === "v2", children: [_jsx("legend", { children: "V3 pool fee tiers" }), _jsx("div", { className: "demo-fee-tier-options", children: DEMO_V3_FEE_TIERS.map((tier) => (_jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: swapFeeTiers.includes(tier.value), onChange: (event) => setSwapFeeTiers((current) => event.target.checked
                                                ? [...current, tier.value].sort((a, b) => a - b)
                                                : current.filter((feeTier) => feeTier !== tier.value)) }), tier.label, " ", _jsxs("span", { children: ["(", tier.value, ")"] })] }, tier.value))) }), _jsx("p", { className: "demo-help", children: "These are pool fees, not slippage. Only selected tiers are quoted. A pool with that fee must exist for this token pair." })] }), _jsx("button", { className: "demo-primary-button", type: "button", onClick: () => void runSwap(), disabled: busy || (swapVersion !== "v2" && swapFeeTiers.length === 0), children: busy ? "Preparing swap…" : `Swap ${swapFrom || "…"} to ${swapTo || "…"}` }), _jsx("pre", { className: "demo-code", children: `const result = await cordy.swap("${amount || "1"}", "${swapFrom}", "${swapTo}", 0.5, {
  version: "${swapVersion}",
  feeTiers: [${swapFeeTiers.join(", ")}],
});` }), _jsx("p", { className: "demo-help", children: "Each EVM network needs its own compatible routers, QuoterV2, fee tiers, token addresses, and liquidity. Auto picks the best configured V2/V3 quote. Stellar asks Horizon for a strict-send path and matching trustlines." })] }), _jsxs("section", { className: "demo-api-card", children: [_jsxs("div", { className: "demo-section-heading", children: [_jsxs("div", { children: [_jsx("p", { className: "demo-eyebrow", children: "cordy.transfer()" }), _jsx("h2", { children: "Send a transfer" })] }), _jsx("span", { className: "demo-tag", children: "Wallet approval required" })] }), _jsx("p", { className: "demo-help", children: "The active wallet selects EVM or Stellar. Keep EVM on BOT Chain for this demo\u2019s USDT entry, or connect Freighter on the configured Stellar network for USDC. Transfers require wallet approval." }), _jsxs("div", { className: "demo-form-grid", children: [_jsxs("label", { children: ["Amount", _jsx("input", { value: amount, onChange: (event) => setAmount(event.target.value), inputMode: "decimal" })] }), _jsxs("label", { children: ["Asset symbol ", _jsx("span", { children: "(optional)" }), _jsx("input", { value: asset, onChange: (event) => setAsset(event.target.value), placeholder: "Default asset" })] }), _jsxs("label", { className: "demo-recipient-field", children: ["Recipient address", _jsx("input", { value: recipient, onChange: (event) => setRecipient(event.target.value), placeholder: "Paste recipient address", autoComplete: "off" })] })] }), _jsx("button", { className: "demo-primary-button", type: "button", onClick: () => void sendTransfer(), disabled: busy, children: busy ? "Working…" : "Send transfer" }), _jsx("pre", { className: "demo-code", children: `const result = await cordy.transfer(${amount || '"1"'}, recipient${asset.trim() ? `, { asset: "${asset.trim()}" }` : ""});` })] }), _jsxs("section", { className: "demo-api-card", children: [_jsxs("div", { className: "demo-section-heading", children: [_jsxs("div", { children: [_jsx("p", { className: "demo-eyebrow", children: "cordy.bridge()" }), _jsxs("h2", { children: ["Bridge configured ", selectedBridgeRoute?.internal.assetSymbol ?? "asset"] })] }), _jsx("span", { className: "demo-tag", children: selectedBridgeRoute?.name ?? "No bridge route configured" })] }), _jsx("p", { className: "demo-help", children: "Choose a configured route, then choose the source network. Cordy burns the source token, waits for Circle attestation, and mints it on the destination network. This demo uses testnet tokens only." }), _jsxs("div", { className: "demo-form-grid", children: [_jsxs("label", { children: ["Bridge route", _jsx("select", { value: bridgeRouteId, onChange: (event) => setBridgeRouteId(event.target.value), children: DEMO_BRIDGE_ROUTES.map((route) => (_jsx("option", { value: route.id, children: route.name }, route.id))) })] }), _jsxs("label", { children: [selectedBridgeRoute?.[bridgeFrom].assetSymbol ?? "Asset", " amount", _jsx("input", { value: bridgeAmount, onChange: (event) => setBridgeAmount(event.target.value), inputMode: "decimal" })] }), _jsxs("label", { children: ["Bridge from", _jsxs("select", { value: bridgeFrom, onChange: (event) => setBridgeFrom(event.target.value === "internal" ? "internal" : "external"), children: [_jsx("option", { value: "internal", children: selectedBridgeRoute?.internal.networkName ?? "Internal" }), _jsx("option", { value: "external", children: selectedBridgeRoute?.external.networkName ?? "External" })] })] }), _jsxs("label", { className: "demo-recipient-field", children: ["Destination wallet address", _jsx("input", { value: bridgeRecipient, onChange: (event) => setBridgeRecipient(event.target.value), placeholder: selectedBridgeRoute?.[bridgeFrom === "internal" ? "external" : "internal"].networkType === "stellar" ? "G…" : "0x…", autoComplete: "off" })] })] }), _jsx("button", { className: "demo-primary-button", type: "button", onClick: () => void runBridge(), disabled: busy || !selectedBridgeRoute, children: busy ? "Submitting bridge…" : `Bridge from ${selectedBridgeRoute?.[bridgeFrom].networkName ?? "…"}` }), _jsx("pre", { className: "demo-code", children: `const result = await cordy.bridge("${bridgeAmount || "10.5"}", "${bridgeFrom}", "${bridgeFrom === "internal" ? "external" : "internal"}", recipient, { routeId: "${bridgeRouteId}" });` }), _jsxs("p", { className: "demo-help", children: [sourceMinimumAmount
                                ? `This source requires more than ${sourceMinimumAmount} ${selectedBridgeRoute?.[bridgeFrom].assetSymbol}; the default amount is 10.5. `
                                : "No minimum is configured for this source. ", "Both directions need source-chain gas. Add or edit routes in bridge.json; the demo offers only routes configured there."] })] }), result && (_jsxs("section", { className: "demo-result-card", "aria-live": "polite", children: [_jsxs("div", { className: "demo-section-heading", children: [_jsxs("h2", { children: [result.title, " result"] }), _jsx("button", { type: "button", className: "demo-text-button", onClick: () => setResult(null), children: "Clear" })] }), _jsx("pre", { className: "demo-code", children: JSON.stringify(result.data, null, 2) })] })), _jsx(BridgeEvmWalletModal, {})] }));
}
