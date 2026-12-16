"use client";

import { useState, type FormEvent } from "react";
import { ConnectWalletBT, cordy, type CordyBridgeResult } from "@cordystackx/cordy_minikit";

const recoveryRoutes = [
  { id: "solana-devnet-sepolia-usdc", name: "Solana Devnet ↔ Ethereum Sepolia · USDC" },
  { id: "stellar-testnet-sepolia-usdc", name: "Stellar Testnet ↔ Ethereum Sepolia · USDC" },
];

export default function BurnRecoveryForm() {
  const [routeId, setRouteId] = useState(recoveryRoutes[0].id);
  const [burnTransactionHash, setBurnTransactionHash] = useState("");
  const [result, setResult] = useState<CordyBridgeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const deliverySubmitted = Boolean(result?.success && (result.status === "submitted" || result.transactionHash));

  async function recoverBurn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !burnTransactionHash.trim()) return;
    setBusy(true);
    setResult(null);
    try {
      const recoveryResult = await cordy.burn_recovery({
        burnTransactionHash: burnTransactionHash.trim(),
        routeId,
      });
      setResult(recoveryResult);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setResult({ success: false, status: "burned", burnTransactionHash: burnTransactionHash.trim(), error: detail, errorDetail: detail });
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="recovery-panel-heading">
      <div><span className="recovery-step">01 / WALLET</span><h2>Connect the destination wallet</h2></div>
      <ConnectWalletBT className="recovery-connect" />
    </div>
    <p className="recovery-wallet-note">For EVM → Solana, connect the recipient&apos;s Solana wallet. For Stellar or Solana → EVM, connect the recipient&apos;s EVM wallet. The wallet approves any required claim or mint transaction.</p>

    <form className="recovery-form" onSubmit={recoverBurn}>
      <label>
        <span>Bridge route</span>
        <select value={routeId} onChange={(event) => setRouteId(event.target.value)}>
          {recoveryRoutes.map((route) => <option key={route.id} value={route.id}>{route.name}</option>)}
        </select>
      </label>
      <label>
        <span>Deposit For Burn transaction hash</span>
        <input
          autoComplete="off"
          spellCheck={false}
          placeholder="Paste the source-chain burn transaction hash"
          value={burnTransactionHash}
          onChange={(event) => setBurnTransactionHash(event.target.value)}
        />
        <small>Use the burn transaction hash, not the earlier token approval hash.</small>
      </label>
      <button className="button button-primary recovery-submit" type="submit" disabled={busy || !burnTransactionHash.trim()}>
        {busy ? "Checking burn…" : "Recover and claim"}
      </button>
    </form>

    {result ? (
      <section className={`recovery-result${deliverySubmitted ? " recovery-result-success" : result.status === "pending" ? " recovery-result-pending" : result.success ? " recovery-result-info" : " recovery-result-error"}`} aria-live="polite">
        <h2>{deliverySubmitted ? "Delivery submitted" : result.status === "pending" ? "Attestation pending" : result.success ? "Burn verified" : "Recovery result"}</h2>
        {result.status === "pending" ? <p>Circle has not completed attestation yet. Wait and retry with the same route and burn hash.</p> : null}
        {deliverySubmitted ? <p>{result.transactionHash ? "The destination transaction was submitted. Check its hash below for confirmation." : result.warning ?? "The destination has already received this message; no new transaction was needed."}</p> : null}
        {result.success && !deliverySubmitted && result.status !== "pending" ? <p>The burn is valid, but this route direction has no supported destination delivery step here. No claim or mint was submitted.</p> : null}
        {!result.success ? <p>{result.error ?? "Cordy could not continue this burn."}</p> : null}
        <pre>{JSON.stringify(result, null, 2)}</pre>
      </section>
    ) : null}
  </>;
}
