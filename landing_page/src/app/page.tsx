import Image from "next/image";
import Link from "next/link";
import DevelopmentNotice from "./DevelopmentNotice";

const features = [
  {
    number: "01",
    title: "One wallet layer",
    description: "Connect supported EVM, Stellar, and Solana wallets through one evolving TypeScript toolkit.",
    icon: "◈",
  },
  {
    number: "02",
    title: "Useful primitives",
    description: "Read balances, transfer assets, and build swaps with a small, typed API.",
    icon: "↗",
  },
  {
    number: "03",
    title: "Your config, your networks",
    description: "Pass networks and assets from your app. Keep your integrations in your control.",
    icon: "⌘",
  },
];

function GithubIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.55.1.76-.24.76-.54v-2.08c-3.1.68-3.76-1.32-3.76-1.32-.5-1.29-1.23-1.63-1.23-1.63-1.01-.69.08-.68.08-.68 1.12.08 1.7 1.15 1.7 1.15.99 1.7 2.6 1.21 3.23.92.1-.72.39-1.21.7-1.49-2.47-.28-5.07-1.24-5.07-5.51 0-1.22.44-2.22 1.15-3-.12-.28-.5-1.42.11-2.96 0 0 .94-.3 3.06 1.14a10.65 10.65 0 0 1 5.57 0c2.13-1.44 3.06-1.14 3.06-1.14.61 1.54.23 2.68.12 2.96.71.78 1.14 1.78 1.14 3.01 0 4.28-2.6 5.22-5.08 5.5.4.35.75 1.02.75 2.06v3.07c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
      <path d="M4.5 10h11m-4.5-4.5L15.5 10 11 14.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Home() {
  return (
    <>
      <DevelopmentNotice />
      <main className="site-shell">
      <header className="site-header">
        <Link className="brand" href="/" aria-label="Cordy Minikit home">
          <Image className="brand-logo" src="/cordy-logo.svg" alt="" width={34} height={34} priority />
          <span>Cordy<span className="brand-light"> Minikit</span></span>
          <span className="brand-version">3.0</span>
        </Link>

        <nav className="header-nav" aria-label="Main navigation">
          <a className="github-link" href="https://github.com/cordyStackX/cordy_minikit_official" target="_blank" rel="noreferrer" aria-label="Cordy Minikit on GitHub">
            <GithubIcon />
          </a>
          <Link className="header-cta" href="/docs">Get started</Link>
        </nav>
      </header>

      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-glow" aria-hidden="true" />
        <div className="hero-content">
          <div className="eyebrow"><span className="status-dot" /> OPEN SOURCE WALLET TOOLKIT <span className="eyebrow-divider">·</span> EVM + MULTI-CHAIN</div>
          <h1 id="hero-title">Build wallet experiences<br /><span>from every angle.</span></h1>
          <p className="hero-copy">A practical TypeScript toolkit for connecting wallets and working with assets across supported EVM, Stellar, and Solana networks.</p>

          <aside className="development-banner" role="note">
            <strong>Development preview</strong>
            <span>Some wallet, network, and bridge configurations are still being built and may change.</span>
            <Link href="/docs">Check the docs <ArrowIcon /></Link>
          </aside>

          <div className="hero-actions">
            <Link className="button button-primary" href="/docs">Open the docs <ArrowIcon /></Link>
            <a className="button button-secondary" href="https://github.com/cordyStackX/cordy_minikit_official" target="_blank" rel="noreferrer"><GithubIcon /> View on GitHub</a>
          </div>

          <div className="install-block" aria-label="Install command">
            <span className="terminal-prompt">$</span>
            <code>pnpm install @cordystackx/cordy_minikit</code>
            <span className="install-tag">NPM</span>
          </div>
          <p className="install-note">Configurations are evolving. Check the docs for current network and bridge availability.</p>
        </div>

        <div className="hero-visual" aria-label="Cordy Minikit supports configured EVM, Stellar, and Solana wallet connections">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="visual-center">
            <Image className="visual-logo" src="/cordy-logo.svg" alt="Cordy Minikit" width={38} height={38} />
            <span className="visual-caption">ONE TOOLKIT</span>
            <strong>Many wallet<br />experiences.</strong>
          </div>
          <div className="network-chip chip-evm"><span className="chip-symbol">◇</span><span><b>EVM</b><small>Wallets & networks</small></span></div>
          <div className="network-chip chip-solana"><span className="chip-symbol">◎</span><span><b>Solana</b><small>Wallet Standard</small></span></div>
          <div className="network-chip chip-stellar"><span className="chip-symbol">✳</span><span><b>Stellar</b><small>Varial & Soroban</small></span></div>
          <div className="visual-coordinate">SDK / 03.0</div>
        </div>
        <div className="hero-bottomline"><span>DESIGNED FOR BUILDERS</span><span>WALLET · ASSETS · ONCHAIN</span></div>
      </section>

      <section className="intro-section" aria-labelledby="intro-title">
        <div className="section-kicker"><span /> THE CONNECTION LAYER</div>
        <h2 id="intro-title">Less glue code.<br /><span>More room to build.</span></h2>
        <p>Cordy Minikit brings wallet connection and common onchain actions into a consistent developer experience, while your app stays in charge of configuration and user flows.</p>
        <Link className="text-link" href="/docs">Explore the documentation <ArrowIcon /></Link>
      </section>

      <section className="architecture-section" aria-labelledby="architecture-title">
        <div className="section-kicker"><span /> CONFIGURATION ARCHITECTURE</div>
        <div className="architecture-heading">
          <div>
            <h2 id="architecture-title">Modular configuration.<br /><span>Every integration.</span></h2>
            <p>Split your wallet, EVM, non-EVM, and bridge settings into clean JSON files—or keep them in one typed configuration.</p>
          </div>
          <span className="architecture-badge">CONFIGURATION / OVERVIEW</span>
        </div>
        <div className="architecture-graph architecture-config-graph" role="img" aria-label="JSON configuration map showing config.json, evm.json, non_evm.json, and bridge.json">
          <div className="architecture-source">
            <span className="architecture-node-icon">◇</span>
            <strong>config / evm / non_evm / bridge</strong>
            <small>Separated or unified JSON</small>
          </div>
          <div className="architecture-lanes">
            <article className="architecture-lane lane-evm">
              <div className="lane-heading"><span className="lane-icon">01</span><div><strong>config.json</strong><small>Wallet infrastructure</small></div></div>
              <code className="lane-value">walletConnectProjectId · stellarWalletConnectProjectId</code>
            </article>
            <article className="architecture-lane lane-assets">
              <div className="lane-heading"><span className="lane-icon">02</span><div><strong>evm.json · networks[]</strong><small>EVM network registry</small></div></div>
              <code className="lane-value">chainId · rpcUrl · nativeCurrency</code>
            </article>
            <article className="architecture-lane lane-stellar">
              <div className="lane-heading"><span className="lane-icon">03</span><div><strong>evm.json · evm[&quot;chainId&quot;]</strong><small>Chain-scoped assets</small></div></div>
              <code className="lane-value">symbol · contractAddress · decimals</code>
            </article>
            <article className="architecture-lane lane-bridge">
              <div className="lane-heading"><span className="lane-icon">04</span><div><strong>non_evm.json · stellarNetwork</strong><small>Stellar infrastructure</small></div></div>
              <code className="lane-value">horizonUrl · sorobanRpcUrl · passphrase</code>
            </article>
            <article className="architecture-lane lane-stellar">
              <div className="lane-heading"><span className="lane-icon">05</span><div><strong>non_evm.json · stellar / solana</strong><small>Non-EVM assets &amp; cluster</small></div></div>
              <code className="lane-value">stellar[] · solanaNetwork.cluster</code>
            </article>
            <article className="architecture-lane lane-bridge">
              <div className="lane-heading"><span className="lane-icon">06</span><div><strong>bridge.json · routes[]</strong><small>Cross-network routes</small></div></div>
              <code className="lane-value">internal · external · protocol</code>
            </article>
          </div>
        </div>
        <Link className="text-link architecture-link" href="/docs">Read the configuration guide <ArrowIcon /></Link>
      </section>

      <section className="features-section" aria-labelledby="features-title">
        <div className="features-heading">
          <div>
            <div className="section-kicker"><span /> THE TOOLKIT</div>
            <h2 id="features-title">Everything you need<br />to get connected.</h2>
          </div>
          <p>Start with the building blocks. Bring your own network configuration, assets, and product ideas.</p>
        </div>

        <div className="feature-grid">
          {features.map((feature) => (
            <article className="feature-card" key={feature.number}>
              <div className="feature-topline"><span>{feature.number} / 03</span><span className="feature-icon">{feature.icon}</span></div>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
              <div className="feature-rule" />
              <span className="feature-foot">CORDY MINIKIT · TYPESCRIPT</span>
            </article>
          ))}
        </div>
      </section>

      <section className="docs-banner" aria-labelledby="banner-title">
        <div className="banner-orb" aria-hidden="true" />
        <div className="banner-copy">
          <div className="section-kicker"><span /> READY WHEN YOU ARE</div>
          <h2 id="banner-title">Your next build<br />starts here.</h2>
          <p>Follow the setup guide and make Cordy Minikit part of your stack.</p>
        </div>
        <Link className="button button-banner" href="/docs">Open the docs <ArrowIcon /></Link>
      </section>

      <footer className="site-footer">
        <Link className="brand footer-brand" href="/">
          <Image className="brand-logo" src="/cordy-logo.svg" alt="" width={30} height={30} /><span>Cordy<span className="brand-light"> Minikit</span></span>
        </Link>
        <span>Open source tools for onchain builders.</span>
        <div className="footer-links"><Link href="/docs">Documentation</Link><a href="https://github.com/cordyStackX/cordy_minikit_official" target="_blank" rel="noreferrer" aria-label="GitHub"><GithubIcon /></a></div>
      </footer>
      </main>
    </>
  );
}
