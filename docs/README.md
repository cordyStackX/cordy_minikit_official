# Cordy Minikit Documentation

Cordy Minikit provides EVM, Stellar, and Solana wallet access, server-verified sign-in, configured asset operations, EVM validator bridges, and CCTP routes between EVM and Stellar or Solana. Solana supports native SOL and configured SPL token transfers, Jupiter swaps on Mainnet, and configured Orca swaps on Devnet.

## Start here

1. Install the package and configure public assets in [Environment configuration](./environment.md).
2. Add `ProvidersClientWrapper` in your application's client providers.
3. Add the wallet button to a client component.
4. To enable sign-in, add a server-only auth handler and configure it with `createCordyServer()`.
5. Use the current `cordy.*` methods and `useConsSession()` from the [API reference](./api.md).
6. If upgrading an older integration, follow the [3.0.0 migration guide](./migration-3.0.0.md).

For copyable client examples showing how to call each function from your app UI, follow the [Use Cordy in your app guide](./recipes.md).

The package does not create wallet accounts or guarantee liquidity or bridge delivery. When configured, its server entry verifies wallet ownership and manages an HTTP-only session cookie. Your application remains responsible for protecting server routes and authorizing access to application data.

## Current public API

| API | Status | Purpose |
| --- | --- | --- |
| `cordy.configure()` | Current | Configure the application-owned asset registry. |
| `cordy.cons_verify()` | Current | Check the Cordy server session established by wallet signature. |
| `useConsSession()` | Current | Read session loading and authentication state in React components. |
| `createCordyServer()` | Current | Create server-only challenge, verify, session, and disconnect functions. |
| `cordy.cons_disconnect()` | Current | Clear the server session and disconnect connected wallets. |
| `cordy.transfer()` | Current | Transfer a configured EVM, Stellar, or Solana asset. |
| `cordy.contracts()` | Current | Simulate and invoke Stellar Soroban contracts, EVM contracts, and Solana programs through the connected wallet. |
| `cordy.balance()` | Current | Read the active wallet's native or configured asset balance. |
| `cordy.swap()` | Current | Swap configured EVM, Stellar, or Solana assets; Solana uses Jupiter on Mainnet and configured Orca pools on Devnet. |
| `cordy.bridge()` | Current | Choose a configured EVM validator or EVM↔Stellar/Solana CCTP route and direction. |

## Current API

- `cordy.swap()` — swaps configured EVM, Stellar, or Solana assets; EVM can use V2, V3, or automatic quote selection, while Solana uses Jupiter on Mainnet and configured Orca pools on Devnet.
- `cordy.bridge()` — choose a configured EVM validator or EVM↔Stellar/Solana CCTP route with `routeId`, then choose its direction. EVM validator delivery is asynchronous; CCTP destination delivery may require a later recovery call and wallet signature.
- `cordy.burn_recovery()` — resume a saved CCTP burn after attestation is available.
- `cordy.fetch_bridge_vault()` — list browser-local CCTP recovery records for the active connected wallet.
- `cordy.tx_history()` — read persisted EVM and Solana transaction history tracked by Pulsar.
- `cordy.tx_clearHistory()` — clear persisted Pulsar transaction history.

EVM assets are grouped by numeric chain ID under `assets.evm`. Native EVM
currencies are defined only by `assets.networks[].nativeCurrency`. The SDK
allows wallet connection on unsupported chains but rejects EVM asset operations
on chains that are absent from `assets.networks`.

## Transaction recovery

Closing the app stops its in-page waiting and UI updates, but does not cancel a
transaction already broadcast to a network. Cordy does not persist general
`transfer`, `swap`, or validator-bridge operations for automatic resumption.
Check the wallet's activity, chain explorer, and bridge status before retrying.
CCTP bridge burns involving Stellar or Solana have a browser-local recovery
vault and can be resumed with `cordy.burn_recovery()` when you have the burn
hash and route ID. The vault is not synced across browsers or devices. See the
[API recovery notes](./api.md#cordybridgeamount-from-to-options)
and [CCTP route guide](./environment.md#bridge-routes).

## Documentation

- [Environment configuration](./environment.md)
- [3.0.0 migration guide](./migration-3.0.0.md)
- [Client API reference](./api.md)
- [Provider and wallet UI setup](./setup.md)
- [Use Cordy in your app](./recipes.md)

For server authentication, follow [Server authentication](./api.md#server-authentication). Configure `SIGNING_SECRET` and `JWT_SECRET` in your app's server environment; the SDK accepts their values explicitly and never reads `process.env`.

## Compatibility

`jwt_confirm()` was removed in 3.0.2; use `cordy.cons_verify()`. `CordyStackTrans()`, `CordyStackTransStellar()`, and `getTokenBalance()` remain deprecated compatibility helpers. Use `cordy.transfer()` and `cordy.balance()` in new code.
