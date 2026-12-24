import Image from "next/image";
import Link from "next/link";
import { Fragment } from "react";
import ScrollRevealObserver from "./ScrollRevealObserver";
import packageJson from "../../package.json";
import integrations from "../config/json_conf/integrations.json";
import { SiteHeader } from "./site-header";

export const instant = false;

const CORDY_MINIKIT_VERSION = packageJson.dependencies["@cordystackx/cordy_minikit"];

const features = [
  {
    number: "01",
    title: "Connect wallets across ecosystems",
    description: "Use one TypeScript SDK to connect supported EVM wallets, Stellar wallets through Varial or WalletConnect, and Solana wallets such as Phantom.",
    icon: "◈",
  },
  {
    number: "02",
    title: "Wallet and asset operations",
    description: "Check the signed-in wallet, read native or token balances, transfer supported assets, and request quotes or execute swaps where configured.",
    icon: "↗",
  },
  {
    number: "03",
    title: "Configure networks and bridges",
    description: "Define EVM, Stellar, and Solana networks, tokens, and bridge routes in your app configuration. CCTP routes can be resumed or recovered after a confirmed burn.",
    icon: "⌘",
  },
];

const milestones = [
  { version: "1.0", name: "EVM foundations", detail: "Wallet connections and transaction helpers." },
  { version: "2.0", name: "Stellar support", detail: "Freighter, XLM transfers, balances, and wallet state." },
  { version: "3.0", name: "Unified SDK", detail: "Typed cordy APIs and JSON-based configuration." },
  { version: "3.5", name: "Solana + recovery", detail: "Solana support and more resilient cross-chain recovery.", current: true },
  { version: "4.0", name: "Community themes", detail: "Discover and reuse wallet panel designs shared online.", planned: true },
];

