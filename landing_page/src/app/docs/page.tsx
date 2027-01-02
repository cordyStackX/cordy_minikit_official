import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import packageJson from "../../../package.json";
import { DocsReleaseNotice } from "./docs-release-notice";
import { DocsToc } from "./docs-toc";
import { DOC_PAGES, type DocsPageKey } from "./docs-config";

const CORDY_MINIKIT_VERSION = packageJson.dependencies["@cordystackx/cordy_minikit"];
const CHANGELOG_URL = "https://github.com/cordyStackX/cordy_minikit_official/blob/main/CHANGELOG.md";
const RELEASE_URL = `https://github.com/cordyStackX/cordy_minikit_official/releases/tag/v${CORDY_MINIKIT_VERSION}`;

function readUnreleasedUpdates(): { upcomingVersion?: string; notes: string[] } {
  const changelog = readFileSync(resolve(process.cwd(), "../CHANGELOG.md"), "utf8");
  const header = /^## \[Unreleased\](?:\s+[—–-]\s+planned for v?([^\s]+))?[^\n]*\n/m.exec(changelog);
  if (!header || header.index === undefined) return { notes: [] };
  const remaining = changelog.slice(header.index + header[0].length);
  const nextSection = /^##\s+\[/m.exec(remaining);
  const section = nextSection?.index === undefined ? remaining : remaining.slice(0, nextSection.index);
  const notes = section
    .split("\n")
    .filter((line) => /^-\s+/.test(line))
    .map((line) => line.replace(/^-\s+/, "").replace(/`([^`]+)`/g, "$1").replace(/\*\*/g, ""));
  return { upcomingVersion: header[1], notes };
}

// The root wallet provider uses browser APIs, so this route opts out of instant UI validation.
export const instant = false;

function ExternalIcon() {
  return <svg aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="M9 2h5v5M14 2 7 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M12 9v4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>;
}

function CodeBlock({ language, children }: { language: "bash" | "tsx" | "json" | "ts"; children: string }) {
  const tokenPattern = /(\/\/[^\n]*|"(?:\\.|[^"\\])*"(?=\s*:)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:import|from|export|default|const|let|var|async|await|function|return|if|else|new|type|as)\b|\b(?:true|false|null)\b|\b\d+(?:\.\d+)?\b|[A-Za-z_$][\w$]*(?=\s*\())/g;
  const parts: ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenPattern.exec(children)) !== null) {
    const token = match[0];
    const index = match.index ?? 0;
    if (index > cursor) parts.push(children.slice(cursor, index));

    let tokenClass = "code-function";
    if (token.startsWith("//")) tokenClass = "code-comment";
    else if (/^(?:"|')/.test(token)) {
      tokenClass = token.startsWith('"') && /^\s*:/.test(children.slice(index + token.length))
        ? "code-key"
        : "code-string";
    } else if (/^(?:import|from|export|default|const|let|var|async|await|function|return|if|else|new|type|as)$/.test(token)) {
      tokenClass = "code-keyword";
    } else if (/^(?:true|false|null)$/.test(token)) tokenClass = "code-literal";
    else if (/^\d/.test(token)) tokenClass = "code-number";

    parts.push(<span className={tokenClass} key={`${index}-${token}`}>{token}</span>);
    cursor = index + token.length;
  }

  if (cursor < children.length) parts.push(children.slice(cursor));

  return <pre className={`docs-code language-${language}`}><code>{parts}</code></pre>;
}

export default function DocsHome({ pageKey = "quick-start" }: { pageKey?: DocsPageKey }) {
  const unreleasedUpdates = readUnreleasedUpdates();
  const currentPage = DOC_PAGES[pageKey];
  const nextPageHref = pageKey === "quick-start" ? "/docs/wallet-session" : pageKey === "wallet-session" ? "/docs/wallet-operations" : pageKey === "wallet-operations" ? "/docs/asset-actions" : pageKey === "asset-actions" ? "/docs/bridge-recovery" : pageKey === "bridge-recovery" ? "/docs/resources" : "/docs";
  const nextPageLabel = pageKey === "resources" ? "Back to Quick Guide →" : "Next page →";

  return (
    <div className="documentation-layout">
      <header className="documentation-header">
        <Link className="documentation-brand" href="/" aria-label="Cordy Minikit home">
          <Image src="/cordy-logo.svg" alt="" width={33} height={33} priority />
          <span>Documentation</span>
        </Link>
        <div className="documentation-header-actions">
          <a href="https://github.com/cordyStackX/cordy_minikit_official" target="_blank" rel="noreferrer" aria-label="Open GitHub repository"><ExternalIcon /></a>
          <span className="docs-theme-mark" aria-label="Dark theme">◐</span>
          <DocsReleaseNotice
            version={CORDY_MINIKIT_VERSION}
            upcomingVersion={unreleasedUpdates.upcomingVersion}
            releaseUrl={RELEASE_URL}
            changelogUrl={CHANGELOG_URL}
            notes={unreleasedUpdates.notes}
            autoOpen={pageKey === "quick-start"}
          />
        </div>
      </header>

      <div className="documentation-body">
        <aside className="documentation-sidebar" aria-label="Documentation navigation">
          <div className="sidebar-project">CORDY MINIKIT<br /><span>DEVELOPER DOCUMENTATION</span></div>
          <Link className="sidebar-group" href="/docs">Introduction <span>⌄</span></Link>
          <Link className={`sidebar-item ${pageKey === "quick-start" ? "active" : ""}`} href="/docs">Quick Guide</Link>
          <div className="sidebar-label">DEVELOPERS</div>
          <Link className={`sidebar-item ${pageKey === "wallet-session" ? "active" : ""}`} href="/docs/wallet-session">Wallet sessions</Link>
          <Link className={`sidebar-item ${pageKey === "wallet-operations" ? "active" : ""}`} href="/docs/wallet-operations">Wallet operations</Link>
          <Link className={`sidebar-item ${pageKey === "asset-actions" ? "active" : ""}`} href="/docs/asset-actions">Asset actions</Link>
          <Link className={`sidebar-item ${pageKey === "bridge-recovery" ? "active" : ""}`} href="/docs/bridge-recovery">Bridge and recovery</Link>
          <Link className={`sidebar-item ${pageKey === "resources" ? "active" : ""}`} href="/docs/resources">Resources</Link>
          <div className="sidebar-bottom">
            <span className="version-dot" /> Cordy Minikit <span className="sidebar-version">v{CORDY_MINIKIT_VERSION}</span>
          </div>
        </aside>

        <main className="documentation-article">
          <div className="article-eyebrow">CORDY MINIKIT <span>›</span> DEVELOPERS <span>›</span> {currentPage.title.toUpperCase()}</div>
          <h1>{currentPage.title}</h1>
            <p className="article-lead">{currentPage.lead}</p>

          {pageKey === "quick-start" && <>
          <section id="install" className="article-section">
            <h2>Install</h2>
            <h3>pnpm</h3>
            <CodeBlock language="bash">{"$ pnpm add @cordystackx/cordy_minikit @tanstack/react-query"}</CodeBlock>
            <h3>npm</h3>
            <CodeBlock language="bash">{"$ npm install @cordystackx/cordy_minikit @tanstack/react-query"}</CodeBlock>
          </section>



          <section id="getting-started" className="article-section">
            <h2>Getting started</h2>
            <p>Install the package, then add <code>ProvidersClientWrapper</code> to your client provider tree. Pass separated JSON config files via <code>config</code>, <code>evm</code>, <code>nonEvm</code>, and <code>bridge</code>—or pass a single unified object via <code>assets</code>.</p>
            <h3>1. Create the client provider</h3>
            <p>In a Next.js app, create <code>app/providers.tsx</code>:</p>


            <CodeBlock language="tsx">{`
"use client";

import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  ProvidersClientWrapper,
  type CordyBridgeFileConfig,
  type CordyEvmConfig,
  type CordyNonEvmConfig,
  type CordyWalletConfig,
} from "@cordystackx/cordy_minikit";
import config from "@/config/config.json";
import evm from "@/config/evm.json";
import nonEvm from "@/config/non_evm.json";
import bridge from "@/config/bridge.json";

