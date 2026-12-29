<div align="center">
  <img src="https://raw.githubusercontent.com/cordyStackX/cordy_minikit_official/21cb17b5569b79b29545da80da33d82625e26c7b/assets/cordy-logo.svg" alt="Cordy Minikit logo" width="160" />
  <h1>Cordy Minikit</h1>
  <p>Typed Web3 toolkit for EVM, Stellar, and Solana wallet access, server-verified sign-in, balances, transfers, swaps, and bridges. Solana supports wallet connection, SIWS sign-in, balances, native SOL and SPL token transfers, and swaps.</p>
  <p>
    <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js" /></a>
    <a href="https://stellar.org/"><img src="https://img.shields.io/badge/Stellar-7D00FF?style=for-the-badge&logo=stellar&logoColor=white" alt="Stellar" /></a>
    <a href="https://solana.com/"><img src="https://img.shields.io/badge/Solana-9945FF?style=for-the-badge&logo=solana&logoColor=white" alt="Solana" /></a>
    <a href="https://ethereum.org/en/developers/docs/evm/"><img src="https://img.shields.io/badge/EVM-3C3C3D?style=for-the-badge&logo=ethereum&logoColor=white" alt="EVM" /></a>
    <a href="https://github.com/cordyStackX"><img src="https://img.shields.io/badge/CordyStackX-20232A?style=for-the-badge" alt="CordyStackX" /></a>
  </p>
</div>

## Configuration highlights

EVM networks are declared once under `networks`. ERC-20 assets are grouped by
chain ID under `evm`; native currencies such as ETH and BOT come from
`networks[].nativeCurrency` and should not be repeated in `evm`.

```json
{
  "networks": [
    {
      "chainId": 11155111,
      "name": "Ethereum Sepolia",
      "nativeCurrency": { "name": "Sepolia Ether", "symbol": "ETH", "decimals": 18 },
      "rpcUrl": "https://rpc.example"
    }
  ],
  "evm": {
    "11155111": [
      { "symbol": "USDC", "contractAddress": "0xToken", "decimals": 6 }
    ]
  }
}
```

Wallets may connect on another EVM network, but Cordy rejects balance,
transfer, and swap operations until that chain is configured. Bridge wallet
connection can prepare the configured route network and request its token in
wallets that support `wallet_addEthereumChain` and `wallet_watchAsset`.

## Configuration map

The demo's [`assets.json`](./demo/src/config/assets.json) keeps wallet, network,
asset, Stellar, and bridge settings in one configuration:

```mermaid
flowchart LR
    config --> project["walletConnectProjectId"]
    config --> networks["networks[]<br/>EVM networks"]
    config --> evm["evm[chainId]<br/>EVM assets"]
    config --> stellarNetwork["stellarNetwork<br/>Stellar connection"]
    config --> stellar["stellar[]<br/>Stellar assets"]
    config --> routes["bridge.routes[]<br/>Bridge routes"]

```

Native EVM currencies belong to `networks[].nativeCurrency` and ERC-20 contracts
belong under `evm["<chainId>"]` (in `evm.json` or `assets.json`); Stellar
(`stellarNetwork`, `stellar[]`) and Solana (`solanaNetwork`, `solana[]`) belong
in `non_evm.json` (or `assets.json`); bridge directions and contract details
belong under `routes[]` in `bridge.json` (or `bridge.routes[]` in `assets.json`).

<p align="center">
  <!-- socket-badge:start -->
  <a href="https://badge.socket.dev/npm/package/@cordystackx/cordy_minikit/3.6.1">
    <img src="https://badge.socket.dev/npm/package/@cordystackx/cordy_minikit/3.6.1" alt="Socket Badge for Cordy Minikit 3.6.1" />
  </a>
  <!-- socket-badge:end -->
</p>

<div align="center">
  <img src="https://raw.githubusercontent.com/cordyStackX/cordy_minikit_official/refs/heads/main/assets/demo_1.png" alt="Cordy Minikit EVM wallet connection interface" width="31%" />
  <img src="https://raw.githubusercontent.com/cordyStackX/cordy_minikit_official/refs/heads/main/assets/demo_2.png" alt="Cordy Minikit Stellar and Solana wallet interface" width="31%" />
</div>

<p align="center">
  <a href="https://cordy-minikit.vercel.app/">Official website</a>
  ·
  <a href="https://www.npmjs.com/package/@cordystackx/cordy_minikit">NPM</a>
  ·
  <a href="https://github.com/cordyStackX/cordy_minikit_official">GitHub</a>
  ·
  <a href="https://github.com/cordyStackX/cordy_minikit_official/blob/main/docs/README.md">Documentation</a>
</p>

---
© 2025 Cordy StackX (@cordystackx) · Licensed under the MIT License.
---

## Install

```bash
npm install @cordystackx/cordy_minikit @tanstack/react-query
# or
pnpm add @cordystackx/cordy_minikit @tanstack/react-query
```

## Current documentation

Read the complete documentation in the [`docs/` folder](./docs/README.md):

