"use client";

import { ConnectGoogleSign, ConnectWalletBT } from "@cordystackx/cordy_minikit";

function PreviewContent() {
  return (
    <main className="preview-shell">
      <div className="preview-glow" aria-hidden="true" />
      <section className="preview-card">
        <div className="preview-brand">
          <div className="preview-logo">
            <img src="/cordy-logo.png" alt="Cordy Minikit" width="44" height="44" />
          </div>
          <div>
            <p className="preview-brand-name">Cordy Minikit</p>
            <p className="preview-brand-caption">Wallet connection preview</p>
          </div>
          <span className="preview-tag">Local demo</span>
        </div>

        <div className="preview-copy">
          <p className="preview-eyebrow">EVM · STELLAR · SOLANA</p>
          <h1>Your wallets, one simple connection.</h1>
          <p>Preview the Minikit wallet picker. Connect an EVM, Stellar, or Solana wallet with the available wallet extensions or WalletConnect.</p>
        </div>

        <div className="preview-action">
          <ConnectGoogleSign className="preview-connect-button" cons_session={true} navigate="/dashboard" title="Choose Network and Sign in with Google" />
          <p>Choose a network in the Cordy Minikit panel, then continue with Google.</p>
          <ConnectWalletBT className="preview-connect-button" cons_session={true} navigate={"/dashboard"} title="Choose a Wallet"  />
          <p>This opens the updated wallet dialog. Connecting does not send a transaction.</p>
        </div>

        <div className="preview-wallets" aria-label="Supported wallets">
          <span>WalletConnect</span><span>MetaMask</span><span>Phantom</span><span>Coinbase Wallet</span><span>Rainbow</span><span>Trust Wallet</span><span>Varial</span>
        </div>
      </section>
    </main>
  );
}

export default function Home() {
  return <PreviewContent />;
}
