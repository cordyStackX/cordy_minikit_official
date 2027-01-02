# Provider and wallet UI setup

## Install

```bash
pnpm add @cordystackx/cordy_minikit @tanstack/react-query
```

The package expects React 18 or newer and a client-side React environment for wallet UI.

## Add the provider wrapper

Create a client component such as `app/providers.tsx`:

```tsx
"use client";

import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  ProvidersClientWrapper,
  type CordyAssetsConfig,
} from "@cordystackx/cordy_minikit";
import assets from "./assets.json";

const queryClient = new QueryClient();
const configuredAssets = assets as CordyAssetsConfig;

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ProvidersClientWrapper assets={configuredAssets}>
        {children}
      </ProvidersClientWrapper>
    </QueryClientProvider>
  );
}
```

Wrap the application in `app/layout.tsx`:

```tsx
import "@cordystackx/cordy_minikit/dist/css/UI_Comp/styles.module.css";
import "./globals.css";
import Providers from "./providers";

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
```

The SDK stylesheet import belongs in the root layout so the wallet picker styles load throughout the app.

### Tailwind CSS with Turbopack

If the app uses Tailwind CSS with Turbopack, limit the Tailwind loader rule to the app's `globals.css` in `next.config.ts`:

```ts
import type { NextConfig } from "next";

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

export default nextConfig;
```

Avoid a broad `"*.css"` Tailwind rule: it can also process the SDK's CSS module and break its scoped wallet picker styles.

`ProvidersClientWrapper` configures Wagmi, WalletConnect, EVM networks, Stellar endpoints, and the asset registry from either a unified `assets` JSON or separated config files (`config`, `evm`, `nonEvm`, and `bridge`). The wrapper must be above `ConnectWalletBT` and any component that calls `cordy.balance()` or `cordy.transfer()`. No `NEXT_PUBLIC_*` wallet or network variables are required.

## Enable only the wallet families you use

Pass `wallets` to `ProvidersClientWrapper` to hide wallet families you do not
support. For example, this enables EVM only:

```tsx
<ProvidersClientWrapper
  assets={configuredAssets}
  wallets={{ evm: true, stellar: false, solana: false }}
>
  {children}
</ProvidersClientWrapper>
```

Set any family to `false` to disable it. Omitted families stay enabled, so
`wallets={{ solana: false }}` keeps EVM and Stellar on. All three are enabled
by default. Disabled families are hidden from the connect dialog, and Cordy's
balance, transfer, swap, and bridge methods reject attempts to use them. This
is a runtime switch; it does not remove integrations from the JavaScript
bundle. The same setting can go in `assets.json` as a top-level `wallets`
object, or in `config.json` when using split configuration files.

`postQuantum` is an optional boolean preference on `ProvidersClientWrapper`:

```tsx
<ProvidersClientWrapper assets={configuredAssets} postQuantum={true}>
  {children}
</ProvidersClientWrapper>
```

It defaults to `false`. Current wallet integrations do not expose a PQ signing
path that Cordy can verify, so setting it to `true` currently falls back to
classic signing. Successful `cordy.balance()` results include
`postQuantum: false` to report the effective mode. This preference does not
change transaction signing or network behavior.

```json
{
  "wallets": {
    "evm": true,
    "stellar": false,
    "solana": false
  }
}
```

You can also split the configuration across smaller JSON files:

```tsx
<ProvidersClientWrapper
  config={configJson}
  evm={evmJson}
  nonEvm={nonEvmJson}
  bridge={bridgeJson}
  wallets={{ evm: true, stellar: false, solana: false }}
>
  {children}
</ProvidersClientWrapper>
```

`walletTheme` selects the presentation: it defaults to `"theme-1"` (the current modal), while `"theme-2"` uses a centered dialog with an EVM/Stellar-Solana switch, searchable wallet rows, and Varial Mobile QR pairing in the Stellar/Solana view.

