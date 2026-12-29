import Image from "next/image";
import Link from "next/link";
import packageJson from "../../package.json";

const CORDY_MINIKIT_VERSION = packageJson.dependencies["@cordystackx/cordy_minikit"];

function GithubIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.55.1.76-.24.76-.54v-2.08c-3.1.68-3.76-1.32-3.76-1.32-.5-1.29-1.23-1.63-1.23-1.63-1.01-.69.08-.68.08-.68 1.12.08 1.7 1.15 1.7 1.15.99 1.7 2.6 1.21 3.23.92.1-.72.39-1.21.7-1.49-2.47-.28-5.07-1.24-5.07-5.51 0-1.22.44-2.22 1.15-3-.12-.28-.5-1.42.11-2.96 0 0 .94-.3 3.06 1.14a10.65 10.65 0 0 1 5.57 0c2.13-1.44 3.06-1.14 3.06-1.14.61 1.54.23 2.68.12 2.96.71.78 1.14 1.78 1.14 3.01 0 4.28-2.6 5.22-5.08 5.5.4.35.75 1.02.75 2.06v3.07c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z" /></svg>;
}

function DoraHacksIcon() {
  return <svg aria-hidden="true" viewBox="0 0 32 32" fill="none">
    <path d="M8 2.8h16L31.2 16 24 29.2H8L.8 16 8 2.8Z" fill="#F26F21" />
    <path d="M11 8.2h5.4c5.1 0 8.4 3 8.4 7.8s-3.3 7.8-8.4 7.8H11V8.2Zm5.1 11.8c2.7 0 4.3-1.5 4.3-4s-1.6-4-4.3-4h-.8v8h.8Z" fill="white" />
  </svg>;
}

function MenuIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>;
}

export function SiteHeader() {
  return (
    <header className="site-header">
      <Link className="brand" href="/" aria-label="Cordy Minikit home">
        <Image className="brand-logo" src="/cordy-logo.svg" alt="" width={34} height={34} priority />
        <span>Cordy<span className="brand-light"> Minikit</span></span>
        <span className="brand-version">v{CORDY_MINIKIT_VERSION}</span>
      </Link>
      <nav className="header-nav" aria-label="Main navigation">
        <Link className="header-recovery-link" href="https://demo-cordystackg.vercel.app/">Demo</Link>
        <Link className="header-recovery-link" href="/burn-recovery">Burn Recovery</Link>
        <a className="github-link" href="https://github.com/cordyStackX" target="_blank" rel="noreferrer" aria-label="Cordy Minikit on GitHub"><GithubIcon /></a>
        <a className="dorahacks-link" href="https://dorahacks.io/builder/cordystackx" target="_blank" rel="noreferrer" aria-label="CordyStackX on DoraHacks" title="DoraHacks"><DoraHacksIcon /></a>
        <Link className="header-cta" href="/docs">Get started</Link>
        <details className="mobile-menu">
          <summary aria-label="Open navigation menu"><MenuIcon /></summary>
          <div className="mobile-menu-panel">
            <Link href="https://demo-cordystackg.vercel.app/">Demo</Link>
            <Link href="/burn-recovery">Burn Recovery</Link>
            <a href="https://github.com/cordyStackX" target="_blank" rel="noreferrer"><GithubIcon /> GitHub</a>
            <a href="https://dorahacks.io/builder/cordystackx" target="_blank" rel="noreferrer"><DoraHacksIcon /> DoraHacks</a>
            <Link className="mobile-menu-cta" href="/docs">Get started</Link>
          </div>
        </details>
      </nav>
    </header>
  );
}