function RevealWords({ text, className, delayOffset = 0 }: { text: string; className?: string; delayOffset?: number }) {
  const words = text.split(/\s+/);
  return (
    <span className={className}>
      {words.map((word, index) => (
        <Fragment key={`${word}-${index}`}>
          {index > 0 ? " " : null}
          <span className="hero-word" style={{ animationDelay: `${(index + delayOffset) * 55}ms` }}>{word}</span>
        </Fragment>
      ))}
    </span>
  );
}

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
      <ScrollRevealObserver />
      <main className="site-shell">
      <SiteHeader />

      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-glow" aria-hidden="true" />
        <div className="hero-content">
          <div className="eyebrow"><span className="status-dot" /> OPEN SOURCE WALLET TOOLKIT <span className="eyebrow-divider">·</span> EVM + MULTI-CHAIN</div>
          <h1 id="hero-title"><RevealWords text="Build wallet experiences" /><br /><RevealWords className="hero-title-accent" text="from every angle." delayOffset={3} /></h1>
          <p className="hero-copy"><RevealWords text="A practical TypeScript toolkit for connecting wallets and working with assets across supported EVM, Stellar, and Solana networks." delayOffset={6} /></p>
          <a className="hero-socket-badge" href={`https://badge.socket.dev/npm/package/@cordystackx/cordy_minikit/${CORDY_MINIKIT_VERSION}`} target="_blank" rel="noreferrer" aria-label={`Socket security badge for Cordy Minikit ${CORDY_MINIKIT_VERSION}`}>
            <Image src={`https://badge.socket.dev/npm/package/@cordystackx/cordy_minikit/${CORDY_MINIKIT_VERSION}`} alt={`Socket badge for Cordy Minikit ${CORDY_MINIKIT_VERSION}`} width={145} height={22} unoptimized />
          </a>

          <div className="hero-actions">
            <Link className="button button-primary" href="/docs">Open the docs <ArrowIcon /></Link>
            <a className="button button-secondary" href="https://github.com/cordyStackX/cordy_minikit_official" target="_blank" rel="noreferrer"><GithubIcon /> View on GitHub</a>
          </div>

          <div className="install-block" aria-label="Install command">
            <span className="terminal-prompt">$</span>
            <code>pnpm install @cordystackx/cordy_minikit @tanstack/react-query</code>
            <span className="install-tag">NPM</span>
          </div>
          <p className="install-note">Configurations are evolving. Check the docs for current network and bridge availability.</p>
        </div>

        <div className="hero-visual" aria-label="Cordy Minikit supports configured EVM, Stellar, and Solana wallet connections">
          <div className="visual-system">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="visual-center">
              <Image className="visual-logo" src="/cordy-logo.svg" alt="Cordy Minikit" width={38} height={38} />
              <span className="visual-caption">ONE TOOLKIT</span>
              <strong>Many wallet<br />experiences.</strong>
            </div>
            <div className="network-orbit" role="group" aria-label="Supported wallet networks">
              <div className="network-planet planet-evm"><div className="network-chip chip-evm"><span className="chip-symbol">◇</span><span><b>EVM</b><small>Wallets &amp; networks</small></span></div></div>
              <div className="network-planet planet-solana"><div className="network-chip chip-solana"><span className="chip-symbol">◎</span><span><b>Solana</b><small>Wallet Standard</small></span></div></div>
              <div className="network-planet planet-stellar"><div className="network-chip chip-stellar"><span className="chip-symbol">✳</span><span><b>Stellar</b><small>Varial &amp; Soroban</small></span></div></div>
            </div>
          </div>
          <div className="visual-coordinate">SDK / 03.0</div>
        </div>
        <div className="hero-bottomline"><span>DESIGNED FOR BUILDERS</span><span>WALLET · ASSETS · ONCHAIN</span></div>
      </section>

      <section className="intro-section" aria-labelledby="intro-title">
        <div className="section-kicker scroll-reveal"><span /> THE CONNECTION LAYER</div>
        <h2 className="scroll-reveal" id="intro-title">Less glue code.<br /><span>More room to build.</span></h2>
        <p className="scroll-reveal">Cordy Minikit brings wallet connection and common onchain actions into a consistent developer experience, while your app stays in charge of configuration and user flows.</p>
        <Link className="text-link scroll-reveal" href="/docs">Explore the documentation <ArrowIcon /></Link>
      </section>

      <section className="integrations-section" aria-labelledby="integrations-title">
        <div className="integrations-heading scroll-reveal">
          <div>
            <div className="section-kicker"><span /> ECOSYSTEM CONNECTIONS</div>
            <h2 id="integrations-title">Built alongside<br /><span>good projects.</span></h2>
          </div>
        </div>
        <div className="integrations-showcase">
          <div className="integrations-grid">
          {integrations.slice(0, 3).map((integration, index) => (
              <article className={`integration-card scroll-reveal${index === 2 ? " integration-card-third" : ""}`} key={`${integration.name}-${index}`} style={{ animationDelay: `${index * 200}ms` }}>
                <div className="integration-card-topline">
                  <span className="integration-logo-wrap">
                    <Image src={integration.logo} alt={`${integration.name} logo`} width={42} height={42} unoptimized />
                  </span>
                  <span className="integration-category">{integration.category}</span>
                </div>
                <h3>{integration.name}</h3>
                <a className="integration-version" href={integration.tags} target="_blank" rel="noreferrer">{integration.versionLabel} {integration.version} <ArrowIcon /></a>
                <p>{integration.description}</p>
                <div className="integration-links">
                  <a href={integration.website} target="_blank" rel="noreferrer">Project site <ArrowIcon /></a>
                  <a href={integration.docs} target="_blank" rel="noreferrer">Documentation <ArrowIcon /></a>
                </div>
              </article>
            ))}
          </div>
          <Link className={`integrations-explore-link${integrations.length > 3 ? " integrations-explore-link-visible" : ""}`} href="/integrations">Explore more <ArrowIcon /></Link>
        </div>
      </section>

      <section className="architecture-section" aria-labelledby="architecture-title">
        <div className="section-kicker scroll-reveal"><span /> CONFIGURATION ARCHITECTURE</div>
        <div className="architecture-heading scroll-reveal">
          <div>
            <h2 id="architecture-title">Modular configuration.<br /><span>Every integration.</span></h2>
            <p>Split your wallet, EVM, non-EVM, and bridge settings into clean JSON files—or keep them in one typed configuration.</p>
          </div>
          <span className="architecture-badge">CONFIGURATION / OVERVIEW</span>
        </div>
        <div className="architecture-graph architecture-config-graph scroll-reveal" role="group" aria-label="Cordy Minikit configuration files">
          <div className="architecture-graph-heading"><span>FOUR CONFIGURATION FILES</span><span>USE SEPARATELY OR COMBINE IN <code>assets.json</code></span></div>
          <div className="architecture-lanes">
            <article className="architecture-lane lane-evm">
              <div className="lane-heading"><span className="lane-icon">01</span><div><strong>config.json</strong><small>Wallet connections and theme</small></div></div>
              <code className="lane-value">walletConnectProjectId · walletTheme</code>
            </article>
            <article className="architecture-lane lane-assets">
              <div className="lane-heading"><span className="lane-icon">02</span><div><strong>evm.json</strong><small>EVM networks and tokens</small></div></div>
              <code className="lane-value">networks[] · evm[chainId]</code>
            </article>
            <article className="architecture-lane lane-stellar">
              <div className="lane-heading"><span className="lane-icon">03</span><div><strong>non_evm.json</strong><small>Stellar and Solana settings</small></div></div>
              <code className="lane-value">stellarNetwork · stellar[] · solanaNetwork</code>
            </article>
            <article className="architecture-lane lane-bridge">
              <div className="lane-heading"><span className="lane-icon">04</span><div><strong>bridge.json</strong><small>Configured bridge routes</small></div></div>
              <code className="lane-value">routes[] · source · destination · protocol</code>
            </article>
          </div>
        </div>
        <Link className="text-link architecture-link scroll-reveal" href="/docs">Read the configuration guide <ArrowIcon /></Link>
      </section>

      <section className="milestones-section" aria-labelledby="milestones-title">
        <div className="milestones-heading scroll-reveal">
          <div>
            <div className="section-kicker"><span /> THE ROAD SO FAR</div>
            <h2 id="milestones-title">Built in milestones.</h2>
          </div>
          <p>Each release expands the networks and tools developers can build with Cordy Minikit.</p>
        </div>
        <ol className="milestone-list">
          {milestones.map((milestone, index) => (
            <li className={`milestone-card scroll-reveal${milestone.current ? " milestone-current" : ""}${milestone.planned ? " milestone-planned" : ""}`} key={milestone.version} style={{ transitionDelay: `${index * 200}ms` }}>
              {milestone.current ? <div className="milestone-sweep" aria-hidden="true" /> : null}
              <span className="milestone-version">{milestone.version}</span>
              {milestone.current ? <span className="milestone-state">CURRENT</span> : null}
              {milestone.planned ? <span className="milestone-state">PLANNED</span> : null}
              <h3>{milestone.name}</h3>
              <p>{milestone.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="features-section" aria-labelledby="features-title">
          <div className="features-heading scroll-reveal">
          <div>
            <div className="section-kicker"><span /> THE TOOLKIT</div>
            <h2 id="features-title">Wallet connections<br />and onchain actions.</h2>
          </div>
          <p>Connect supported wallets, work with configured assets, and build cross-network flows with a typed SDK.</p>
        </div>

        <div className="feature-grid">
          {features.map((feature, index) => (
            <article className="feature-card scroll-reveal" key={feature.number} style={{ animationDelay: `${index * 200}ms` }}>
              <div className="feature-sweep" aria-hidden="true" />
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
        <div className="banner-copy scroll-reveal">
          <div className="section-kicker"><span /> READY WHEN YOU ARE</div>
          <h2 id="banner-title">Your next build<br />starts here.</h2>
          <p>Follow the setup guide and make Cordy Minikit part of your stack.</p>
        </div>
        <Link className="button button-banner scroll-reveal" href="/docs">Open the docs <ArrowIcon /></Link>
      </section>

      <footer className="site-footer">
        <Link className="brand footer-brand scroll-reveal" href="/">
          <Image className="brand-logo" src="/cordy-logo.svg" alt="" width={30} height={30} /><span>Cordy<span className="brand-light"> Minikit</span></span>
        </Link>
        <span className="scroll-reveal">Open source tools for onchain builders.</span>
        <div className="footer-links scroll-reveal"><Link href="/docs">Documentation</Link><a href="https://github.com/cordyStackX/cordy_minikit_official" target="_blank" rel="noreferrer" aria-label="GitHub"><GithubIcon /></a></div>
      </footer>
      </main>
    </>
  );
}