const queryClient = new QueryClient();

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ProvidersClientWrapper
        config={config as CordyWalletConfig}
        evm={evm as CordyEvmConfig}
        nonEvm={nonEvm as CordyNonEvmConfig}
        bridge={bridge as CordyBridgeFileConfig}
        wallets={{ solana: true, evm: true, stellar: true }}
        postQuantum={true} // or false
      >
        {children}
      </ProvidersClientWrapper>
    </QueryClientProvider>
  );
}

`}</CodeBlock>
            <h3>2. Wrap the application</h3>
            <p>Import the SDK wallet stylesheet in the root layout, then wrap the app with the provider:</p>
            <CodeBlock language="tsx">{`import type { ReactNode } from "react";
import "@cordystackx/cordy_minikit/dist/css/UI_Comp/styles.module.css";
import "./globals.css";
import Providers from "./providers";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body><Providers>{children}</Providers></body>
    </html>
  );
}`}</CodeBlock>
            <h3>Tailwind CSS with Turbopack</h3>
            <p>When using Tailwind CSS with Turbopack, apply its loader only to the app&apos;s <code>globals.css</code> in <code>next.config.ts</code>. A broad <code>*.css</code> rule can process the SDK CSS module and break the wallet picker styles.</p>
            <CodeBlock language="ts">{`import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;`}</CodeBlock>
            <h3>3. Render the wallet button</h3>
            <p>The wrapper sets up wallet and network clients for its children. Render <code>ConnectWalletBT</code> and use the <code>cordy.*</code> methods below it. Cordy supports configured EVM wallets, Stellar through Varial, and Solana wallets; provider and network availability can vary by configuration.</p>
            <CodeBlock language="tsx">{`"use client";

import { ConnectWalletBT } from "@cordystackx/cordy_minikit";

export function WalletAccess() {
  return <ConnectWalletBT className="" cons_session={true} navigate="/dashboard" title="Choose a wallet" />;
}`}</CodeBlock>
            <p>The optional <code>title</code> prop sets the button label and its browser tooltip. It defaults to <code>Connect Wallet</code>; when a connected wallet is shown outside a sign-in flow, the button continues to display its balance.</p>
            <h3>Choose which wallet families to show</h3>
            {/* <p role="note"><strong>Unreleased feature:</strong> wallet-family switches are available in the current development version and are not included in the latest published package yet. This example will work after a release containing this feature.</p> */}
            <p>All families are enabled by default. Set a family to <code>false</code> on <code>ProvidersClientWrapper</code> to hide it from the connect dialog. For an EVM-only app, add this prop to the wrapper in <code>app/providers.tsx</code>:</p>
            <CodeBlock language="tsx">{`<ProvidersClientWrapper
  assets={configuredAssets}
  wallets={{ evm: true, stellar: false, solana: false }}
>
  {children}
