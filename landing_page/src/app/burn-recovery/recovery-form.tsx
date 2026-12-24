"use client";

import { useState, type FormEvent } from "react";
import { BridgeEvmWalletModal, ConnectWalletBT, cordy, useDisconnectWallets, type CordyBridgeResult } from "@cordystackx/cordy_minikit";
import { useRecoveryEnvironment } from "../providers";

const testnetRecoveryRoutes = [
  { id: "sepolia-base-sepolia-usdc", name: "Ethereum Sepolia ↔ Base Sepolia · USDC" },
  { id: "solana-devnet-sepolia-usdc", name: "Solana Devnet ↔ Ethereum Sepolia · USDC" },
  { id: "stellar-testnet-sepolia-usdc", name: "Stellar Testnet ↔ Ethereum Sepolia · USDC" },
];
const mainnetRecoveryRoutes = [
  { id: "ethereum-base-mainnet-usdc", name: "Ethereum Mainnet ↔ Base Mainnet · USDC" },
  { id: "solana-mainnet-ethereum-mainnet-usdc", name: "Solana Mainnet ↔ Ethereum Mainnet · USDC" },
  { id: "stellar-mainnet-ethereum-mainnet-usdc", name: "Stellar Mainnet ↔ Ethereum Mainnet · USDC" },
];

export default function BurnRecoveryForm() {
  const { environment, setEnvironment } = useRecoveryEnvironment();
  const { disconnectAll } = useDisconnectWallets();
  const recoveryRoutes = environment === "mainnet" ? mainnetRecoveryRoutes : testnetRecoveryRoutes;
  const [hasChosenEnvironment, setHasChosenEnvironment] = useState(false);
  const [environmentChosen, setEnvironmentChosen] = useState(false);
  const [routeId, setRouteId] = useState(testnetRecoveryRoutes[0].id);
  const [burnTransactionHash, setBurnTransactionHash] = useState("");
  const [result, setResult] = useState<CordyBridgeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [switchingEnvironment, setSwitchingEnvironment] = useState(false);
  const [environmentError, setEnvironmentError] = useState("");
  const deliverySubmitted = Boolean(result?.success && (result.status === "submitted" || result.transactionHash));

  async function changeEnvironment() {
    if (switchingEnvironment || busy) return;
    setSwitchingEnvironment(true);
    setEnvironmentError("");
    try {
      const disconnected = await disconnectAll();
      if (!disconnected) {
        setEnvironmentError("Disconnect the current wallet before changing network environment.");
        return;
      }
      setEnvironmentChosen(false);
      setHasChosenEnvironment(false);
      setBurnTransactionHash("");
      setResult(null);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setEnvironmentError(`Could not disconnect the wallet: ${detail}`);
    } finally {
      setSwitchingEnvironment(false);
    }
  }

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
      <div><span className="recovery-step">01 / NETWORK</span><h2>Choose where you will connect</h2></div>
    </div>
    {!environmentChosen ? <div className="recovery-environment-choices" role="group" aria-label="Choose network environment">
      <button type="button" aria-pressed={hasChosenEnvironment && environment === "testnet"} className={`recovery-environment-choice${hasChosenEnvironment && environment === "testnet" ? " selected" : ""}`} onClick={() => {
        setEnvironment("testnet");
        setRouteId(testnetRecoveryRoutes[0].id);
        setHasChosenEnvironment(true);
        setResult(null);
      }}>
        <strong>Testnet</strong><span>Ethereum Sepolia, Base Sepolia, Solana Devnet, and Stellar Testnet</span>
      </button>
      <button type="button" aria-pressed={hasChosenEnvironment && environment === "mainnet"} className={`recovery-environment-choice${hasChosenEnvironment && environment === "mainnet" ? " selected" : ""}`} onClick={() => {
        setEnvironment("mainnet");
        setRouteId(mainnetRecoveryRoutes[0].id);
        setHasChosenEnvironment(true);
        setResult(null);
      }}>
        <strong>Mainnet</strong><span>Ethereum, Base, Solana, and Stellar Mainnet</span>
      </button>
      <button type="button" className="button button-primary recovery-environment-continue" disabled={!hasChosenEnvironment} onClick={() => setEnvironmentChosen(true)}>
        Continue
      </button>
      <p className="recovery-wallet-note" role="status">{hasChosenEnvironment
        ? "You can change this later; Cordy will disconnect the current wallet first."
        : "Select Testnet or Mainnet above. Continue will enable after you choose."}</p>
    </div> : <>
    <div className="recovery-environment-summary">
      <span><strong>{environment === "mainnet" ? "Mainnet selected" : "Testnet selected"}</strong><small>{environment === "mainnet" ? "Ethereum · Base · Solana · Stellar" : "Ethereum Sepolia · Base Sepolia · Solana Devnet · Stellar Testnet"}</small></span>
      <button type="button" className="recovery-environment-change" onClick={() => void changeEnvironment()} disabled={switchingEnvironment || busy}>
        {switchingEnvironment ? "Disconnecting…" : "Change network"}
      </button>
    </div>
    {environmentError ? <p className="recovery-mainnet-notice" role="alert">{environmentError}</p> : null}
    {environment === "mainnet" ? <p className="recovery-mainnet-notice">Mainnet recovery uses real USDC and requires network gas. Double-check the route and destination wallet before continuing.</p> : null}
    <div className="recovery-panel-heading">
      <div><span className="recovery-step">02 / WALLET</span><h2>Connect the destination wallet</h2></div>
      <ConnectWalletBT className="recovery-connect" />
    </div>
    <p className="recovery-wallet-note">Cordy detects the burn direction from the transaction hash. For EVM → Solana, connect the recipient&apos;s Solana wallet. For EVM → EVM, connect an EVM wallet; Cordy switches to the destination network when the mint is ready. For Stellar or Solana → EVM, Cordy opens the EVM wallet modal automatically when attestation is ready and an EVM connection is needed.</p>

    <form className="recovery-form" onSubmit={recoverBurn}>
      <label>
        <span>Bridge route</span>
        <select value={routeId} disabled={busy} onChange={(event) => setRouteId(event.target.value)}>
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
    </>}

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
    <BridgeEvmWalletModal />
  </>;
}