The authentication route defaults to `/services/cons`. If you mount it elsewhere, set `consPath` to the same base path. For example, `app/api/cons/[action]/route.ts` requires `<ProvidersClientWrapper assets={configuredAssets} consPath="/api/cons">`. See the [route setup example](./api.md#2-mount-one-dynamic-route).

## Render the wallet button

```tsx
"use client";

import { ConnectWalletBT } from "@cordystackx/cordy_minikit";

export function WalletAccess() {
  return <ConnectWalletBT />;
}
```

For applications that need session-aware navigation:

```tsx
<ConnectWalletBT cons_session={true} navigate="/dashboard" />
```

For Google sign-in, add the public OAuth web client ID to `config.googleClientId`, pass that same value to `createCordyServer({ googleClientId })`, and use `ConnectGoogleSign` with `cons_session={true}` and a safe internal `navigate` path. Google sign-in uses Cordy's own JWT cookie and does not require Supabase.

When `cons_session` is enabled, Cordy signs in through its server authentication handler before navigating. Follow [Server authentication](./api.md#server-authentication) to create `cordyServer` and mount the single dynamic route. Keep `SIGNING_SECRET` and `JWT_SECRET` in the server environment; they do not belong in this client provider.

## Active wallet rules

The active wallet is selected by the last successful connection:

- EVM: MetaMask, Coinbase Wallet, or WalletConnect-compatible EVM wallets.
- Stellar: Varial (using the compatible Freighter API).
- Solana: installed Wallet Standard wallets. The default cluster is `mainnet`; set `solanaNetwork.cluster` to `devnet` or `testnet` when needed.

Solana supports wallet connection, SIWS sign-in, native/SPL balance reads and transfers, swaps, and CCTP bridges to and from compatible EVM networks. Transfers use the connected Wallet Standard wallet; swaps use Jupiter on Mainnet and configured Orca pools on Devnet. Solana validator bridges are not supported.

Solana Wallet Standard support currently requires Node.js 22 or newer in the app build environment.

`cordy.balance()` and `cordy.transfer()` use the active wallet. Connect the intended wallet and network before calling them. The RPC URL cannot switch a user's wallet network.

## Transaction lifecycle and recovery

The provider and wallet modal do not run Cordy operations in the background.
Closing the page stops its JavaScript polling, but it does not cancel a
transaction already broadcast to a chain. Ordinary transfer and swap calls do
not have a Cordy recovery journal; use the transaction hash, wallet activity,
or explorer to check an uncertain result before retrying.

CCTP routes involving Stellar or Solana have a browser-local burn recovery
vault and can resume through `cordy.burn_recovery()`. Generic validator bridge
delivery is handled by the configured bridge service, not by the wallet modal.
See the [API recovery notes](./api.md#cordybridgeamount-from-to-options) for
what can be resumed and which wallet is required.

## Asset file example

```json
{
  "walletConnectProjectId": "your-evm-walletconnect-project-id",
  "stellarWalletConnectProjectId": "your-stellar-walletconnect-project-id",
  "networks": [
    {
      "chainId": 11155111,
      "name": "Ethereum Sepolia",
      "nativeCurrency": { "name": "Sepolia Ether", "symbol": "ETH", "decimals": 18 },
      "rpcUrl": "https://sepolia.example",
      "blockExplorerUrl": "https://sepolia-explorer.example",
      "swapRouterAddress": "0xRouterAddress",
      "wrappedNativeTokenAddress": "0xWrappedNativeAddress"
    }
  ],
  "stellarNetwork": {
    "horizonUrl": "https://horizon-testnet.stellar.org",
    "networkPassphrase": "Test SDF Network ; September 2015"
  },
  "solanaNetwork": {
    "cluster": "devnet",
    "rpcUrl": "https://api.devnet.solana.com",
    "orcaPools": [
      "3KBZiL2g8C7tiJ32hTv5v3KM7aK9htpqTw4cTXz1HvPt"
    ]
  },
  "evm": {
    "11155111": [
      {
        "symbol": "USDT",
        "contractAddress": "0xTokenContract",
        "decimals": 6,
        "rpcUrl": "https://rpc.example"
      }
    ]
  },
  "stellar": [
    { "symbol": "XLM", "type": "native" },
    {
      "symbol": "USDC",
      "type": "credit",
      "code": "USDC",
      "issuer": "G..."
    }
  ],
  "solana": [
    { "symbol": "SOL", "type": "native", "decimals": 9 },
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
      "symbol": "USDC",
      "type": "spl",
      "mint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      "decimals": 6,
      "cluster": "mainnet"
    }
  ]
}
```

Group EVM assets under their numeric chain ID. Add another chain as another key, such as `"11155111": [...]`. Use the exact contract address for the target chain. A wallet balance in another network or another token contract is not interchangeable.

Solana uses Jupiter routing on Mainnet. On Devnet, `solanaNetwork.orcaPools` lists Orca Whirlpool addresses only. Cordy reads each pool's mints and matches them against the mint addresses in the `solana[]` asset list, so the mint is configured once. The demo's Devnet example swaps SOL and `devUSDC` through the configured Orca pool. Its separate Circle Devnet `USDC` mint has no matching pool configured. To swap another pair, add its asset mints to `solana[]` and add the corresponding Orca Whirlpool address. Change `solanaNetwork.cluster` to `mainnet` and connect a Mainnet wallet to use Jupiter with Mainnet USDC. Solana Testnet does not have a configured swap route.

Use `walletConnectProjectId` for EVM and Stellar/Varial WalletConnect. Set
`stellarWalletConnectProjectId` only when you want Stellar to use a separate
WalletConnect project. The two wallet families keep separate client storage
and sessions either way.

Native EVM currencies are defined by `networks[].nativeCurrency`; do not
repeat BOT, ETH, or another native currency in `evm`. Keep only ERC-20
contracts in the chain-keyed registry.

## Bridge wallet modal

Mount the SDK modal once in a client component:

```tsx
"use client";

import { BridgeEvmWalletModal, cordy } from "@cordystackx/cordy_minikit";

export function BridgeAccess() {
  async function startBridge() {
    const result = await cordy.bridge(
      "10.5",
      "internal",
      "external",
      { routeId: "sepolia-bsc-testnet-usdt" },
    );
    console.log(result);
  }

  return (
    <>
      <button type="button" onClick={() => void startBridge()}>Bridge 10.5 USDT</button>
      <BridgeEvmWalletModal />
    </>
  );
}
```

When a bridge needs an EVM wallet and none is connected, `cordy.bridge()`
opens the modal, waits for connection, prepares the configured route network,
uses the connected destination wallet as recipient, and continues without a second click. The exported `useBridgeEvmWallet()`
hook remains available for applications requiring custom behavior.

The modal handles EVM connection and network preparation only; it is not a
transaction monitor or recovery service. A broadcast transaction can continue
after the modal or page closes, but the app must check its status after
reconnecting.

## Use the functions from your UI

Import `cordy` in a client component below `ProvidersClientWrapper`. Call a function in response to a user action, such as a button click or form submit, then show its success data or error. The [Use Cordy in your app guide](./recipes.md) provides complete examples for balance reads, transfers, swaps, bridges, session display, and logout.
