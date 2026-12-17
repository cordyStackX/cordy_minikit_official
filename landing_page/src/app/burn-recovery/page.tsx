import Image from "next/image";
import Link from "next/link";
import BurnRecoveryForm from "./recovery-form";

// Wallet providers require browser APIs, so this route opts out of instant UI validation.
export const instant = false;

export default function BurnRecoveryPage() {
  return (
    <main className="site-shell">
      <header className="site-header">
        <Link className="brand" href="/" aria-label="Cordy Minikit home">
          <Image className="brand-logo" src="/cordy-logo.svg" alt="" width={34} height={34} priority />
          <span>Cordy<span className="brand-light"> Minikit</span></span>
          <span className="brand-version">3.5</span>
        </Link>
        <nav className="header-nav" aria-label="Main navigation">
          <Link className="header-recovery-link" href="https://demo-cordystackg.vercel.app/">Demo</Link>
          <Link className="header-recovery-link active" href="/burn-recovery" aria-current="page">Burn Recovery</Link>
          <Link className="header-cta" href="/docs">Get started</Link>
        </nav>
      </header>

      <section className="recovery-page" aria-labelledby="recovery-title">
        <div className="section-kicker"><span /> CCTP DELIVERY</div>
        <h1 id="recovery-title">Recover a pending burn.</h1>
        <p className="recovery-lead">Choose Testnet or Mainnet and the route, then enter the <strong>Deposit For Burn transaction hash</strong>. Cordy detects the burn direction from the hash and opens the EVM wallet dialog automatically when the destination EVM connection is needed. If Circle&apos;s attestation is pending, retry with the same hash and route.</p>

        <div className="recovery-panel">
          <BurnRecoveryForm />
        </div>

        <aside className="recovery-notes">
          <h2>Before you recover</h2>
          <ul>
            <li>EVM-to-EVM USDC recovery is available for Ethereum Sepolia ↔ Base Sepolia and Ethereum Mainnet ↔ Base Mainnet. Other testnet routes use Solana Devnet or Stellar Testnet; other mainnet routes use Solana Mainnet or Stellar Mainnet.</li>
            <li>Circle attestation can take time. A pending response is safe to retry with the same burn hash and route.</li>
            <li>For Stellar/Solana → EVM, Cordy verifies the burn and waits for Circle&apos;s attestation before opening the EVM wallet dialog when needed.</li>
            <li>Solana claims require a wallet signature and SOL for fees. EVM → Stellar claims require the recipient Stellar wallet to sign and pay XLM for the CCTP Forwarder transaction.</li>
            <li>EVM mints require an EVM transaction approval. EVM → Stellar recovery does not need the EVM wallet modal.</li>
          </ul>
          <Link className="text-link" href="/docs#bridge-api">Read the bridge and recovery docs <span aria-hidden="true">→</span></Link>
        </aside>
      </section>

      <footer className="site-footer">
        <Link className="brand footer-brand" href="/"><Image className="brand-logo" src="/cordy-logo.svg" alt="" width={30} height={30} /><span>Cordy<span className="brand-light"> Minikit</span></span></Link>
        <span>Open source tools for onchain builders.</span>
        <Link href="/docs">Documentation</Link>
      </footer>
    </main>
  );
}