</ProvidersClientWrapper>`}</CodeBlock>
            <p>Use <code>{`{ evm: false }`}</code> to turn off only EVM; unspecified families remain enabled. You can also put a top-level <code>wallets</code> object in <code>assets.json</code> or <code>config.json</code>. Disabled families are hidden and Cordy API calls for them are rejected; this does not remove their code from the bundle.</p>
            <h3>Post-quantum preference</h3>
            <p><code>postQuantum</code> is an optional preference on <code>ProvidersClientWrapper</code>. Balance results include a <code>postQuantum</code> field that reports whether the active wallet is using a supported post-quantum signing path.</p>
            <p><strong>Current wallet integrations report <code>false</code> and continue with classic signing</strong>, even when the preference is <code>true</code>. Enabling it does not make your signatures quantum-safe.</p>
            <CodeBlock language="tsx">{`<ProvidersClientWrapper assets={configuredAssets} postQuantum={true}>
              {children}
            </ProvidersClientWrapper>`}</CodeBlock>
          </section>

          <section id="configuration" className="article-section">
            <h2>Configure assets</h2>
            <p>Split your public configuration into focused JSON files—<code>config.json</code>, <code>evm.json</code>, <code>non_evm.json</code>, and <code>bridge.json</code>—so each file stays small and easy to maintain, or combine them in one <code>assets.json</code>.</p>
            <h3><code>config.json</code></h3>
            <CodeBlock language="json">{`{
  "googleClientId": "your-web-client-id.apps.googleusercontent.com",
  "walletConnectProjectId": "your-public-project-id",
  "stellarWalletConnectProjectId": "your-public-project-id",
  "walletTheme": "theme-1"
}
`}</CodeBlock>
            <p><code>googleClientId</code> is optional and is the public OAuth web client ID for <code>ConnectGoogleSign</code>. See <a href="/docs/wallet-session#google-sign-in">Google sign-in setup</a> to configure its authorized origins and server verifier.</p>
            <h3>Choose a wallet picker theme</h3>
            <p><code>walletTheme</code> accepts <code>&quot;theme-1&quot;</code> or <code>&quot;theme-2&quot;</code> and defaults to <code>&quot;theme-1&quot;</code>. Both themes use the same wallet connections, enabled-family settings, and Cordy APIs. The connected-wallet panel shows the selected wallet&apos;s balance, including native SOL for Solana wallets.</p>
            <ul>
              <li><strong>Theme 1</strong> is the centered modal. Users first choose EVM or Non-EVM, then select a wallet. It supports embedded WalletConnect QR pairing for EVM and Varial Mobile/Stellar.</li>
              <li><strong>Theme 2</strong> is a centered wallet dialog with an EVM/Stellar-Solana switch, searchable wallet rows, and clear no-match feedback; its colors follow the system light/dark preference. Varial Mobile QR pairing appears beside the Stellar/Solana wallet list on screens wider than 790px and is hidden at 790px and below. EVM WalletConnect starts automatically with its QR beside the browser-wallet list on desktop; on smaller screens, select WalletConnect from its wallet row.</li>
            </ul>
            <CodeBlock language="json">{`{
  "walletTheme": "theme-2"
}`}</CodeBlock>
            <h3><code>evm.json</code></h3>
            <CodeBlock language="json">{`{
  "networks": [
    {
      "chainId": 11155111,
      "name": "Ethereum Sepolia",
      "nativeCurrency": { "name": "Sepolia Ether", "symbol": "ETH", "decimals": 18 },
      "rpcUrl": "https://ethereum-sepolia-rpc.publicnode.com",
      "blockExplorerUrl": "https://sepolia.etherscan.io/",
      "swapV3": {
        "routerAddress": "0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E",
        "quoterAddress": "0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3",
        "feeTiers": [100, 500, 3000, 10000],
        "routerType": "swapRouter02"
      },
      "wrappedNativeTokenAddress": "0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14"
    },
    {
      "chainId": 84532,
      "name": "Base Sepolia",
      "nativeCurrency": { "name": "Sepolia Ether", "symbol": "ETH", "decimals": 18 },
      "rpcUrl": "https://sepolia.base.org",
      "blockExplorerUrl": "https://sepolia.basescan.org/",
      "swapV3": {
        "routerAddress": "0x94cC0AaC535CCDB3C01d6787D6413C739ae12bc4",
        "quoterAddress": "0xC5290058841028F1614F3A6F0F5816cAd0df5E27",
        "feeTiers": [100, 500, 3000, 10000],
        "routerType": "swapRouter02"
      },
      "wrappedNativeTokenAddress": "0x4200000000000000000000000000000000000006"
    },
    {
      "chainId": 97,
      "name": "BNB Smart Chain Testnet",
      "nativeCurrency": { "name": "Test BNB", "symbol": "tBNB", "decimals": 18 },
      "rpcUrl": "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
      "blockExplorerUrl": "https://testnet.bscscan.com/"
    }
  ],
  "evm": {
    "11155111": [
      {
        "symbol": "USDT",
        "contractAddress": "0x7B1e05a39adF207a759EAf89E867dBcC1C615130",
        "decimals": 6
      },
      {
        "symbol": "USDC",
        "contractAddress": "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
        "decimals": 6
      }
    ],
    "84532": [
      {
        "symbol": "USDC",
        "contractAddress": "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
        "decimals": 6
      }
    ],
    "97": [
      {
        "symbol": "USDT",
        "contractAddress": "0x5d012516D129Ab3aE7673FE32E5ABFCD9be4d086",
        "decimals": 18
      }
    ]
  }
}
`}</CodeBlock>
            <h3><code>non_evm.json</code></h3>
            <CodeBlock language="json">{`{
  "stellarNetwork": {
    "horizonUrl": "https://horizon-testnet.stellar.org/",
    "sorobanRpcUrl": "https://soroban-testnet.stellar.org",
    "contractId": "CCXI.....",
    "networkPassphrase": "Test SDF Network ; September 2015"
  },
  "stellar": [
    {
      "symbol": "USDC",
      "type": "credit",
      "code": "USDC",
      "issuer": "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"
    },
    {
      "symbol": "USDT",
      "type": "credit",
      "code": "USDT",
      "issuer": "CBL6KD2LFMLAUKFFWNNXWOXFN73GAXLEA4WMJRLQ5L76DMYTM3KWQVJN"
    },
    {
      "symbol": "XLM",
      "type": "native"
    }
  ],
  "solanaNetwork": {
    "cluster": "devnet",
    "orcaPools": [
      "3KBZiL2g8C7tiJ32hTv5v3KM7aK9htpqTw4cTXz1HvPt"
    ]
  },
  "solana": [
    {
      "symbol": "SOL",
      "type": "native",
      "decimals": 9
    },
    {
      "symbol": "USDC",
      "type": "spl",
      "mint": "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
      "decimals": 6,
      "cluster": "devnet"
    },
    {
      "symbol": "devUSDC",
      "type": "spl",
      "mint": "BRjpCHtyQLNCo8gqRUr8jtdAj5AjPYQaoqbvcZiHok1k",
      "decimals": 6,
      "cluster": "devnet"
    },
    {
      "symbol": "USDT",
      "type": "spl",
      "mint": "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
      "decimals": 6,
      "cluster": "mainnet"
    },
    {
      "symbol": "USDC",
      "type": "spl",
      "mint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      "decimals": 6,
      "cluster": "mainnet"
    }
  ]
}
`}</CodeBlock>
            <h3>Configure Solana</h3>
            <p>Solana configuration has two parts: <code>solanaNetwork</code> selects the cluster and RPC used by wallet operations, while <code>solana</code> lists the native coin and SPL tokens available on that cluster. Set the cluster explicitly; if omitted, Cordy uses <code>mainnet</code>. An asset-level <code>cluster</code> filters that asset to one cluster, which lets the same symbol refer to different mints on Devnet and Mainnet.</p>
            <CodeBlock language="json">{`{
  "solanaNetwork": {
    "cluster": "devnet",
    "rpcUrl": "https://api.devnet.solana.com",
    "orcaPools": ["YOUR_DEVNET_WHIRLPOOL_ADDRESS"]
  },
  "solana": [
    {
      "symbol": "SOL",
      "type": "native",
      "decimals": 9
    },
    {
      "symbol": "devUSDC",
      "type": "spl",
      "mint": "YOUR_DEVNET_TOKEN_MINT",
      "decimals": 6,
      "cluster": "devnet"
    }
  ]
}`}</CodeBlock>
            <ul>
              <li><code>solanaNetwork.cluster</code> is <code>&quot;mainnet&quot;</code>, <code>&quot;devnet&quot;</code>, or <code>&quot;testnet&quot;</code>. This is the network Cordy reads from and asks the wallet to use.</li>
              <li><code>rpcUrl</code> is optional; without it, Cordy uses its default public RPC for the selected cluster. Set a provider URL for production reliability or rate limits.</li>
              <li>Native SOL uses <code>type: &quot;native&quot;</code> and has no mint. SPL tokens use <code>type: &quot;spl&quot;</code>, their token <code>mint</code> address, and the mint’s exact <code>decimals</code>.</li>
              <li><code>programId</code> is optional and defaults to the original SPL Token program. Set it to the Token-2022 program ID for a Token-2022 mint.</li>
              <li><code>orcaPools</code> lists configured Devnet Whirlpool addresses for Solana swaps. Mainnet swaps use Jupiter; Testnet has no configured swap route.</li>
            </ul>
            <p>To support both USDC mints, add two <code>USDC</code> entries with different <code>mint</code> and <code>cluster</code> values. The selected network decides which entry Cordy uses. Keep each mint, cluster, decimals, and swap-pool configuration matched to the same Solana network.</p>
            <h3><code>bridge.json</code></h3>
            <CodeBlock language="json">{`{
  "routes": [
    {
      "id": "sepolia-bsc-testnet-usdt",
      "name": "Ethereum Sepolia ↔ BNB Smart Chain Testnet · USDT",
      "resourceId": "0xac589789ed8c9d2c61f17b13369864b5f181e58eba230a6ee4ec4c3e7750cd1d",
      "internal": {
        "networkType": "evm",
        "chainId": 11155111,
        "networkName": "Ethereum Sepolia",
        "bridgeAddress": "0xc83AE6F73e8918750b87DD001E36093A1AB7b272",
        "tokenAddress": "0x7B1e05a39adF207a759EAf89E867dBcC1C615130",
        "assetSymbol": "USDT"
      },
      "external": {
        "networkType": "evm",
        "chainId": 97,
        "networkName": "BNB Smart Chain Testnet",
        "bridgeAddress": "0xbCAA929FdB16f5a7185C96A4Ed0CC4F25ab86E40",
        "tokenAddress": "0x5d012516D129Ab3aE7673FE32E5ABFCD9be4d086",
        "assetSymbol": "USDT"
      }
    },
    {
      "id": "sepolia-base-sepolia-usdc",
      "name": "Ethereum Sepolia ↔ Base Sepolia · USDC",
      "protocol": "cctp",
      "resourceId": "cctp-sepolia-base-sepolia",
      "internal": {
        "networkType": "evm",
        "chainId": 11155111,
        "networkName": "Ethereum Sepolia",
        "domain": 0,
        "assetSymbol": "USDC",
        "tokenAddress": "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
        "tokenMessenger": "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
        "messageTransmitter": "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275"
      },
      "external": {
        "networkType": "evm",
        "chainId": 84532,
        "networkName": "Base Sepolia",
        "domain": 6,
        "assetSymbol": "USDC",
        "tokenAddress": "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
        "tokenMessenger": "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
        "messageTransmitter": "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275"
      }
    },
    {
      "id": "stellar-testnet-sepolia-usdc",
      "name": "Stellar Testnet ↔ Ethereum Sepolia · USDC",
      "protocol": "cctp",
      "resourceId": "cctp-stellar-sepolia",
      "internal": {
        "networkType": "stellar",
        "networkName": "Stellar Testnet",
        "domain": 27,
        "assetSymbol": "USDC",
        "tokenAddress": "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
        "tokenMessengerMinter": "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP",
        "messageTransmitter": "CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY",
        "cctpForwarder": "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ",
        "tokenIssuer": "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"
      },
      "external": {
        "networkType": "evm",
        "networkName": "Ethereum Sepolia",
        "chainId": 11155111,
        "domain": 0,
        "assetSymbol": "USDC",
        "tokenMessenger": "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
        "messageTransmitter": "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275",
        "tokenAddress": "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238"
      }
    },
    {
      "id": "solana-devnet-sepolia-usdc",
      "name": "Solana Devnet ↔ Ethereum Sepolia · USDC",
      "protocol": "cctp",
      "resourceId": "cctp-solana-devnet-sepolia",
      "internal": {
        "networkType": "solana",
        "cluster": "devnet",
        "networkName": "Solana Devnet",
        "domain": 5,
        "assetSymbol": "USDC",
        "tokenAddress": "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
        "tokenMessengerMinter": "CCTPV2vPZJS2u2BBsUoscuikbYjnpFmbFsvVuJdgUMQe",
        "messageTransmitter": "CCTPV2Sm4AdWt5296sk4P66VBZ7bEhcARwFaaS9YPbeC"
      },
      "external": {
        "networkType": "evm",
        "networkName": "Ethereum Sepolia",
        "chainId": 11155111,
        "domain": 0,
        "assetSymbol": "USDC",
        "tokenMessenger": "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
        "messageTransmitter": "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275",
        "tokenAddress": "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238"
      }
    }
  ]
}
`}</CodeBlock>
            <p>Native EVM currencies come from <code>networks[].nativeCurrency</code>; group ERC-20 assets under <code>evm[&quot;&lt;chainId&gt;&quot;]</code>. Wallets may connect on another chain, but balance, transfer, and swap operations reject chains absent from <code>networks</code>. For Stellar, set a Horizon URL, Soroban RPC URL, and passphrase for the same network; the connected wallet must match it. See the <a href="https://github.com/cordyStackX/cordy_minikit_official/blob/main/docs/environment.md" target="_blank" rel="noreferrer">configuration reference</a> for all supported fields.</p>
            <p><code>bridge.json</code> can define <code>{`{ "routes": [...] }`}</code> directly or wrap it in <code>{`{ "bridge": { "routes": [...] } }`}</code>. Every route has an ID, two sides (<code>internal</code> and <code>external</code>), and a <code>networkType</code> for each side. EVM validator routes need a registered <code>resourceId</code>, deployed bridge and token addresses on both chains, and a relayer/validator service. The wallet signs the source approval and deposit; the destination release is asynchronous.</p>
            <p>For Stellar Testnet ↔ Ethereum Sepolia USDC, use <code>protocol: &quot;cctp&quot;</code>, Circle domain IDs (<code>27</code> for Stellar Testnet and <code>0</code> for Sepolia), and the deployed Circle contracts on both sides. Stellar also needs <code>sorobanRpcUrl</code>, Horizon, the matching passphrase, and a USDC trustline. Add the EVM chain/token to <code>networks</code> and <code>evm</code> in <code>evm.json</code>. The exact, copyable route configuration and direction-specific wallet requirements are in the <a href="https://github.com/cordyStackX/cordy_minikit_official/blob/main/docs/environment.md#bridge-routes" target="_blank" rel="noreferrer">bridge setup guide</a>.</p>
            <p>For apps that configure Cordy directly, import the client and separated JSON files (or unified <code>assets.json</code>), then call <code>cordy.configure()</code> once before balance, transfer, or swap operations:</p>
            <CodeBlock language="ts">{`import { cordy } from "@cordystackx/cordy_minikit";