- [Documentation index](https://github.com/cordyStackX/cordy_minikit_official/blob/main/docs/README.md)
- [Environment configuration](https://github.com/cordyStackX/cordy_minikit_official/blob/main/docs/environment.md)
- [API reference](https://github.com/cordyStackX/cordy_minikit_official/blob/main/docs/api.md)
- [3.0.0 migration guide](https://github.com/cordyStackX/cordy_minikit_official/blob/main/docs/migration-3.0.0.md)
- [Provider and wallet UI setup](https://github.com/cordyStackX/cordy_minikit_official/blob/main/docs/setup.md)
- [Use Cordy functions in your app](https://github.com/cordyStackX/cordy_minikit_official/blob/main/docs/recipes.md)

## Current API

```ts
import { cordy } from "@cordystackx/cordy_minikit";

const wallet = await cordy.cons_verify();
const balance = await cordy.balance();
const transfer = await cordy.transfer("1", recipient);
await cordy.cons_disconnect();
```

The current public API is:

- `cordy.configure({ assets })`
- `cordy.cons_verify()`
- `cordy.cons_disconnect()`
- `useConsSession()`
- `createCordyServer()` from `@cordystackx/cordy_minikit/server`
- `cordy.transfer()`
- `cordy.contracts()` — simulate and invoke a Soroban contract using the connected Stellar wallet.
- `cordy.balance()`
- `cordy.swap(amount, from, to, tolerancePercent?, options?)`
- `cordy.bridge(amount, from, to, options?)`
- `cordy.burn_recovery({ burnTransactionHash, routeId })`
- `cordy.fetch_bridge_vault()`
- `cordy.tx_history()`
- `cordy.tx_clearHistory()`

With `cons_session={true}`, `ConnectWalletBT` requests a wallet signature, verifies SIWE (EVM) or SEP-10 (Stellar) through your server, and navigates only after verification succeeds. Mount the SDK server handler and configure it with `createCordyServer()`; the SDK never reads environment variables. `cordy.cons_verify()` and `useConsSession()` read the resulting server session, while `cordy.cons_disconnect()` clears the session and disconnects wallets. See the [authentication guide](./docs/api.md#server-authentication). Keep signing keys in server-only environment variables and never pass them to client components.

## Bridge API

`cordy.bridge()` supports configured EVM validator and CCTP routes. Configure routes in `assets.bridge.routes`; pass `{ routeId }` when more than one route is configured. The recipient is resolved from the connected wallet on the destination network. The demo includes Ethereum Sepolia ↔ BNB Smart Chain Testnet, Stellar Testnet ↔ Sepolia CCTP, Solana Devnet ↔ Sepolia CCTP, and Solana Mainnet ↔ Ethereum Mainnet CCTP routes. EVM validator delivery is asynchronous. CCTP source burns are recoverable with `cordy.burn_recovery({ burnTransactionHash, routeId })`; destination steps depend on the route and may require a wallet signature. See the [bridge route configuration](./docs/environment.md#bridge-routes), [API reference](./docs/api.md#cordybridgeamount-from-to-options), and [Use Cordy functions in your app](./docs/recipes.md).

`cordy.swap(amount, from, to, tolerancePercent?, options?)` supports configured EVM and Stellar assets, plus Solana Mainnet and Devnet swaps. EVM networks can configure a V2 `swapRouterAddress`, V3 `swapV3` router and QuoterV2, or both. The default `auto` mode compares configured quotes; use `{ version: "v2" }` or `{ version: "v3" }` to choose explicitly. Pass `feeTiers: [500, 3000]` in the options to override the configured V3 tiers for one call; with `version: "auto"`, V2 is still compared against only those selected V3 tiers. The tiers `500`, `3000`, and `10000` correspond to pool fees of 0.05%, 0.30%, and 1.00%. Every network needs compatible deployments, fee tiers, token addresses, and available liquidity. Native EVM swaps also need `wrappedNativeTokenAddress`. Stellar swaps use Horizon strict-send path payments and require a live liquidity path. Solana uses Jupiter on Mainnet and the Orca pools configured in `solanaNetwork.orcaPools` on Devnet. The tolerance argument is a percentage: `1` means 1% tolerance, and omission defaults to 1%.

## Transaction interruptions and recovery

Wallet approval and transaction submission are not the same as Cordy recovery.
After a transaction is broadcast, the network may process it even if the app
loses internet access or closes; the SDK call may simply stop before it returns
the result. `cordy.transfer()`, `cordy.swap()`, and generic validator bridge
routes do not create a durable Cordy recovery job. Check wallet activity and
the relevant explorer or bridge status before retrying, to avoid sending or
swapping twice.

CCTP bridge burns involving Stellar or Solana are saved in the browser's
encrypted recovery vault and can be continued with
`cordy.burn_recovery({ burnTransactionHash, routeId })`. That vault is local
to the browser and is not synced across devices. If browser data is cleared,
use the burn hash and route to attempt recovery. See the
[transaction and CCTP recovery guidance](./docs/api.md#cordybridgeamount-from-to-options)
and [route configuration](./docs/environment.md#bridge-routes).

## Links

- [Official website](https://cordy-minikit.vercel.app/)
- [NPM package](https://www.npmjs.com/package/@cordystackx/cordy_minikit)
- [GitHub repository](https://github.com/cordyStackX/cordy_minikit_official)
- [Changelog](https://github.com/cordyStackX/cordy_minikit_official/blob/main/CHANGELOG.md)
- [Contributing guide](https://github.com/cordyStackX/cordy_minikit_official/blob/main/CONTRIBUTING.md)
- [Security policy](https://github.com/cordyStackX/cordy_minikit_official/blob/main/SECURITY.md)
