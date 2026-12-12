"use client";

import { ConnectWalletBT } from "@cordystackx/cordy_minikit";

function PreviewContent() {
  return (
    <main className="preview-shell">
      <div className="preview-glow" aria-hidden="true" />
      <section className="preview-card">
        <div className="preview-brand">
          <div className="preview-logo">
            <img src="/cordy-logo.svg" alt="Cordy Minikit" width="44" height="44" />
          </div>
          <div>
            <p className="preview-brand-name">Cordy Minikit</p>
            <p className="preview-brand-caption">Wallet connection preview</p>
          </div>
          <span className="preview-tag">Local demo</span>
        </div>

        <div className="preview-copy">
          <p className="preview-eyebrow">EVM + STELLAR</p>
          <h1>Your wallets, one simple connection.</h1>
          <p>Preview the Minikit connection dialog. Choose an EVM wallet or connect Freighter for Stellar.</p>
        </div>

        <div className="preview-action">
          <ConnectWalletBT className="preview-connect-button" cons_session={true} navigate={"/dashboard"} />
          <p>This opens the updated wallet dialog. Connecting does not send a transaction.</p>
        </div>

        <div className="preview-wallets" aria-label="Supported wallets">
          <span>MetaMask</span><span>WalletConnect</span><span>Coinbase Wallet</span><span>Freighter</span>
        </div>
      </section>
    </main>
  );
}

export default function Home() {
  return <PreviewContent />;
}