import config from "./config.json";
import evm from "./evm.json";
import nonEvm from "./non_evm.json";
import bridge from "./bridge.json";

cordy.configure({ config, evm, nonEvm, bridge });`}</CodeBlock>
          </section>
          </>}

          {pageKey === "wallet-session" && <>
          <section id="authentication" className="article-section">
            <h2>Verify wallet sign-in</h2>
            <p>Set <code>cons_session</code> to require a signature before navigation. Cordy requests a SIWE challenge for EVM wallets or a SEP-10 challenge for Stellar, verifies the signature on your server, and creates an HTTP-only session cookie. A rejected or invalid signature leaves the user on the current page.</p>
            <CodeBlock language="tsx">{`<ConnectWalletBT cons_session={true} navigate="/dashboard" title="Sign in with wallet" />`}</CodeBlock>
            <h3>Configure the server</h3>
            <p>Create the server instance in a server-only module. The SDK never reads environment variables. Keep both values in your app&apos;s server environment, and never pass secrets through the client provider.</p>
            <CodeBlock language="ts">{`// src/lib/cordy-server.ts
import "server-only";
import { createCordyServer } from "@cordystackx/cordy_minikit/server";

export const cordyServer = createCordyServer({
  signingSecret: process.env.SIGNING_SECRET,
  jwtKey: process.env.JWT_SECRET,
  allowedDomains: ["app.example.com"],
  // trustedProxyHeaders: true, // only behind a proxy that overwrites forwarded headers
  // challengeNonceStore: yourAtomicNonceStore, // required for replay protection across instances
});`}</CodeBlock>
            <p><code>SIGNING_SECRET</code> is used to build Stellar SEP-10 challenges. <code>JWT_SECRET</code> must be a random value of at least 32 bytes. Challenges are single-use and auth JSON bodies are capped at 64 KiB. For serverless or multi-instance deployments, pass a shared atomic <code>CordyChallengeNonceStore</code>; the default store only covers one server process. Apply rate limits at the hosting platform or route middleware. Trust forwarded host/protocol headers only when your ingress overwrites them, and set <code>allowedDomains</code> to your production hosts. The default route prefix is <code>/services/cons</code>; mount the handler at <code>app/services/cons/[action]/route.ts</code>:</p>
            <CodeBlock language="ts">{`import { cordyServer } from "@/lib/cordy-server";

export const { GET, POST } = cordyServer.handler();`}</CodeBlock>
            <p>The folder path before <code>[action]</code> is the URL prefix. If you move the route to <code>app/api/cons/[action]/route.ts</code>, set <code>consPath=&quot;/api/cons&quot;</code> on <code>ProvidersClientWrapper</code> too. The route path and this prop must match; the SDK will request <code>/api/cons/challenge</code>, <code>/api/cons/verify</code>, <code>/api/cons/session</code>, and <code>/api/cons/disconnect</code>. Keep the default folder if you do not want to set <code>consPath</code>. For custom routing, the server instance also exposes <code>challenge(request)</code>, <code>verify(request)</code>, <code>session(request)</code>, and <code>disconnect(request)</code>.</p>
            <CodeBlock language="tsx">{`// app/providers.tsx, when the route is app/api/cons/[action]/route.ts
