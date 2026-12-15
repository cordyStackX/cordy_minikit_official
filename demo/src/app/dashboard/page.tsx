"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BridgeEvmWalletModal, cordy, useConsSession, type CordyBridgeConfig } from "@cordystackx/cordy_minikit";
import bridgeJson from "@/config/bridge.json";

type SampleResult = {
  title: string;
  data: unknown;
};

const DEMO_V3_FEE_TIERS = [
  { value: 100, label: "0.01%" },
  { value: 500, label: "0.05%" },
  { value: 3000, label: "0.30%" },
  { value: 10000, label: "1.00%" },
];
const DEMO_BRIDGE_ROUTES = (bridgeJson as CordyBridgeConfig).routes ?? [];

export default function Dashboard() {
  const router = useRouter();
  const authSession = useConsSession();
  const isEvmWallet = authSession.chain === "evm";
  const isStellarWallet = authSession.chain === "stellar";
  const isSolanaWallet = authSession.chain === "solana";
  const [amount, setAmount] = useState("1");
  const [recipient, setRecipient] = useState("");
  const [asset, setAsset] = useState("");
  const [swapFrom, setSwapFrom] = useState("ETH");
  const [swapTo, setSwapTo] = useState("USDC");
  const [swapVersion, setSwapVersion] = useState<"auto" | "v2" | "v3">("auto");
  const [swapFeeTiers, setSwapFeeTiers] = useState<number[]>(DEMO_V3_FEE_TIERS.map((tier) => tier.value));
  const [bridgeRouteId, setBridgeRouteId] = useState(DEMO_BRIDGE_ROUTES[0]?.id ?? "");
  const [bridgeFrom, setBridgeFrom] = useState<"internal" | "external">("internal");
  const [bridgeAmount, setBridgeAmount] = useState("10.5");
  const [bridgeRecipient, setBridgeRecipient] = useState("");
  const [result, setResult] = useState<SampleResult | null>(null);
  const [busy, setBusy] = useState(false);
  const selectedBridgeRoute = DEMO_BRIDGE_ROUTES.find((route) => route.id === bridgeRouteId);
  const bridgeTo = bridgeFrom === "internal" ? "external" : "internal";
  const sourceNetwork = selectedBridgeRoute?.[bridgeFrom];
  const destinationNetwork = selectedBridgeRoute?.[bridgeTo];
  const sourceMinimumAmount = sourceNetwork && "minimumAmountExclusive" in sourceNetwork
    ? sourceNetwork.minimumAmountExclusive
    : undefined;

  useEffect(() => {
    if (!authSession.loading && !authSession.authenticated) router.replace("/");
  }, [authSession.authenticated, authSession.loading, router]);

  async function readBalance(symbol?: string) {
    setBusy(true);
    try {
      const balance = symbol
        ? await cordy.balance({ asset: symbol })
        : await cordy.balance();
      setResult({ title: symbol ? `${symbol} balance` : "Default balance", data: balance });
    } finally {
      setBusy(false);
    }
  }

  async function runSwap() {
    if (isSolanaWallet) {
      setResult({ title: "Solana swap", data: { success: false, error: "Solana swap support is not available yet." } });
      return;
    }
    setBusy(true);
    try {
      const swap = isEvmWallet
        ? await cordy.swap(amount, swapFrom, swapTo, 0.5, { version: swapVersion, feeTiers: swapFeeTiers })
        : await cordy.swap(amount, swapFrom, swapTo, 0.5);
      const networkLabel = swap.network === "stellar" ? "Stellar" : "EVM";
      setResult({ title: `${networkLabel} swap · ${swapFrom} → ${swapTo}`, data: swap });
    } finally {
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
      const bridge = await cordy.bridge(
        bridgeAmount,
        bridgeFrom,
        bridgeTo,
        bridgeRecipient.trim(),
        { routeId: bridgeRouteId },
      );
      setResult({
        title: `${bridge.asset ?? selectedBridgeRoute[bridgeFrom].assetSymbol} bridge · ${bridge.fromNetwork ?? selectedBridgeRoute[bridgeFrom].networkName} → ${bridge.toNetwork ?? selectedBridgeRoute[bridgeTo].networkName}`,
        data: bridge,
      });
    } catch (error) {
      setResult({
        title: "Bridge",
        data: { success: false, error: error instanceof Error ? error.message : "Bridge failed." },
      });
    } finally {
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
      const transfer = await cordy.transfer(
        amount,
        recipient.trim(),
        asset.trim() ? { asset: asset.trim() } : {},
      );
      setResult({ title: "Transfer", data: transfer });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="demo-dashboard">
      <header className="demo-dashboard-header">
        <div>
          <p className="demo-eyebrow">CORDY MINIKIT · API EXAMPLES</p>
          <h1>Wallet dashboard</h1>
          <p>Read the active wallet balance or send a token using the connected wallet.</p>
        </div>
        <button
          className="demo-secondary-button"
          type="button"
          onClick={async () => {
            const response = await cordy.cons_disconnect();
            setResult({
              title: "Log out",
              data: response.success ? response : { ...response, error: response.error ?? "Logout failed." },
            });
            if (response.success) router.replace("/");
          }}
        >
          Log out
        </button>
      </header>

      <section className="demo-api-card">
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">useConsSession()</p>
            <h2>Authenticated wallet session</h2>
          </div>
          <span className="demo-tag">HTTP-only session cookie</span>
        </div>
        <p className="demo-help">The SDK checks the server session and exposes the authenticated wallet identity.</p>
        <p><strong>Address:</strong> <code>{authSession.loading ? "Loading…" : authSession.address ?? "Not authenticated"}</code></p>
        <p><strong>Wallet:</strong> {authSession.chain ?? "—"}</p>
        <pre className="demo-code">{"const { authenticated, address, chain } = useConsSession();\nconsole.log(authenticated, address, chain);"}</pre>
      </section>


      <section className="demo-api-card">
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.balance()</p>
            <h2>Read a balance</h2>
          </div>
          <span className="demo-tag">Full precision</span>
        </div>
        <p className="demo-help">Reads the default EVM token, native ETH/tBNB, test USDT, or Stellar XLM. EVM networks include Ethereum Sepolia and BNB Smart Chain Testnet; test USDT is configured on both for bridge testing.</p>
        <div className="demo-button-row">
          <button type="button" onClick={() => void readBalance()} disabled={busy}>Default asset</button>
          <button type="button" onClick={() => void readBalance("BOT")} disabled={busy}>BOT</button>
          <button type="button" onClick={() => void readBalance("WBOT")} disabled={busy}>WBOT</button>
          <button type="button" onClick={() => void readBalance("USDT")} disabled={busy}>USDT</button>
          <button type="button" onClick={() => void readBalance("USDC")} disabled={busy}>USDC</button>
        </div>
        <pre className="demo-code">{`const result = await cordy.balance();
console.log(result.network, result.balance, result.asset);`}</pre>
      </section>

      <section className="demo-api-card">
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.swap()</p>
            <h2>Swap configured assets</h2>
          </div>
          <span className="demo-tag">Wallet confirmation required</span>
        </div>
        <p className="demo-help">Enter configured asset symbols. EVM swaps can choose V2, V3, or auto and select V3 pool fees. Stellar uses a Horizon path payment. Solana swaps are not available yet.</p>
        <div className="demo-form-grid">
          <label>
            Amount to swap
            <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
          </label>
          <label>
            From asset symbol
            <input value={swapFrom} onChange={(event) => setSwapFrom(event.target.value)} placeholder="ETH" />
          </label>
          <label>
            To asset symbol
            <input value={swapTo} onChange={(event) => setSwapTo(event.target.value)} placeholder="USDC" />
          </label>
          {isEvmWallet && <label>
              EVM router version
              <select value={swapVersion} onChange={(event) => setSwapVersion(event.target.value as "auto" | "v2" | "v3")}>
                <option value="auto">Auto · best configured quote</option>
                <option value="v2">V2</option>
                <option value="v3">V3</option>
              </select>
            </label>}
        </div>
        {isEvmWallet && <fieldset className="demo-fee-tier-fieldset" disabled={swapVersion === "v2"}>
          <legend>V3 pool fee tiers</legend>
          <div className="demo-fee-tier-options">
            {DEMO_V3_FEE_TIERS.map((tier) => (
              <label key={tier.value}>
                <input
                  type="checkbox"
                  checked={swapFeeTiers.includes(tier.value)}
                  onChange={(event) => setSwapFeeTiers((current) => event.target.checked
                    ? [...current, tier.value].sort((a, b) => a - b)
                    : current.filter((feeTier) => feeTier !== tier.value))}
                />
                {tier.label} <span>({tier.value})</span>
              </label>
            ))}
          </div>
          <p className="demo-help">These are pool fees, not slippage. Sepolia test USDT is configured for bridge testing and may not have a swap pool. Try ETH → USDC first; the selected fee tier must also have liquidity.</p>
        </fieldset>}
        {isSolanaWallet && <p className="demo-help">Solana swap support is not available yet.</p>}
        <button className="demo-primary-button" type="button" onClick={() => void runSwap()} disabled={busy || !authSession.chain || isSolanaWallet || (isEvmWallet && swapVersion !== "v2" && swapFeeTiers.length === 0)}>
          {busy ? "Preparing swap…" : isSolanaWallet ? "Solana swaps unavailable" : `Swap ${swapFrom || "…"} to ${swapTo || "…"}`}
        </button>
        <pre className="demo-code">{isEvmWallet
          ? `const result = await cordy.swap("${amount || "1"}", "${swapFrom}", "${swapTo}", 0.5, {\n  version: "${swapVersion}",\n  feeTiers: [${swapFeeTiers.join(", ")}],\n});`
          : isStellarWallet
            ? `const result = await cordy.swap("${amount || "1"}", "${swapFrom}", "${swapTo}", 0.5);`
            : "// Connect an EVM or Stellar wallet to swap."}</pre>
        <p className="demo-help">{isEvmWallet
          ? "Each EVM network needs compatible routers, QuoterV2, fee tiers, token addresses, and liquidity. Auto picks the best configured V2/V3 quote."
          : isStellarWallet
            ? "Stellar asks Horizon for a strict-send path and matching trustlines. EVM router versions and V3 pool fees do not apply."
            : isSolanaWallet
              ? "Solana swaps are not implemented yet."
              : "Connect a wallet to see swap options for its network."}</p>
      </section>

      <section className="demo-api-card">
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.transfer()</p>
            <h2>Send a transfer</h2>
          </div>
          <span className="demo-tag">Wallet approval required</span>
        </div>
        <p className="demo-help">The active wallet selects EVM or Stellar. Keep EVM on BOT Chain for this demo’s USDT entry, or connect Freighter on the configured Stellar network for USDC. Transfers require wallet approval.</p>
        <div className="demo-form-grid">
          <label>
            Amount
            <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
          </label>
          <label>
            Asset symbol <span>(optional)</span>
            <input value={asset} onChange={(event) => setAsset(event.target.value)} placeholder="Default asset" />
          </label>
          <label className="demo-recipient-field">
            Recipient address
            <input value={recipient} onChange={(event) => setRecipient(event.target.value)} placeholder="Paste recipient address" autoComplete="off" />
          </label>
        </div>
        <button className="demo-primary-button" type="button" onClick={() => void sendTransfer()} disabled={busy}>
          {busy ? "Working…" : "Send transfer"}
        </button>
        <pre className="demo-code">{`const result = await cordy.transfer(${amount || '"1"'}, recipient${asset.trim() ? `, { asset: "${asset.trim()}" }` : ""});`}</pre>
      </section>

      <section className="demo-api-card">
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.bridge()</p>
            <h2>Bridge configured {selectedBridgeRoute?.internal.assetSymbol ?? "asset"}</h2>
          </div>
          <span className="demo-tag">{selectedBridgeRoute?.name ?? "No bridge route configured"}</span>
        </div>
        <p className="demo-help">Choose a configured route, then choose the source network. Cordy burns the source token, waits for Circle attestation, and mints it on the destination network. This demo uses testnet tokens only.</p>
        <div className="demo-form-grid">
          <label>
            Bridge route
            <select value={bridgeRouteId} onChange={(event) => setBridgeRouteId(event.target.value)}>
              {DEMO_BRIDGE_ROUTES.map((route) => (
                <option key={route.id} value={route.id}>{route.name}</option>
              ))}
            </select>
          </label>
          <label>
            {selectedBridgeRoute?.[bridgeFrom].assetSymbol ?? "Asset"} amount
            <input value={bridgeAmount} onChange={(event) => setBridgeAmount(event.target.value)} inputMode="decimal" />
          </label>
          <label>
            Bridge from
            <select value={bridgeFrom} onChange={(event) => setBridgeFrom(event.target.value === "internal" ? "internal" : "external")}>
              <option value="internal">{selectedBridgeRoute?.internal.networkName ?? "Internal"}</option>
              <option value="external">{selectedBridgeRoute?.external.networkName ?? "External"}</option>
            </select>
          </label>
          <label className="demo-recipient-field">
            Destination wallet address
            <input
              value={bridgeRecipient}
              onChange={(event) => setBridgeRecipient(event.target.value)}
              placeholder={selectedBridgeRoute?.[bridgeFrom === "internal" ? "external" : "internal"].networkType === "stellar" ? "G…" : "0x…"}
              autoComplete="off"
            />
          </label>
        </div>
        <button className="demo-primary-button" type="button" onClick={() => void runBridge()} disabled={busy || !selectedBridgeRoute}>
          {busy ? "Submitting bridge…" : `Bridge from ${selectedBridgeRoute?.[bridgeFrom].networkName ?? "…"}`}
        </button>
        <pre className="demo-code">{`const result = await cordy.bridge("${bridgeAmount || "10.5"}", "${bridgeFrom}", "${bridgeFrom === "internal" ? "external" : "internal"}", recipient, { routeId: "${bridgeRouteId}" });`}</pre>
        <p className="demo-help">{sourceMinimumAmount
          ? `This source requires more than ${sourceMinimumAmount} ${selectedBridgeRoute?.[bridgeFrom].assetSymbol}; the default amount is 10.5. `
          : "No minimum is configured for this source. "}Both directions need source-chain gas. Add or edit routes in bridge.json; the demo offers only routes configured there.</p>
      </section>

      {result && (
        <section className="demo-result-card" aria-live="polite">
          <div className="demo-section-heading">
            <h2>{result.title} result</h2>
            <button type="button" className="demo-text-button" onClick={() => setResult(null)}>Clear</button>
          </div>
          <pre className="demo-code">{JSON.stringify(result.data, null, 2)}</pre>
        </section>
      )}
      <BridgeEvmWalletModal />
    </main>
  );
}
