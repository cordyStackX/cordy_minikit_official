"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BridgeEvmWalletModal, cordy, useConsSession, type CordyBridgeConfig, type CordyBridgeVaultRecord, type CordyNonEvmConfig } from "@cordystackx/cordy_minikit";
import bridgeJson from "@/config/bridge.json";
import nonEvmJson from "@/config/non_evm.json";
import evmJson from "@/config/evm.json";
import type { CordyEvmConfig } from "@cordystackx/cordy_minikit";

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
const DEMO_CCTP_ROUTES = DEMO_BRIDGE_ROUTES.filter((route) => route.protocol === "cctp");
const DEMO_NON_EVM_CONFIG = nonEvmJson as CordyNonEvmConfig;
const DEMO_EVM_CONFIG = evmJson as CordyEvmConfig;
const DEMO_EVM_NETWORKS = DEMO_EVM_CONFIG.networks ?? [];
const DEMO_DEFAULT_EVM_CHAIN_ID = DEMO_EVM_NETWORKS.find((network) => network.name === "Ethereum Sepolia")?.chainId
  ?? DEMO_EVM_NETWORKS[0]?.chainId
  ?? 0;
const DEMO_SOLANA_CLUSTER = DEMO_NON_EVM_CONFIG.solanaNetwork?.cluster ?? "mainnet";
const DEMO_SOLANA_TO_ASSET = DEMO_SOLANA_CLUSTER === "devnet" ? "devUSDC" : "USDC";