<ProvidersClientWrapper config={config} evm={evm} nonEvm={nonEvm} bridge={bridge} consPath="/api/cons">
  {children}
</ProvidersClientWrapper>`}</CodeBlock>
          </section>

          <section id="google-sign-in" className="article-section">
            <h2>Set up Google sign-in</h2>
            <p>Create an OAuth 2.0 client ID for a Web application in Google Cloud Console. Add <code>http://localhost:3000</code> to its authorized JavaScript origins for local development, and add the exact origin of each deployed site before using it there.</p>
            <p>Put the public client ID in the same <code>config.json</code> passed to <code>ProvidersClientWrapper</code>, and configure that same ID for the server verifier. The ID is not a secret; never put an OAuth client secret in browser configuration.</p>
            <CodeBlock language="json">{`{
  "googleClientId": "your-web-client-id.apps.googleusercontent.com"
}`}</CodeBlock>
            <CodeBlock language="ts">{`// src/lib/cordy-server.ts
export const cordyServer = createCordyServer({
  signingSecret: process.env.SIGNING_SECRET,
  jwtKey: process.env.JWT_SECRET,
  googleClientId: process.env.GOOGLE_CLIENT_ID,
});`}</CodeBlock>
            <p>Set <code>GOOGLE_CLIENT_ID</code> on the server to the exact same value as <code>config.googleClientId</code>. Keep the server-only module and Cordy route handler from the wallet setup above. Google sign-in uses Cordy&apos;s HTTP-only session; it does not require Supabase or connect a blockchain wallet.</p>
            <h3>Render the sign-in helper</h3>
            <CodeBlock language="tsx">{`"use client";

import { ConnectGoogleSign } from "@cordystackx/cordy_minikit";

export function GoogleSignIn() {
  return (
    <ConnectGoogleSign
      cons_session={true}
      navigate="/dashboard"
      title="Choose a network and continue with Google"
    />
  );
}`}</CodeBlock>
            <p>The optional <code>title</code> prop sets the network-picker trigger label and browser tooltip. It defaults to <code>Continue with Google</code>. By default, the helper opens the configured network gallery before showing Google&apos;s sign-in button. To skip the gallery, pass a network directly, such as <code>network="evm:84532"</code>, <code>network="stellar:testnet"</code>, or <code>network="solana:devnet"</code>. In that mode Google renders its own sign-in button, so <code>title</code> does not relabel that button. Network selection records a browser-local preference; it does not switch a connected wallet or authorize blockchain actions.</p>
          </section>

          <section id="wallet-checks" className="article-section">
            <h2>Read the authenticated session</h2>
            <p><code>cordy.cons_verify()</code> works by itself: call it when you need a one-time check of the current server session. You do not need to import <code>useConsSession()</code> for that. The hook is an optional React convenience that loads the session and updates the UI after sign-in or logout. Either one checks an existing session; sign-in must first succeed through <code>ConnectWalletBT</code> or <code>ConnectGoogleSign</code> and the server handler. Wallet sessions include an address and chain; Google sessions include the provider and available profile fields. Protect private data by checking <code>cordyServer.session(request)</code> on the server.</p>
            <h3>One-time check with the SDK function</h3>
            <CodeBlock language="ts">{`const wallet = await cordy.cons_verify();

if (wallet.authenticated) {
  console.log("Signed in:", wallet.provider, wallet.chain, wallet.address, wallet.email);
} else {
  console.log("Sign in to continue.");
}`}</CodeBlock>
            <h3>Reactive session state with the optional hook</h3>
            <CodeBlock language="tsx">{`const { loading, authenticated, provider, address, chain, email } = useConsSession();`}</CodeBlock>
          </section>

          <section id="disconnect" className="article-section">
            <h2>Sign out</h2>
            <p><code>cordy.cons_disconnect()</code> clears the server session. For wallet-backed sessions it also disconnects connected wallets; for Google sessions it signs out without disconnecting an unrelated wallet. The server handler must be mounted.</p>
            <CodeBlock language="ts">{`const result = await cordy.cons_disconnect();
if (!result.success) console.error(result.error);`}</CodeBlock>
          </section>
          </>}

          {pageKey === "wallet-operations" && <>
          <section id="tx-history" className="article-section">
            <h2>Transaction history</h2>
            <p>Cordy keeps local transaction history for <strong>EVM, Stellar, and Solana</strong>, scoped to the active wallet address. It covers transfers, swaps, bridge deposits, and CCTP submissions. EVM and Solana transactions are tracked with Pulsar, and Stellar entries use the same base fields and status values.</p>
            <p>Pulsar monitors submitted transactions and updates their local history as they are mined, reverted, cancelled, or replaced. EVM transfers, swaps, and bridge deposits keep waiting past Pulsar&apos;s default receipt window, so a slow transaction remains pending instead of returning a timeout while it could still be mined. Closing the page does not replay the original SDK operation; after reconnecting the same wallet, Cordy can continue tracking the saved transaction history.</p>
            <h3>Read history for the active wallet</h3>
            <CodeBlock language="ts">{`import { cordy } from "@cordystackx/cordy_minikit";
import type { CordyTxHistoryEntry } from "@cordystackx/cordy_minikit";

const history: CordyTxHistoryEntry[] = cordy.tx_history();
console.log(history);`}</CodeBlock>
            <h3>Clear history for the active wallet</h3>
            <CodeBlock language="ts">{`cordy.tx_clearHistory();`}</CodeBlock>
            <p><code>cordy.tx_history()</code> returns an empty array when no wallet is connected, and only includes entries matching the active EVM or Solana wallet address. <code>cordy.tx_clearHistory()</code> removes only the entries for that active wallet. If a transfer or swap page is interrupted, check transaction history and the network explorer before retrying: history tracks the submitted transaction, but it does not resume the app&apos;s in-page workflow or decide whether a separate approval completed.</p>
          </section>

          <section id="use-functions" className="article-section">
            <h2>Call functions from your app</h2>
            <p>Put SDK calls in client components under <code>ProvidersClientWrapper</code>. Call them from a button or form submit handler, then show the result or error. These are app-side actions: your UI gathers values, Cordy performs the wallet operation, and your UI displays the response.</p>
            <h3>Read and display a balance</h3>
            <CodeBlock language="tsx">{`async function refreshBalance() {
  const result = await cordy.balance({ asset: "USDC" });
  setMessage(result.success
    ? String(result.balance) + " " + String(result.asset) + " on " + String(result.network)
    : result.error ?? "Could not read balance.");
}

<button onClick={refreshBalance}>Refresh USDT</button>`}</CodeBlock>
            <h3>Send a transfer from a form</h3>
            <CodeBlock language="tsx">{`async function sendTransfer() {
  const result = await cordy.transfer(amount, recipient, { asset: "USDT" });
  setMessage(result.success
    ? "Transaction: " + result.transactionHash
    : result.error ?? "Transfer failed.");
}

<button onClick={sendTransfer}>Send USDT</button>`}</CodeBlock>
            <h3>Swap with selected options</h3>
            <CodeBlock language="tsx">{`const result = await cordy.swap(amount, fromAsset, toAsset, 0.5, {
  version: "auto",
  feeTiers: [500, 3000, 10000],
});`}</CodeBlock>
            <p>Here, <code>0.5</code> means 0.5% slippage. The fee tiers choose which V3 pools Cordy quotes: 500 is a 0.05% pool fee, 3000 is 0.30%, and 10000 is 1.00%. These are separate settings.</p>
            <h3>Bridge using a configured route</h3>
            <CodeBlock language="tsx">{`const result = await cordy.bridge(
  amount,
  "internal",
  "external",
  { routeId: "sepolia-bsc-testnet-usdt" },
);`}</CodeBlock>
            <p>Choose the route ID from <code>bridge.json</code> (or <code>assets.bridge.routes</code>). Cordy uses the connected destination wallet as the recipient; a supplied recipient must match it. Mount <code>BridgeEvmWalletModal</code> once if you want Cordy to open its EVM wallet dialog and prepare the route network when needed. For Stellar/Solana → EVM CCTP, <code>cordy.bridge()</code> returns after the source burn without opening the destination EVM modal; delivery is a later recovery step.</p>
            <p>For full examples with imports, session handling, errors, and logout, follow the <a href="https://github.com/cordyStackX/cordy_minikit_official/blob/main/docs/recipes.md" target="_blank" rel="noreferrer">Use Cordy in your app guide</a>.</p>
          </section>

          <section id="balance" className="article-section">
            <h2>Read a balance</h2>
            <p>Read an asset configured for the connected wallet’s network. Omit the asset option to use the configured default asset. For EVM wallets, you can optionally pass a configured chain ID or network name to read directly from that network’s RPC without forcing the wallet to switch networks.</p>
            <CodeBlock language="ts">{`const result = await cordy.balance({ asset: "USDC" });

// EVM-only: read from a specific configured network without switching
const sepoliaUsdc = await cordy.balance("USDC", 11155111);

if (!result.success) {
  console.error(result.error);
} else {
  console.log(result.balance, result.asset, result.network);
}`}</CodeBlock>
            <p>Example result:</p>
            <CodeBlock language="json">{`{
  "success": true,
  "network": "Ethereum Sepolia",
  "balance": "7622.5",
  "asset": "USDC",
  "postQuantum": false
}`}</CodeBlock>
            <p>Stellar results also include <code>trustline</code>. It is <code>true</code> when the account has the selected credit asset&apos;s trustline, or for native XLM. If a credit asset has no trustline, the result reports <code>trustline: false</code> and <code>balance: &quot;0&quot;</code>, so you can distinguish a missing trustline from an existing line with a zero balance.</p>
            <CodeBlock language="json">{`{
  "success": true,
  "network": "TESTNET",
  "balance": "0",
  "asset": "USDC",
  "trustline": false,
  "postQuantum": false
}`}</CodeBlock>
          </section>
          </>}

          {pageKey === "asset-actions" && <>
          <section id="contracts" className="article-section">
            <h2>Call a smart contract <span className="experimental-badge">BETA</span></h2>
            <p><code>cordy.contracts()</code> is in beta in Cordy Minikit 3.8.0-beta. It supports Stellar Soroban, EVM contracts, and Solana programs. Calls without a <code>network</code> keep using Stellar. Read-only calls simulate without wallet approval; writes request approval from the connected wallet.</p>
            <CodeBlock language="ts">{`const result = await cordy.contracts({
  contractId: "C...", // deployed Stellar contract
  method: "balance",
  args: [{ type: "address", role: "owner", value: "G..." }],
  readOnly: true,
});

if (result.success) {
  console.log(result.status, result.returnValue);
} else {
  console.error(result.error);
}`}</CodeBlock>
            <p>For EVM, pass <code>network: &quot;evm&quot;</code>, an ABI, contract address, method, and ABI arguments. Set <code>chainId</code> to a configured chain when needed. EVM bigint return values are converted to decimal strings.</p>
            <CodeBlock language="ts">{`const evmResult = await cordy.contracts({
  network: "evm",
  chainId: 11155111,
  contractAddress: "0x...",
  abi: ["function balanceOf(address owner) view returns (uint256)"],
  method: "balanceOf",
  args: ["0x..."],
  readOnly: true,
});`}</CodeBlock>
            <p>For Solana, pass a program ID, <code>0x</code>-prefixed instruction bytes, and account metas in the order expected by the program. Cordy handles simulation and wallet signing; your app supplies instruction data because each program has its own IDL and argument encoding.</p>
            <CodeBlock language="ts">{`const solanaResult = await cordy.contracts({
  network: "solana",
  programId: "...",
  method: "initialize",
  instructionData: "0x...",
  accounts: [
    { address: "...", isSigner: true, isWritable: true },
    { address: "...", isWritable: true },
  ],
  readOnly: true,
});`}</CodeBlock>
            <p>Stellar typed arguments support <code>address</code>, <code>bool</code>, <code>i128</code>, <code>string</code>, <code>u32</code>, and <code>u64</code>. Optional <code>role</code> values label arguments for people and are ignored when encoding. Configure <code>stellarNetwork.sorobanRpcUrl</code> and <code>stellarNetwork.networkPassphrase</code> for Soroban. See the <a href="https://github.com/cordyStackX/cordy_minikit_official/blob/main/docs/api.md#cordycontractsoptions" target="_blank" rel="noreferrer">full contracts API reference</a> for result fields and more examples.</p>
          </section>

          <section id="transfer" className="article-section">
            <h2>Transfer an asset</h2>
            <p>Transfers require an asset configured for the selected wallet network and wallet approval. EVM transfers can select a configured network by chain ID or full name; Cordy asks the connected wallet to switch before sending. Native EVM currencies come from the network configuration; ERC-20 assets are selected from the chain-keyed registry. Use an EVM address for EVM assets or a Stellar public address for Stellar assets.</p>
            <CodeBlock language="ts">{`const result = await cordy.transfer("1", recipient, {
  asset: "USDT",
});

if (!result.success) {
  console.error(result.error);
} else {
  console.log("Transaction:", result.transactionHash);
}

// Select Base Sepolia (84532); wallet approval is still required.
const evmResult = await cordy.transfer("1", recipient, 84532, {
  asset: "USDC",
});`}</CodeBlock>
            <p>Example result:</p>
            <CodeBlock language="json">{`{
  "success": true,
  "asset": "USDC",
  "network": "evm",
  "transactionHash": "0x54bff4265c0c95e71d7f91f6e37c153136c04d23fd1de3aee73738960a55e37b"
}`}</CodeBlock>
          </section>

          <section id="swap" className="article-section">
            <h2>Swap assets</h2>
            <p>Swap two configured assets on the connected wallet’s network, or pass an EVM chain ID/full network name after the amount to select a configured EVM network. Cordy requests a wallet network switch before quoting or submitting. The tolerance argument sets slippage as a percentage and defaults to <code>1</code> (1%). Swaps require wallet approval and available liquidity.</p>
            <CodeBlock language="ts">{`const result = await cordy.swap("10", "USDT", "BOT", 0.5, {
  version: "v3",
  feeTiers: [500, 3000],
});

if (!result.success) {
  console.error(result.error);
} else {
  console.log("Estimated output:", result.estimatedAmountOut);
  console.log("Transaction:", result.transactionHash);
}