export default function Dashboard() {
  const router = useRouter();
  const authSession = useConsSession();
  const isEvmWallet = authSession.chain === "evm";
  const isStellarWallet = authSession.chain === "stellar";
  const isSolanaWallet = authSession.chain === "solana";
  const [amount, setAmount] = useState("1");
  const [recipient, setRecipient] = useState("");
  const [asset, setAsset] = useState("");
  const [selectedEvmChainId, setSelectedEvmChainId] = useState(DEMO_DEFAULT_EVM_CHAIN_ID);
  const [swapFrom, setSwapFrom] = useState("ETH");
  const [swapTo, setSwapTo] = useState("USDC");
  const [swapVersion, setSwapVersion] = useState<"auto" | "v2" | "v3">("auto");
  const [swapFeeTiers, setSwapFeeTiers] = useState<number[]>(DEMO_V3_FEE_TIERS.map((tier) => tier.value));
  const [bridgeRouteId, setBridgeRouteId] = useState(DEMO_BRIDGE_ROUTES[0]?.id ?? "");
  const [recoveryRouteId, setRecoveryRouteId] = useState(DEMO_CCTP_ROUTES[0]?.id ?? "");
  const [bridgeFrom, setBridgeFrom] = useState<"internal" | "external">("internal");
  const [bridgeAmount, setBridgeAmount] = useState("10.5");
  const [recoveryBurnHash, setRecoveryBurnHash] = useState("");
  const [recoveryRecords, setRecoveryRecords] = useState<CordyBridgeVaultRecord[]>([]);
  const [recoveryVaultLoading, setRecoveryVaultLoading] = useState(false);
  const [recoveryVaultError, setRecoveryVaultError] = useState<string | null>(null);
  const [result, setResult] = useState<SampleResult | null>(null);
  const [busy, setBusy] = useState(false);
  const selectedBridgeRoute = DEMO_BRIDGE_ROUTES.find((route) => route.id === bridgeRouteId);
  const selectedRecoveryRoute = DEMO_CCTP_ROUTES.find((route) => route.id === recoveryRouteId);
  const selectedEvmNetwork = DEMO_EVM_NETWORKS.find((network) => network.chainId === selectedEvmChainId);
  const bridgeTo = bridgeFrom === "internal" ? "external" : "internal";
  const sourceNetwork = selectedBridgeRoute?.[bridgeFrom];
  const destinationNetwork = selectedBridgeRoute?.[bridgeTo];
  const sourceMinimumAmount = sourceNetwork && "minimumAmountExclusive" in sourceNetwork
    ? sourceNetwork.minimumAmountExclusive
    : undefined;
  const balanceAssets = isEvmWallet
    ? Array.from(new Set([
        ...(DEMO_EVM_CONFIG.networks ?? []).map((network) => network.nativeCurrency.symbol),
        ...Object.values(DEMO_EVM_CONFIG.evm ?? {}).flat().map((token) => token.symbol),
      ]))
    : isStellarWallet
      ? Array.from(new Set((DEMO_NON_EVM_CONFIG.stellar ?? []).map((token) => token.symbol)))
      : isSolanaWallet
        ? Array.from(new Set((DEMO_NON_EVM_CONFIG.solana ?? [])
            .filter((token) => !token.cluster || token.cluster === DEMO_SOLANA_CLUSTER)
            .map((token) => token.symbol)))
        : [];
  const transferAssets = isEvmWallet && selectedEvmNetwork
    ? Array.from(new Set([
          selectedEvmNetwork.nativeCurrency.symbol,
          ...(DEMO_EVM_CONFIG.evm?.[String(selectedEvmNetwork.chainId)] ?? []).map((token) => token.symbol),
        ]))
    : balanceAssets;
  const swapAssets = isEvmWallet && selectedEvmNetwork
    ? Array.from(new Set([
        selectedEvmNetwork.nativeCurrency.symbol,
        ...(DEMO_EVM_CONFIG.evm?.[String(selectedEvmNetwork.chainId)] ?? []).map((token) => token.symbol),
      ]))
    : isStellarWallet
      ? Array.from(new Set((DEMO_NON_EVM_CONFIG.stellar ?? []).map((token) => token.symbol)))
      : isSolanaWallet
        ? Array.from(new Set((DEMO_NON_EVM_CONFIG.solana ?? [])
            .filter((token) => !token.cluster || token.cluster === DEMO_SOLANA_CLUSTER)
            .map((token) => token.symbol)))
        : [];

  function selectEvmNetwork(chainId: string) {
    const network = DEMO_EVM_NETWORKS.find((candidate) => candidate.chainId === Number(chainId));
    if (!network) return;
    const symbols = [
        network.nativeCurrency.symbol,
        ...(DEMO_EVM_CONFIG.evm?.[String(network.chainId)] ?? []).map((token) => token.symbol),
    ];
    const nextFrom = symbols.includes(swapFrom) ? swapFrom : network.nativeCurrency.symbol;
    const nextTo = symbols.includes(swapTo) && swapTo !== nextFrom
        ? swapTo
        : symbols.find((symbol) => symbol !== nextFrom) ?? nextFrom;
    setSelectedEvmChainId(network.chainId);
    setAsset((current) => current && !symbols.includes(current) ? "" : current);
    setSwapFrom(nextFrom);
    setSwapTo(nextTo);
  }

  const refreshRecoveryVault = useCallback(async () => {
    setRecoveryVaultLoading(true);
    try {
      setRecoveryRecords(await cordy.fetch_bridge_vault());
      setRecoveryVaultError(null);
    } catch (error) {
      setRecoveryVaultError(error instanceof Error ? error.message : "Could not read the local recovery vault.");
    } finally {
      setRecoveryVaultLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authSession.loading && !authSession.authenticated) router.replace("/");
  }, [authSession.authenticated, authSession.loading, router]);

  useEffect(() => {
    if (authSession.loading || !authSession.authenticated || !authSession.address) return;
    let active = true;
    setRecoveryVaultLoading(true);
    void cordy.fetch_bridge_vault()
      .then((records) => {
        if (!active) return;
        setRecoveryRecords(records);
        setRecoveryVaultError(null);
      })
      .catch((error) => {
        if (!active) return;
        setRecoveryVaultError(error instanceof Error ? error.message : "Could not read the local recovery vault.");
      })
      .finally(() => {
        if (active) setRecoveryVaultLoading(false);
      });
    return () => { active = false; };
  }, [authSession.address, authSession.authenticated, authSession.loading]);

  useEffect(() => {
    if (authSession.loading || !authSession.authenticated) return;
    const handleVaultUpdated = () => { void refreshRecoveryVault(); };
    window.addEventListener("cordy:bridge-vault-updated", handleVaultUpdated);
    return () => window.removeEventListener("cordy:bridge-vault-updated", handleVaultUpdated);
  }, [authSession.authenticated, authSession.loading, refreshRecoveryVault]);

  useEffect(() => {
    if (isSolanaWallet) {
      setSwapFrom("SOL");
      setSwapTo(DEMO_SOLANA_TO_ASSET);
      return;
    }
    if (isStellarWallet) {
      setSwapFrom("XLM");
      setSwapTo("USDC");
      return;
    }
    if (isEvmWallet && selectedEvmNetwork) {
      const symbols = [
        selectedEvmNetwork.nativeCurrency.symbol,
        ...(DEMO_EVM_CONFIG.evm?.[String(selectedEvmNetwork.chainId)] ?? []).map((token) => token.symbol),
      ];
      setSwapFrom((current) => symbols.includes(current) ? current : symbols[0] ?? "");
      setSwapTo((current) => symbols.includes(current) && current !== symbols[0]
        ? current
        : symbols.find((symbol) => symbol !== symbols[0]) ?? symbols[0] ?? "");
    }
  }, [isEvmWallet, isSolanaWallet, isStellarWallet, selectedEvmNetwork]);

  async function readBalance(symbol?: string) {
    setBusy(true);
    try {
      const balance = isEvmWallet && selectedEvmNetwork
        ? symbol
          ? await cordy.balance(symbol, selectedEvmNetwork.chainId)
          : await cordy.balance({ network: selectedEvmNetwork.chainId })
        : symbol
          ? await cordy.balance({ asset: symbol })
          : await cordy.balance();
      const networkLabel = isEvmWallet && selectedEvmNetwork ? ` (${selectedEvmNetwork.name})` : "";
      setResult({ title: `${symbol ? `${symbol} balance` : "Default balance"}${networkLabel}`, data: balance });
    } finally {
      setBusy(false);
    }
  }

  async function runSwap() {
    if (isEvmWallet && !selectedEvmNetwork) {
      setResult({ title: "Swap", data: { success: false, error: "Choose a configured EVM network first." } });
      return;
    }
    setBusy(true);
    try {
      const swap = isEvmWallet && selectedEvmNetwork
        ? await cordy.swap(amount, selectedEvmNetwork.chainId, swapFrom, swapTo, 0.5, { version: swapVersion, feeTiers: swapFeeTiers })
        : await cordy.swap(amount, swapFrom, swapTo, 0.5);
      const networkLabel = isStellarWallet ? "Stellar" : isSolanaWallet ? "Solana" : selectedEvmNetwork?.name ?? "EVM";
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
        { routeId: bridgeRouteId },
      );
      setResult({
        title: `${bridge.asset ?? selectedBridgeRoute[bridgeFrom].assetSymbol} bridge · ${bridge.fromNetwork ?? selectedBridgeRoute[bridgeFrom].networkName} → ${bridge.toNetwork ?? selectedBridgeRoute[bridgeTo].networkName}`,
        data: bridge,
      });
      if (bridge.ownerAddress) await refreshRecoveryVault();
    } catch (error) {
      setResult({
        title: "Bridge",
        data: { success: false, error: error instanceof Error ? error.message : "Bridge failed." },
      });
    } finally {
      setBusy(false);
    }
  }

  async function recoverBurn(burnHashOverride?: string, routeIdOverride?: string) {
    const targetRouteId = routeIdOverride ?? selectedRecoveryRoute?.id;
    const targetBurnHash = (burnHashOverride ?? recoveryBurnHash).trim();
    if (!targetRouteId || !targetBurnHash) {
      setResult({ title: "CCTP burn recovery", data: { success: false, error: "Choose the configured CCTP route and burn hash for this recovery." } });
      return;
    }
    setBusy(true);
    try {
      const recovery = await cordy.burn_recovery({
        burnTransactionHash: targetBurnHash,
        routeId: targetRouteId,
      });
      setResult({ title: "CCTP burn recovery", data: recovery });
      await refreshRecoveryVault();
    } catch (error) {
      setResult({
        title: "CCTP burn recovery",
        data: { success: false, error: error instanceof Error ? error.message : "CCTP burn recovery failed." },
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
    if (isEvmWallet && !selectedEvmNetwork) {
      setResult({ title: "Transfer", data: { success: false, error: "Choose a configured EVM network first." } });
      return;
    }

    setBusy(true);
    try {
      const options = asset.trim() ? { asset: asset.trim() } : {};
      const transfer = isEvmWallet && selectedEvmNetwork
        ? await cordy.transfer(amount, recipient.trim(), selectedEvmNetwork.chainId, options)
        : await cordy.transfer(amount, recipient.trim(), options);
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
        <p className="demo-help">Choose from the assets configured for the connected wallet family and network. For EVM, you can select any configured network to read via RPC without switching your wallet.</p>
        {isEvmWallet && (
          <div className="demo-form-grid" style={{ marginBottom: 14 }}>
            <label>
              EVM network
              <select
                value={selectedEvmNetwork?.chainId ?? ""}
                onChange={(event) => selectEvmNetwork(event.target.value)}
                disabled={busy || DEMO_EVM_NETWORKS.length === 0}
              >
                {DEMO_EVM_NETWORKS.map((network) => (
                  <option key={network.chainId} value={network.chainId}>{network.name}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        <div className="demo-button-row">
          <button type="button" onClick={() => void readBalance()} disabled={busy}>Default asset</button>
          {balanceAssets.map((symbol) => (
            <button key={symbol} type="button" onClick={() => void readBalance(symbol)} disabled={busy}>{symbol}</button>
          ))}
        </div>
        <pre className="demo-code">{isEvmWallet && selectedEvmNetwork
          ? `const result = await cordy.balance("${balanceAssets[0] ?? "USDC"}", ${selectedEvmNetwork.chainId});\nconsole.log(result.network, result.balance, result.asset);`
          : `const result = await cordy.balance();\nconsole.log(result.network, result.balance, result.asset);`}</pre>
      </section>

      <section className="demo-api-card">
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.swap()</p>
            <h2>Swap configured assets</h2>
          </div>
          <span className="demo-tag">Wallet confirmation required</span>
        </div>
        <p className="demo-help">Choose the EVM network for this swap; Cordy asks MetaMask to switch before quoting or submitting. EVM uses configured V2/V3 routers, Stellar uses a Horizon path payment, and Solana routes through Jupiter on Mainnet or the configured Orca pool on Devnet.</p>
        <div className="demo-form-grid">
          {isEvmWallet && <label>
            EVM network
            <select
              value={selectedEvmNetwork?.chainId ?? ""}
              onChange={(event) => selectEvmNetwork(event.target.value)}
              disabled={busy || DEMO_EVM_NETWORKS.length === 0}
            >
              {DEMO_EVM_NETWORKS.map((network) => (
                <option key={network.chainId} value={network.chainId}>{network.name}</option>
              ))}
            </select>
          </label>}
          <label>
            Amount to swap
            <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
          </label>
          <label>
            From asset symbol
            <select value={swapFrom} onChange={(event) => {
              const nextFrom = event.target.value;
              setSwapFrom(nextFrom);
              if (swapTo === nextFrom) {
                setSwapTo(swapAssets.find((symbol) => symbol !== nextFrom) ?? nextFrom);
              }
            }} disabled={busy || swapAssets.length === 0}>
              {swapAssets.map((symbol) => <option key={symbol} value={symbol}>{symbol}</option>)}
            </select>
          </label>
          <label>
            To asset symbol
            <select value={swapTo} onChange={(event) => setSwapTo(event.target.value)} disabled={busy || swapAssets.length === 0}>
              {swapAssets.map((symbol) => <option key={symbol} value={symbol} disabled={symbol === swapFrom}>{symbol}</option>)}
            </select>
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
        {isSolanaWallet && <p className="demo-help">Solana {DEMO_SOLANA_CLUSTER}: {DEMO_SOLANA_CLUSTER === "mainnet" ? "Jupiter finds a Mainnet route automatically." : "Orca uses the configured Devnet SOL/devUSDC pool. The Circle Devnet USDC mint has no pool configured here."}</p>}
        <button className="demo-primary-button" type="button" onClick={() => void runSwap()} disabled={busy || !authSession.chain || (isEvmWallet && swapVersion !== "v2" && swapFeeTiers.length === 0)}>
          {busy ? "Preparing swap…" : `Swap ${swapFrom || "…"} to ${swapTo || "…"}`}
        </button>
        <pre className="demo-code">{isEvmWallet
          ? `const network = ${selectedEvmNetwork?.chainId ?? "selectedNetwork.chainId"};\nconst result = await cordy.swap("${amount || "1"}", network, "${swapFrom}", "${swapTo}", 0.5, {\n  version: "${swapVersion}",\n  feeTiers: [${swapFeeTiers.join(", ")}],\n});`
          : isStellarWallet
            ? `const result = await cordy.swap("${amount || "1"}", "${swapFrom}", "${swapTo}", 0.5);`
            : isSolanaWallet
              ? `const result = await cordy.swap("${amount || "1"}", "${swapFrom}", "${swapTo}", 0.5);`
              : "// Connect a wallet to swap."}</pre>
        <p className="demo-help">{isEvmWallet
          ? "Each EVM network needs compatible routers, QuoterV2, fee tiers, token addresses, and liquidity. Auto picks the best configured V2/V3 quote."
          : isStellarWallet
            ? "Stellar asks Horizon for a strict-send path and matching trustlines. EVM router versions and V3 pool fees do not apply."
            : isSolanaWallet
              ? "The same tolerance argument controls slippage on both Solana routes. Mainnet swaps use Jupiter; Devnet swaps use Orca and require the configured pool tokens."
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
        <p className="demo-help">Choose an EVM network for the transfer; Cordy asks MetaMask to switch before sending. Other wallet families use their configured network. Choose an asset configured for the selected network and approve the transfer in your wallet.</p>
        <div className="demo-form-grid">
          {isEvmWallet && <label>
            EVM network
            <select
              value={selectedEvmNetwork?.chainId ?? ""}
              onChange={(event) => selectEvmNetwork(event.target.value)}
              disabled={busy || DEMO_EVM_NETWORKS.length === 0}
            >
              {DEMO_EVM_NETWORKS.map((network) => (
                <option key={network.chainId} value={network.chainId}>{network.name}</option>
              ))}
            </select>
          </label>}
          <label>
            Amount
            <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
          </label>
          <label>
            Asset symbol
            <select value={asset} onChange={(event) => setAsset(event.target.value)} disabled={busy || !authSession.chain}>
              <option value="">Default asset</option>
              {transferAssets.map((symbol) => <option key={symbol} value={symbol}>{symbol}</option>)}
            </select>
          </label>
          <label className="demo-recipient-field">
            Recipient address
            <input value={recipient} onChange={(event) => setRecipient(event.target.value)} placeholder="Paste recipient address" autoComplete="off" />
          </label>
        </div>
        <button className="demo-primary-button" type="button" onClick={() => void sendTransfer()} disabled={busy}>
          {busy ? "Working…" : "Send transfer"}
        </button>
        <pre className="demo-code">{isEvmWallet
          ? `const network = ${selectedEvmNetwork?.chainId ?? "selectedNetwork.chainId"};\nconst result = await cordy.transfer(${amount || '"1"'}, recipient, network${asset.trim() ? `, { asset: "${asset.trim()}" }` : ""});`
          : `const result = await cordy.transfer(${amount || '"1"'}, recipient${asset.trim() ? `, { asset: "${asset.trim()}" }` : ""});`}</pre>
      </section>

      <section className="demo-api-card">
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.bridge()</p>
            <h2>Bridge configured {selectedBridgeRoute?.internal.assetSymbol ?? "asset"}</h2>
          </div>
          <span className="demo-tag">{selectedBridgeRoute?.name ?? "No bridge route configured"}</span>
        </div>
        <p className="demo-help">Choose a configured route and source network. Cordy opens the EVM wallet modal automatically whenever the SDK needs an EVM connection. For Stellar/Solana → EVM, the bridge returns after the source burn; use burn recovery later to claim when Circle attestation is ready. The configured Mainnet route uses real USDC.</p>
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
        </div>
        <p className="demo-help">Recipient is taken from the connected wallet on {destinationNetwork?.networkName ?? "the destination network"}. EVM-to-EVM bridges use the same connected EVM account on both chains.</p>
        <button className="demo-primary-button" type="button" onClick={() => void runBridge()} disabled={busy || !selectedBridgeRoute}>
          {busy ? "Submitting bridge…" : `Bridge from ${selectedBridgeRoute?.[bridgeFrom].networkName ?? "…"}`}
        </button>
        <pre className="demo-code">{`const result = await cordy.bridge("${bridgeAmount || "10.5"}", "${bridgeFrom}", "${bridgeFrom === "internal" ? "external" : "internal"}", { routeId: "${bridgeRouteId}" });\nconsole.log(result);`}</pre>
        <p className="demo-help">{sourceMinimumAmount
          ? `This source requires more than ${sourceMinimumAmount} ${selectedBridgeRoute?.[bridgeFrom].assetSymbol}; the default amount is 10.5. `
          : "No minimum is configured for this source. "}Both directions need source-chain gas. Add or edit routes in bridge.json; the demo offers only routes configured there.</p>
      </section>

      <section className="demo-api-card">
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.burn_recovery()</p>
          <h2>Recover and claim a CCTP burn</h2>
          </div>
          <span className="demo-tag">{selectedRecoveryRoute?.id ?? "Choose a CCTP route"}</span>
        </div>
        <p className="demo-help">Paste the later <strong>Deposit For Burn</strong> transaction hash, not the earlier ERC-20 <strong>Approve</strong> hash. Cordy opens the EVM wallet modal automatically when recovery needs the recipient EVM connection. If Circle’s attestation is pending, retry with the same hash later. For EVM → Solana, connect the recipient Solana wallet; Phantom asks you to sign the claim and pay Solana gas.</p>
        <div className="demo-form-grid">
          <label>
            CCTP route
            <select value={recoveryRouteId} disabled={busy} onChange={(event) => setRecoveryRouteId(event.target.value)}>
              {DEMO_CCTP_ROUTES.map((route) => (
                <option key={route.id} value={route.id}>{route.id} · {route.name}</option>
              ))}
            </select>
          </label>
          <label>
            Deposit For Burn transaction hash
            <input value={recoveryBurnHash} onChange={(event) => setRecoveryBurnHash(event.target.value)} placeholder="0x… (not the Approve hash)" autoComplete="off" />
          </label>
        </div>
        <button className="demo-primary-button" type="button" onClick={() => void recoverBurn()} disabled={busy || !selectedRecoveryRoute || !recoveryBurnHash.trim()}>
            {busy ? "Recovering and claiming…" : "Recover and claim"}
        </button>
        <pre className="demo-code">{`const result = await cordy.burn_recovery({\n  burnTransactionHash,\n  routeId: "${selectedRecoveryRoute?.id ?? "route-id"}",\n});\n// Verifies the connected destination wallet, restores the record, and handles claiming.`}</pre>
      </section>

      <section className="demo-api-card">
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.tx_history()</p>
            <h2>EVM, Stellar, &amp; Solana transaction history</h2>
          </div>
          <span className="demo-tag">Pulsar + Stellar stores</span>
        </div>
        <p className="demo-help">View or clear locally saved transaction history. EVM and Solana transfers, swaps, and bridges are tracked by Pulsar, while Stellar transactions come from the Stellar store.</p>
        <div className="demo-button-row">
          <button type="button" onClick={() => setResult({ title: "EVM & Solana transaction history", data: cordy.tx_history() })} disabled={busy}>
            Read TX history
          </button>
          <button type="button" onClick={() => { cordy.tx_clearHistory(); setResult({ title: "EVM & Solana transaction history", data: { cleared: true, entries: cordy.tx_history() } }); }} disabled={busy}>
            Clear TX history
          </button>
        </div>
        <pre className="demo-code">{`const history = cordy.tx_history();\ncordy.tx_clearHistory();`}</pre>
      </section>

      <section className="demo-api-card">
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.fetch_bridge_vault()</p>
            <h2>LocalStorage recovery vault</h2>
          </div>
          <button type="button" className="demo-text-button" onClick={() => void refreshRecoveryVault()} disabled={recoveryVaultLoading}>
            {recoveryVaultLoading ? "Reading…" : "Refresh"}
          </button>
        </div>
        <p className="demo-help">The vault is automatically scoped to your active connected Cordy wallet. Cordy stores a non-exportable encryption key in this browser's IndexedDB, so bridge, recovery, and refresh do not ask for a separate message signature. This local key is not an authorization boundary against scripts running on this site. Clearing this site's browser data removes the recovery copy, not the on-chain burns.</p>
        {recoveryVaultError && <p className="demo-help" role="alert">{recoveryVaultError}</p>}
        {!recoveryVaultError && !recoveryVaultLoading && recoveryRecords.length === 0 && <p className="demo-help">No local CCTP recovery records found.</p>}
        {recoveryRecords.length > 0 && (
          <>
            <div className="demo-button-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
              {recoveryRecords.map((record) => (
                <div
                  key={record.burnTransactionHash}
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.75rem",
                    padding: "0.75rem 0.9rem",
                    border: "1px solid rgba(220, 210, 255, 0.12)",
                    borderRadius: "0.7rem",
                    background: "#0b0b10",
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                      {record.amount} {record.asset} · {record.fromNetwork} → {record.toNetwork}
                    </div>
                    <div className="demo-help" style={{ margin: "0.2rem 0 0", fontSize: "0.75rem", wordBreak: "break-all" }}>
                      {record.status} · {record.routeId} · {record.burnTransactionHash}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="demo-primary-button"
                    style={{ marginTop: 0 }}
                    disabled={busy}
                    onClick={() => void recoverBurn(record.burnTransactionHash, record.routeId)}
                  >
                    {busy ? "Recovering…" : (record.status as string) === "ready_to_mint" ? "Claim now" : "Recover & claim"}
                  </button>
                </div>
              ))}
            </div>
            <pre className="demo-code">{JSON.stringify(recoveryRecords, null, 2)}</pre>
          </>
        )}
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