// Omit the fourth argument to use the default 1 percent tolerance.`}</CodeBlock>
            <CodeBlock language="ts">{`// Select Base Sepolia (84532) instead of the wallet's current chain.
const evmResult = await cordy.swap("300", 84532, "USDC", "ETH", 0.5, {
  version: "auto",
  feeTiers: [100, 500, 3000, 10000],
});`}</CodeBlock>
            <p>Example result:</p>
            <CodeBlock language="json">{`{
  "success": true,
  "network": "evm",
  "from": "USDC",
  "to": "ETH",
  "amountIn": "1000",
  "estimatedAmountOut": "0.021436791889611988",
  "version": "v3",
  "feeTier": 100,
  "transactionHash": "0xdfcffb5bed6ee96685fc81798ac9cb36321cff1bd9697f6a7ab2edc48bdf94f7"
}`}</CodeBlock>
            <p>EVM swaps can use configured V2 and V3 routers. Auto compares available quotes; per-call <code>feeTiers</code> can restrict which V3 pools are quoted while leaving the network defaults intact. Common tiers are 500 (0.05%), 3000 (0.30%), and 10000 (1.00%). Slippage tolerance remains separate: it is fourth in the current-network call and fifth after an EVM network selector. Every chain needs its own router, QuoterV2, fee-tier, and token configuration. Native swaps also need the wrapped native token address. Stellar swaps use Horizon strict-send paths and need a valid path and matching trustlines.</p>
          </section>

          </>}

          {pageKey === "bridge-recovery" && <>
          <section id="bridge-api" className="article-section">
            <h2>Bridge assets</h2>
            <h3><code>cordy.bridge()</code></h3>
            <p>Choose a route from <code>bridge.json</code> (<code>routes[]</code>), then choose its direction. In a call, <code>internal</code> and <code>external</code> refer to the sides in that route. The demo offers Ethereum Sepolia ↔ BNB Smart Chain Testnet, Ethereum Sepolia ↔ Base Sepolia CCTP, Stellar Testnet ↔ Sepolia CCTP, and Solana Devnet ↔ Sepolia CCTP. These route configurations are under development and may change. See the <a href="https://github.com/cordyStackX/cordy_minikit_official/blob/main/docs/environment.md#bridge-routes" target="_blank" rel="noreferrer">route configuration guide</a>.</p>
            <CodeBlock language="ts">{`const result = await cordy.bridge(
  "10.5",
  "internal",
  "external",
  { routeId: "sepolia-bsc-testnet-usdt" },
);`}</CodeBlock>
            <p>Example result (CCTP source burn submitted; destination mint is still pending):</p>
            <CodeBlock language="json">{`{
  "success": true,
  "asset": "USDC",
  "from": "internal",
  "to": "external",
  "fromNetwork": "Ethereum Sepolia",
  "toNetwork": "Base Sepolia",
  "routeId": "sepolia-base-sepolia-usdc",
  "routeName": "Ethereum Sepolia ↔ Base Sepolia · USDC",
  "amount": "1000",
  "ownerAddress": "0x03CAB815047EB5952440E389AFc4563A6a20735B",
  "burnTransactionHash": "0x6a44ed0a03abbb51127bb232626b9b5b4a13fa0787370dcfee64955a7765818e",
  "approvalTransactionHash": "0x0b96757a63dc4a785b73d1725ab4fcfb40daae1df9567646b76a072a5c7780e6",
  "transactionHash": "0x6a44ed0a03abbb51127bb232626b9b5b4a13fa0787370dcfee64955a7765818e",
  "status": "pending"
}`}</CodeBlock>
            <p>EVM validator routes and Stellar/EVM CCTP routes use different contract fields; configure both sides under one route in <code>bridge.json</code>. EVM routes use <code>networkType: &quot;evm&quot;</code>, chain IDs, token/bridge addresses, and a validator-registered resource ID. Stellar CCTP uses <code>networkType: &quot;stellar&quot;</code> plus Circle domains and Soroban contract addresses; Stellar also needs a Soroban RPC and USDC trustline. See the <a href="https://github.com/cordyStackX/cordy_minikit_official/blob/main/docs/environment.md#bridge-routes" target="_blank" rel="noreferrer">full setup guide</a>.</p>
            <p>For Stellar → EVM and Solana → EVM CCTP, Cordy saves the source burn hash as soon as it is submitted, then disconnects the EVM wallet. After source-chain confirmation, <code>cordy.bridge()</code> returns <code>success: true</code> with <code>status: &quot;pending&quot;</code>; it does not wait for Circle attestation or the mint. If confirmation is still unknown, the result remains pending and includes the saved hash. Call <code>cordy.burn_recovery()</code> explicitly after the burn is indexed. The API returns pending without opening the modal while attestation is not ready; once ready, a mounted <code>BridgeEvmWalletModal</code> opens if the destination EVM wallet is disconnected, then the mint still needs transaction approval. Mounting the modal alone does not inspect or resume saved burns.</p>
            <p>For EVM → Solana and EVM → Stellar, the SDK saves the hash before waiting for the EVM receipt, then disconnects the EVM wallet after <code>depositForBurn</code> is confirmed. For EVM → Solana, once Circle attestation is ready, the connected Solana wallet signs and pays SOL for <code>receiveMessage</code>. For EVM → Stellar, keep the destination Stellar wallet connected; after attestation is ready, Freighter or Varial signs <code>mint_and_forward(message, attestation)</code> on the configured CCTP Forwarder and pays XLM. Cordy checks the CCTP nonce and preserves an unconfirmed Stellar transaction hash so retries check its status instead of blindly submitting a duplicate. This destination step does not use the EVM wallet modal. New local recovery records are AES-GCM encrypted in <code>localStorage</code> with a non-exportable per-wallet key in IndexedDB; they do not need a separate wallet message signature. Clearing this site&apos;s browser data deletes the local recovery copy but does not undo the on-chain burn.</p>
            <p>EVM ↔ EVM CCTP source burns are saved in the local recovery vault before confirmation. After Circle attestation is ready, <code>cordy.burn_recovery()</code> opens the mounted EVM wallet modal if needed, switches to the destination network, and submits <code>receiveMessage</code>. Approve the mint transaction and gas; Cordy checks the CCTP nonce and removes the vault record after a successful mint.</p>
            <p>The public recovery form includes EVM-to-EVM USDC routes for Ethereum Sepolia ↔ Base Sepolia on Testnet and Ethereum Mainnet ↔ Base Mainnet on Mainnet.</p>
            <h3>Recover a CCTP burn</h3>
            <p>Call <code>cordy.burn_recovery()</code> with the source burn hash (not an ERC-20 approval hash) and its configured route ID. Cordy checks Circle&apos;s message and recipient, restores the local record, and performs the supported destination step. It infers the burn direction by matching the hash against the selected route; no direction argument or selector is needed. If Circle has not indexed the burn or is waiting for source-chain confirmations, the API returns <code>status: &quot;pending&quot;</code> with a retryable message rather than reporting a failed burn. Confirm that the source transaction succeeded and retry with its Deposit For Burn hash. If the message is indexed but attestation is not ready, the result is also pending and the API does not open the EVM modal yet; retry the same call later. For routes with an EVM destination, a mounted <code>BridgeEvmWalletModal</code> opens when attestation is ready if that wallet is disconnected, and the same explicit recovery call continues after connection. EVM → Stellar instead asks the connected destination Stellar wallet to sign the CCTP Forwarder transaction; it does not open the EVM modal. Mounting the modal alone never scans or resumes saved burns.</p>
            <CodeBlock language="tsx">{`"use client";

import { BridgeEvmWalletModal, cordy } from "@cordystackx/cordy_minikit";

export function RecoverCctpBurn({ burnTransactionHash }: {
  burnTransactionHash: string;
}) {
  async function recover() {
    const result = await cordy.burn_recovery({
      burnTransactionHash,
      routeId: "stellar-testnet-sepolia-usdc",
    });

    if (!result.success) {
      console.error(result.error);
    } else if (result.status === "pending") {
      console.log("Still pending:", result.burnTransactionHash, result.transactionHash);
    } else {
      console.log("Destination transaction:", result.transactionHash);
    }
  }

  return (
    <>
      <button type="button" onClick={() => void recover()}>
        Recover and claim
      </button>
      <BridgeEvmWalletModal />
    </>
  );
}`}</CodeBlock>
            <p>Example result (destination transaction submitted):</p>
            <CodeBlock language="json">{`{
  "success": true,
  "from": "internal",
  "to": "external",
  "routeId": "stellar-testnet-sepolia-usdc",
  "routeName": "Stellar Testnet ↔ Ethereum Sepolia · USDC",
  "amount": "1000.0",
  "asset": "USDC",
  "fromNetwork": "Stellar Testnet",
  "toNetwork": "Ethereum Sepolia",
  "burnTransactionHash": "ee206e3513756103a209e19351b5321117c9cbe6c03f9f48e97ade9305d9e140",
  "transactionHash": "0xfc6b625f5b854d564ad5a0b22d6b69cf7ed6dd7fef06d2fdcc76f46848a24474",
  "status": "submitted",
  "ownerAddress": "GDF6PJYLDT6MC47VF46DCOK6BUXUVI5IT3Z23BNUHH2S7WWTNDN2PBCA"
}`}</CodeBlock>
            <h3>List the local recovery vault</h3>
            <p><code>CordyBridgeVaultRecord</code> is an exported TypeScript type for one saved recovery entry; it is not a function. <code>cordy.fetch_bridge_vault()</code> returns an array of these records for the active connected wallet, which the SDK resolves internally. Records contain recovery metadata such as the burn hash, route and direction, amount, recipient, asset, source/destination networks, and a <code>pending</code> or <code>ready_to_mint</code> status. The encrypted local copy is scoped by wallet address; the address itself is not an authorization boundary.</p>
            <p>When a wallet and CCTP routes are available, the provider runs an internal attestation monitor while the app is open. It checks Circle about every 15 seconds and persists <code>ready_to_mint</code> when an attestation is complete. The monitor dispatches <code>cordy:bridge-vault-updated</code> so the UI can refresh without a page reload. <code>cordy.fetch_bridge_vault()</code> remains a read-only lookup and does not submit a mint; call <code>cordy.burn_recovery()</code> explicitly to continue.</p>
            <CodeBlock language="ts">{`import { cordy } from "@cordystackx/cordy_minikit";
import type { CordyBridgeVaultRecord } from "@cordystackx/cordy_minikit";

const records: CordyBridgeVaultRecord[] = await cordy.fetch_bridge_vault();
for (const record of records) {
  console.log(record.burnTransactionHash, record.routeId, record.status);
}`}</CodeBlock>
            <CodeBlock language="ts">{`type CordyBridgeVaultRecord = {
  ownerAddress?: string;
  burnTransactionHash: string;
  from: "internal" | "external";
  to: "internal" | "external";
  routeId: string;
  routeName?: string;
  amount: string;
  recipient: string;
  asset: string;
  fromNetwork: string;
  toNetwork: string;
  fromNetworkType: "evm" | "stellar" | "solana";
  toNetworkType: "evm" | "stellar" | "solana";
  status: "pending" | "ready_to_mint";
  createdAt?: string;
  mintTransactionHash?: string;
};`}</CodeBlock>
            <p>Mount <code>BridgeEvmWalletModal</code> once to let Cordy manage EVM wallet prompts for bridge and recovery; no modal state or visibility props are required. The modal does not check for saved burns on mount. Stellar/Solana → EVM CCTP <code>cordy.bridge()</code> returns after the source burn and disconnects the EVM wallet when the source transaction is submitted. Call <code>cordy.burn_recovery()</code> explicitly with the burn hash and route ID to continue. Cordy detects the direction from the CCTP message; if attestation is pending, retry the same call later, and the SDK opens the modal only when an EVM connection is actually needed.</p>
            <CodeBlock language="tsx">{`"use client";

import { BridgeEvmWalletModal, cordy } from "@cordystackx/cordy_minikit";

export function CctpBridgeActions({ amount, burnTransactionHash }: {
  amount: string;
  burnTransactionHash: string;
}) {
  async function startBridge() {
    const result = await cordy.bridge(
      amount,
      "internal",
      "external",
      { routeId: "stellar-testnet-sepolia-usdc" },
    );
    if (!result.success) console.error(result.error);
    else console.log(result.status, result.burnTransactionHash);
  }

  async function recover() {
    const result = await cordy.burn_recovery({
      burnTransactionHash,
      routeId: "stellar-testnet-sepolia-usdc",
    });
    if (!result.success) console.error(result.error);
    else console.log(result.status, result.transactionHash);
  }

  return (
    <>
      <button type="button" onClick={() => void startBridge()}>Bridge USDC to Ethereum</button>
      <button type="button" onClick={() => void recover()}>Recover and claim</button>
      <BridgeEvmWalletModal />
    </>
  );
}`}</CodeBlock>
            <p>The demo&apos;s BOT testnet source requires more than 10 USDT, so the example uses 10.5. The external sides have no configured minimum. All demo route tokens are testnet assets with no real-world value.</p>
          </section>
          </>}

          {pageKey === "resources" && <>
          <section id="links" className="article-section">
            <h2>More resources</h2>
            <div className="resource-links">
              <a href="https://www.npmjs.com/package/@cordystackx/cordy_minikit" target="_blank" rel="noreferrer">NPM package <ExternalIcon /></a>
              <a href="https://walletconnect.com/" target="_blank" rel="noreferrer">WalletConnect <ExternalIcon /></a>
              <a href="https://socket.dev/npm/package/@cordystackx/cordy_minikit" target="_blank" rel="noreferrer">Socket Dev <ExternalIcon /></a>
              <a href="https://github.com/cordyStackX/cordy_minikit_official/tree/main/docs" target="_blank" rel="noreferrer">Full documentation <ExternalIcon /></a>
              <a href="https://dev-docs.botchain.ai/docs/Developers/quick-guide/" target="_blank" rel="noreferrer">BOT Chain Developer Quick Guide <ExternalIcon /></a>
              <a href="https://pulsar.docs.tuwa.io/" target="_blank" rel="noreferrer">Pulsar Developer Quick Guide <ExternalIcon /></a>
              <a href="https://developers.stellar.org/docs/build" target="_blank" rel="noreferrer">Stellar Developer Quick Guide <ExternalIcon /></a>
              <a href="https://solana.com/developers/docs" target="_blank" rel="noreferrer">Solana Developer Quick Guide <ExternalIcon /></a>
              <a href="https://docs.base.org/" target="_blank" rel="noreferrer">Base Developer Quick Guide <ExternalIcon /></a>
              <a href="https://github.com/cordyStackX/cordy_minikit_official/blob/main/CHANGELOG.md" target="_blank" rel="noreferrer">Changelog <ExternalIcon /></a>
            </div>
          </section>
          </>}
          <div className="article-footer"><Link href="/">← Back to Cordy Minikit</Link><Link href={nextPageHref}>{nextPageLabel}</Link></div>
        </main>

        <DocsToc sections={currentPage.sections} />
      </div>
    </div>
  );
}
