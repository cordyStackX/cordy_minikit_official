# Client API reference

Import the client API:

```ts
import { cordy } from "@cordystackx/cordy_minikit";
```

All methods return promises. Check `success` before using `balance`, `asset`, or `transactionHash`.

For step-by-step client examples that show how to call each method from UI actions, start with [Use Cordy in your app](./recipes.md). This page documents the method options and results.

## `cordy.configure({ assets })`

Configure the caller-owned EVM, bridge, Stellar, and Solana network settings before calling balance, transfer, swap, or bridge methods. Most apps should pass the registry to `ProvidersClientWrapper`, which configures Cordy for the app:

```tsx
<ProvidersClientWrapper assets={assets}>
  {children}
</ProvidersClientWrapper>
```

You can also configure it directly with `cordy.configure({ assets })`. The `assets` value follows the [`CordyAssetsConfig`](./environment.md#asset-registry) shape.

## `cordy.cons_verify(chainId?)`

Checks the Cordy server session established by a successful wallet signature or Google sign-in. Wallet sessions return `address` and `chain`; Google sessions return `provider: "google"`, `subject`, the selected `network` preference (when supplied), and available profile fields:

```ts
const result = await cordy.cons_verify();
if (result.authenticated) console.log(result.provider, result.chain, result.chainId, result.network, result.email);
```

For Google sessions, `chainId` and `chain` come from the saved network preference. EVM chain IDs are numbers; Stellar returns `"testnet"` or `"public"`, and Solana returns its cluster name. Pass an EVM chain ID or a namespaced Stellar/Solana network to switch the local preference without signing out or changing the server session:

```ts
await cordy.cons_verify(84532); // EVM Base Sepolia
await cordy.cons_verify("stellar:testnet");
await cordy.cons_verify("solana:devnet");
```

The selection is stored in browser `localStorage` under `cordy_minikit_google_network`; it is device/browser-local and is not written to a database.

This requires the server handler described below. For authorization, check the session on the server with `cordyServer.session(request)`; client state alone is not an authorization boundary.

You can call `cordy.cons_verify()` without importing `useConsSession()`. The hook is an optional React convenience for components that should load and reactively display session state. Neither method creates a session: the user must first complete sign-in through `ConnectWalletBT` or `ConnectGoogleSign` and the server handler.

## `cordy.cons_disconnect()`

Posts to the configured Cordy session endpoint to clear the HTTP-only session cookie, then disconnects active EVM and Solana wallets and clears the Minikit Stellar wallet selection.

```ts
const result = await cordy.cons_disconnect();
```

The result has `success`, `walletDisconnected`, and an optional `error`. A server endpoint must be mounted for this operation.

## Server authentication

Set `cons_session={true}` on `ConnectWalletBT` to require wallet sign-in before navigation. `ConnectGoogleSign` opens Cordy's configured network gallery, then shows Google's Identity Services button after a network is selected. Its short-lived Cordy challenge binds the selected network; Cordy's server validates the Google ID token, including its audience and challenge nonce, then issues the same 24-hour HTTP-only Cordy session cookie. Passing `network` directly skips the gallery and signs in with that preference. Google sign-in does not connect a blockchain wallet or switch a wallet network. No Supabase service is required. Put the public `googleClientId` in the Cordy wallet config and pass the same value to `createCordyServer({ googleClientId })`. Add localhost and production origins to the OAuth client's authorized JavaScript origins in Google Cloud Console. Do not put an OAuth client secret in browser config.

```tsx
import { ConnectGoogleSign } from "@cordystackx/cordy_minikit";

<ConnectGoogleSign className="preview-connect-button" cons_session={true} navigate="/dashboard" />
```

For wallet sign-in, EVM wallets sign SIWE (EIP-4361); Stellar wallets sign a SEP-10 challenge transaction; Solana wallets use Sign In With Solana (SIWS), falling back to the plain `signMessage` feature when the wallet has no `solana:signIn` support. Rejected or invalid signatures do not navigate.

Solana wallet discovery uses Wallet Standard. Choose the Solana cluster in `assets.solanaNetwork.cluster` (`mainnet`, `devnet`, or `testnet`); it defaults to `mainnet`. `cordy.transfer(amount, recipient, { asset })` transfers native SOL or a configured SPL token on the selected cluster. For Token-2022 assets, set the asset's `programId`; transfer-fee or transfer-hook extensions may require wallet/program-specific support beyond a standard checked transfer. `cordy.swap(amount, from, to, tolerancePercent)` uses Jupiter on Mainnet and configured Orca Whirlpool pools on Devnet. The same `tolerancePercent` controls slippage on both paths. Configure Devnet `orcaPools` as a list of Whirlpool addresses. Cordy reads each pool's mints and matches them against the `solana[]` asset config, where each token mint is defined once. Add a pool address for each available pair you want to route. Solana bridges are supported on configured CCTP routes to and from compatible EVM networks; generic Solana validator routes are not supported.

### 1. Create the server instance

Pass secrets from your app's server environment. The SDK itself does not read environment variables. Keep this module server-only and never import it into a client component.

```ts
// src/lib/cordy-server.ts
import "server-only";
import { createCordyServer } from "@cordystackx/cordy_minikit/server";

export const cordyServer = createCordyServer({
  signingSecret: process.env.SIGNING_SECRET,
  jwtKey: process.env.JWT_SECRET,
  googleClientId: process.env.GOOGLE_CLIENT_ID,
  allowedDomains: ["app.example.com"],
  // Optional RPCs enable SIWE verification for EIP-1271 contract wallets.
  evmRpcUrls: { 84532: process.env.BASE_SEPOLIA_RPC_URL! },
  // Enable only if your trusted ingress overwrites these headers.
  trustedProxyHeaders: true,
  // Add an atomic shared store for serverless/multi-instance deployments:
  // challengeNonceStore: yourAtomicNonceStore,
});
```

`SIGNING_SECRET` is the Stellar server signing key used to build SEP-10 challenges. It is not required for EVM-only or Solana-only sign-in. `JWT_SECRET` is a random secret of at least 32 bytes used to sign short-lived challenge tokens and session cookies. Both are server-only; do not use `NEXT_PUBLIC_` names or pass them to `ProvidersClientWrapper`.

For EVM contract wallets such as Coinbase Smart Wallet, set `evmRpcUrls` to server-side RPC endpoints keyed by chain ID. Cordy passes the matching provider to SIWE's EIP-1271 verifier. EOA wallets continue to verify without this option. Keep these RPC URLs in server configuration; they are not needed in client assets.

Challenges are verified before their nonce is consumed, and each accepted challenge can be used once. The default nonce store is process-local; provide an implementation of the exported `CordyChallengeNonceStore` interface backed by an atomic shared store when deploying multiple instances or serverless functions. Its `consume(challengeId, expiresAt)` operation must insert the ID only if it does not already exist and retain it until expiry. The auth handler also caps JSON request bodies at 64 KiB. Configure rate limits at your hosting platform or route middleware for the public challenge and verify endpoints.

By default the SDK reads the request `Host` and URL scheme and ignores forwarded host/protocol headers. Set `trustedProxyHeaders: true` only behind an ingress that strips client-supplied `x-forwarded-host` and `x-forwarded-proto` and writes trusted values itself. Set `allowedDomains` to the exact production hostnames.

### 2. Mount one dynamic route

For Next.js App Router, create a single route file:

```ts
// app/services/cons/[action]/route.ts
import { cordyServer } from "@/lib/cordy-server";

export const { GET, POST, DELETE } = cordyServer.handler();
```

The folder path before `[action]` sets the URL prefix. This example serves `POST /services/cons/challenge`, `POST /services/cons/verify`, `POST /services/cons/disconnect`, `GET /services/cons/session`, and optional server bridge vault endpoints when configured. Those endpoints are for host apps that want a server-managed copy; Cordy's built-in temporary recovery uses browser storage. Unknown actions return 404; unsupported methods return 405.

The SDK uses `/services/cons` by default, so you do not need an extra prop when you keep the example path. If you move the route to `app/api/cons/[action]/route.ts`, its URL prefix becomes `/api/cons`; set the same value on the provider:

```tsx
<ProvidersClientWrapper assets={assets} consPath="/api/cons">
  {children}
</ProvidersClientWrapper>
```

The route location and `consPath` must match. The SDK will then call `/api/cons/challenge`, `/api/cons/verify`, `/api/cons/disconnect`, and `/api/cons/session`.

| Route file | URL prefix | Provider setting |
| --- | --- | --- |
| `app/services/cons/[action]/route.ts` | `/services/cons` | Default; no `consPath` needed. |
| `app/api/cons/[action]/route.ts` | `/api/cons` | `consPath="/api/cons"`. |

The handler file contents are identical in both locations:

```ts
import { cordyServer } from "@/lib/cordy-server";

export const { GET, POST, DELETE } = cordyServer.handler();
```

### 3. Enable sign-in and read the session

The provider remains client-safe and only needs the public asset configuration:

```tsx
<ProvidersClientWrapper assets={assets}>
  {children}
</ProvidersClientWrapper>
```

```tsx
<ConnectWalletBT cons_session={true} navigate="/dashboard" />
```

Use `useConsSession()` for client UI and `cordyServer.session(request)` in protected server routes:

```tsx
const { loading, authenticated, address, chain } = useConsSession();
```

The hook is for displaying session state. Always check `cordyServer.session(request)` on the server before returning protected data. `cordyServer` also exposes `challenge(request)`, `verify(request)`, and `disconnect(request)` for custom routing; each returns a `{ success, ... }` result without throwing raw errors.

## `cordy.balance(options?)`

Reads the active wallet's full-precision balance:

```ts
const result = await cordy.balance();
const usdt = await cordy.balance({ asset: "USDT" });
```

The result is `{ success, network?, balance?, asset?, trustline?, postQuantum?, error? }`. For Stellar, `trustline` is `true` when the selected credit asset trustline exists and `false` when it does not; it is `true` for native XLM. `postQuantum` reports whether the active balance wallet has a supported PQ signing path. It is currently `false` for Cordy's supported wallet integrations, even when the provider's `postQuantum` preference is enabled; unsupported wallets use classic signing. EVM native assets use `provider.getBalance`; ERC-20 assets use `balanceOf`; Stellar assets use Horizon and the configured network.

Examples:

```ts
const result = await cordy.balance({ asset: "BOT" });

if (!result.success) {
  console.error(result.error);
} else {
  console.log(`${result.balance} ${result.asset} on ${result.network}`);
}
```

The returned balance is a full-precision decimal string. Format it for display; do not convert large token balances through JavaScript `Number` when precision matters.

Native EVM symbols come from `networks[].nativeCurrency`. ERC-20 symbols must
be present under the connected chain's `evm["<chainId>"]` entry. If the
connected wallet is on a chain absent from `networks`, the operation returns
an explicit unsupported-network error.

## `cordy.transfer(amount, recipient, options?)`

Transfers a configured native EVM currency, ERC-20 token, Stellar asset, native SOL, or SPL token through the active wallet:

```ts
const result = await cordy.transfer("25", "0xRecipient", { asset: "USDT" });
```

For Stellar, use a `G...` recipient and an optional memo:

```ts
const result = await cordy.transfer("3.5", "GRecipient", {
  asset: "XLM",
  memo: "payment",
});
```

Transfers return `{ success, asset?, network?, transactionHash?, error? }` and require wallet approval. For a Stellar credit asset, Cordy checks the connected sender's trustline and asks the wallet to approve creating it if missing before continuing. The destination account must already have its own trustline; the sender cannot create that on the recipient's behalf. Native EVM assets such as ETH and BOT are selected by passing their symbol in `{ asset }`; their decimals come from `networks[].nativeCurrency`.

For EVM, optionally pass a configured chain ID or full network name as the third argument. Cordy requests the connected wallet to switch to that network before sending; the wallet still requires user approval. The existing options-object form remains supported and uses the currently selected network:

```ts
const network = 84532; // Base Sepolia
const result = await cordy.transfer("25", recipient, network, { asset: "USDC" });
```

The recipient must match the active or explicitly selected network:

- EVM: a valid `0x...` address.
- Stellar: a valid `G...` public address.

Amounts must be positive decimal values. Configured ERC-20 or native currency decimals determine EVM precision. Stellar amounts support up to seven decimal places, and Stellar text memos are limited to 28 UTF-8 bytes.

## `cordy.contracts(options)`

Simulates and invokes a Stellar Soroban contract, an EVM contract, or a Solana program with the selected wallet. Calls without `network` keep the existing Stellar Soroban behavior. Cordy does not deploy contracts or hold signing keys.

### Stellar Soroban

Configure `stellarNetwork.sorobanRpcUrl` and `stellarNetwork.networkPassphrase`. Set `stellarNetwork.contractId` as a default, or pass `contractId` per call. The wallet signs prepared write transactions.

Pass method arguments as typed values. Cordy encodes them internally, so the app does not need to import the Stellar SDK for ordinary calls:

```ts
import { cordy } from "@cordystackx/cordy_minikit";

const result = await cordy.contracts({
  // Optional when stellarNetwork.contractId is configured.
  contractId: "C...",
  method: "create_escrow",
  args: [
    { type: "address", role: "owner", value: "G..." },
    { type: "i128", role: "amount", value: "25000000" },
  ],
});

const escrow = await cordy.contracts({ method: "get_escrow", args: [], readOnly: true });

if (result.success) {
  console.log(result.status, result.transactionHash, result.returnValue);
}
```

Cordy's typed argument helper supports `address`, `bool`, `i128`, `string`, `u32`, and `u64`. Each typed argument may include an optional `role` string to label its purpose for humans; Cordy ignores it when encoding the value. Advanced Soroban values can still be passed as `xdr.ScVal` objects if the app already uses the Stellar SDK. Cordy simulates before asking the wallet to sign, submits the signed transaction, and waits up to 60 seconds for confirmation. Set `readOnly: true` to return the simulated value without requesting a signature or submitting a transaction.

### EVM

Pass `network: "evm"`, the contract address, ABI, method, and ordinary ABI arguments. `chainId` can select a configured chain by chain ID or name. Read-only calls use the configured RPC and do not prompt the wallet. Writes request wallet approval and appear in `cordy.tx_history()`.

```ts
const result = await cordy.contracts({
  network: "evm",
  chainId: 11155111, // configured Sepolia chain
  contractAddress: "0x...",
  abi: ["function balanceOf(address owner) view returns (uint256)"],
  method: "balanceOf",
  args: ["0x..."],
  readOnly: true,
});
```

For a write, set `readOnly: false` or omit it. Payable calls can set `value` to a decimal wei string or bigint.

### Solana

Pass `network: "solana"`, a program ID, instruction data as `0x`-prefixed hex, and the ordered account metas expected by the instruction. Cordy can send or simulate the instruction, but it cannot infer a program's instruction layout or encode method arguments without that program's IDL. Encode the instruction data with the program's documented ABI/IDL in your app, then pass the resulting bytes to Cordy. The wallet signs writes; simulations return logs and any program return data.

```ts
const result = await cordy.contracts({
  network: "solana",
  programId: "...",
  method: "initialize", // display/history label
  instructionData: "0x...", // instruction discriminator and encoded arguments
  accounts: [
    { address: "...", isSigner: true, isWritable: true },
    { address: "...", isWritable: true },
  ],
  readOnly: true,
});
```

The common result shape is `{ success, network?, contractId?, contractAddress?, programId?, method?, transactionHash?, status?, returnValue?, warning?, error? }`. EVM bigint return values are converted to decimal strings. `status` is `simulated` for read-only calls and `confirmed` or `submitted` for writes. Submitted contract writes appear in `cordy.tx_history()`.

## `cordy.swap(amount, from, to, tolerancePercent?, options?)`

Swaps two assets from the configured registry using the connected wallet:

```ts
const result = await cordy.swap("10", "USDT", "BOT"); // EVM example
const saferResult = await cordy.swap("10", "USDT", "BOT", 1); // 1% tolerance
const selectedPools = await cordy.swap("10", "USDT", "BOT", 0.5, {
  version: "v3",
  feeTiers: [500, 3000],
}); // 0.5% slippage; quote only V3 pools with 0.05% or 0.30% fees
const stellarResult = await cordy.swap("10", "USDC", "XLM"); // Stellar example
const solanaResult = await cordy.swap("0.05", "SOL", "devUSDC", 0.5); // Devnet Orca example
```

In the current-network signature, the optional fourth argument is the slippage tolerance percentage. `1` means **1% tolerance**, so the minimum output is 99% of the current quote. If omitted, the default is 1%. Values must be from 0% up to, but not including, 100%.

Both assets must exist in the configured list for the network selected by the call or the wallet's current network. For EVM, pass a configured chain ID or full network name after the amount to select a different network; Cordy asks the connected wallet to switch before quoting or submitting. Use a chain ID or full name when configured networks have overlapping names such as Sepolia. The previous signature remains available for operations on the current network:

```ts
const network = 84532; // Base Sepolia
const result = await cordy.swap("300", network, "USDC", "ETH", 0.5, {
  version: "auto",
  feeTiers: [100, 500, 3000, 10000],
});
```

A missing asset returns `{ success: false, error }`. The result includes the input, estimated output, network, and transaction hash.

For EVM, configure a V2-compatible `swapRouterAddress`, a V3-compatible `swapV3` router and QuoterV2, or both. With both configured, the default `auto` mode compares available quotes and uses the best output. To select a version explicitly, pass an options object after the tolerance: fifth argument for the current-network signature, sixth for the network-selected signature. For example, `cordy.swap("10", "USDT", "BOT", 1, { version: "v3" })`. To limit V3 quote search for one call, pass `feeTiers`, such as `{ version: "v3", feeTiers: [500, 3000] }`. Per-call tiers override the network's configured `swapV3.feeTiers`; omit them to use the configured tiers (or defaults `[500, 3000, 10000]`). With `version: "auto"`, V2 is still compared against the selected V3 tiers. These values select which pools to quote; they do not set slippage or create pools. Common values are `500` = 0.05%, `3000` = 0.30%, and `10000` = 1.00% pool fee. A tier must be enabled and have a pool for the token pair on that DEX. The tolerance argument remains the slippage percentage. Add compatible router and quote contracts for each chain; support is configuration-driven and does not discover routers or guarantee liquidity on every network. If either asset is the chain's native currency, configure `wrappedNativeTokenAddress`. Stellar swaps use Horizon strict-send paths and set a 1% minimum-output tolerance. Cordy checks both selected assets' trustlines on the connected account and asks the wallet to create missing ones before continuing. Stellar asset swaps need a valid available order-book path; the example uses `XLM`, not `XML`.

For Solana, the `solanaNetwork.cluster` selects the route: Jupiter on `mainnet` or Orca on `devnet`. `orcaPools` contains Whirlpool addresses; Cordy reads each pool's token mints and matches the selected assets using their `solana[]` configuration. The fourth argument controls slippage for either route. The demo's Devnet pool uses `SOL` and `devUSDC`; its Circle Devnet `USDC` mint is a separate asset without a configured Orca pool. To use another pair, configure both assets and add the corresponding pool address. Solana `options.version` and `options.feeTiers` are EVM-only and ignored by the Solana route. Solana Testnet swaps are not configured.

### If a transfer or swap is interrupted

Pulsar tracks submitted EVM and Solana transactions and persists their status
in local transaction history. EVM transfers, swaps, and non-CCTP bridge
deposits continue waiting beyond Pulsar's default receipt window, so a slow
transaction is not reported as failed while it may still be mined. If the page
closes, Cordy does not replay or resume the original SDK operation; after
reconnecting the same wallet, pending transaction history can continue to be
tracked. Check `cordy.tx_history()` and the network explorer before retrying.
An EVM swap may also submit a separate token-approval transaction, so an
approval can confirm even if the swap itself was never submitted. For the
landing page's clearer walkthrough of Pulsar transaction history, see the
[transaction history guide](https://cordy-minikit.vercel.app/docs#tx-history).

## `cordy.bridge(amount, from, to, options?)`

Bridges assets using one route from `assets.bridge.routes`. `from` and `to`
select the route's `"internal"` and `"external"` sides. The side's
`networkType` chooses EVM, Stellar, or a configured CCTP path. Pass
`{ routeId }` when more than one route is configured.

```ts
const result = await cordy.bridge(
  "10.5",
  "internal",
  "external",
  { routeId: "my-evm-route" },
);

if (!result.success) console.error(result.error);
else console.log(result.status, result.transactionHash);
```

Cordy resolves the recipient from the wallet connected for the destination
network. For EVM-to-EVM routes, the connected source EVM account is also the
destination recipient. Cross-family routes require a connected wallet for the
destination family. The older `(amount, from, to, recipient, options?)` call
shape remains supported, but a supplied recipient must match that connected
destination wallet. Configure both sides and the relevant networks/assets under the same `assets.json` passed to
`ProvidersClientWrapper`; see [Bridge route setup](./environment.md#bridge-routes)
for EVM validator and Stellar/Solana CCTP configuration details.

Mount `<BridgeEvmWalletModal />` when a bridge flow may need Cordy to connect an
EVM wallet or prepare its configured network. For Stellar/Solana → EVM CCTP,
`cordy.bridge()` submits and confirms the source burn, then returns
`{ success: true, status: "pending", burnTransactionHash }`. It does not open
the destination EVM wallet modal or wait for Circle attestation; use
`cordy.burn_recovery()` for destination delivery.

For CCTP routes, `cordy.bridge()` saves source-burn recovery metadata in this browser's `localStorage`,
partitioned by the main connected Cordy wallet and encrypted with AES-GCM.
Cordy generates a random, non-exportable encryption key and stores it in this
origin's IndexedDB, scoped to that wallet address. New bridge, recovery, and
`fetch_bridge_vault` calls do not request a separate wallet message signature,
including after a page reload. Call `await cordy.fetch_bridge_vault()` to list
the active connected wallet's records as a JSON array; the SDK determines the
address from its connected-wallet state. Older version-1 records may
request one signature if their prior key was not persisted; newly written
records use the prompt-free format. The SDK removes a record after delivery
succeeds. No
server vault or database setup is required. If the user clears this site's
browser/app data, changes browser or device, or removes the record or its
IndexedDB key, the kit's
recovery entry is lost. The on-chain burn is not undone or erased, and its
transaction hash remains valid; recovery can still be attempted from the hash
and chain/Circle data, though automatic kit recovery may need route details
that were in the deleted record.

### List the local recovery vault

`CordyBridgeVaultRecord` is an exported TypeScript type for one saved recovery
entry; it is not a function. `cordy.fetch_bridge_vault()` returns an array of
these records for the active connected wallet, which the SDK resolves
internally. Records contain public recovery metadata such as the burn hash,
route and direction, amount, recipient, asset, source/destination networks,
and a `pending` or `ready_to_mint` status. The encrypted local copy is scoped
by wallet address; the address itself is not an authorization boundary.

When a wallet and CCTP routes are available, the provider runs an internal
attestation monitor while the app is open. It checks Circle about every 15
seconds and persists `ready_to_mint` when an attestation is complete. The
monitor dispatches `cordy:bridge-vault-updated` so the UI can refresh without
a page reload. `cordy.fetch_bridge_vault()` remains a read-only lookup and
does not submit a mint; call `cordy.burn_recovery()` explicitly to continue.

This encryption protects recovery data at rest from casual inspection of
`localStorage`; it does not protect against same-origin JavaScript, XSS, browser
extensions with site access, or compromise of the browser profile. The v2 key
is generated randomly and persisted as a non-exportable `CryptoKey` in
IndexedDB; it is not derived from a wallet signature and cannot be restored if
the IndexedDB key is deleted. Legacy v1 records use wallet-signature-derived
key material. Do not treat the local vault as a backup or as an XSS security
boundary; keep the burn transaction hash and route details somewhere safe if
recovery must survive browser data loss.

For EVM-to-EVM CCTP, `cordy.burn_recovery()` submits the destination
`receiveMessage` transaction after Circle attestation is ready. It opens the
EVM wallet modal if needed, switches a connected wallet to the destination
network, and removes the vault record after a successful mint.

The local vault lets CCTP recovery continue after a page reload or browser
restart when its storage is still available; it is not a background worker and
does not sync across devices. If the app closes between wallet broadcast and
Cordy's saving the burn hash, find the transaction in wallet activity or the
source-chain explorer, then provide that hash and route to
`cordy.burn_recovery()`. A transaction submitted by a wallet may still confirm
while the app is closed.

Encryption protects a copied localStorage file by itself. It does not protect
against malicious same-origin JavaScript, browser extensions, or a compromised
page that can access the origin's IndexedDB key. The wallet address partitions
records for convenience; it is not an authorization boundary. Do not treat it as a
server-side vault or a replacement for wallet authorization. Old unencrypted
recovery entries created by earlier SDK versions are not read or migrated by
the encrypted vault, and remain under their old localStorage keys until the
site's browser data is cleared. Use `cordy.burn_recovery()` to restore a record
from the burn hash into the encrypted vault.

The localStorage key uses the form
`cordy_minikit_bridge_recovery_<wallet address>_<burn hash>`. The address is
the main connected wallet used to partition the record; it does not unlock or
authorize access to it. For Stellar/Solana → EVM, a different EVM wallet may
pay gas and sign the destination step; EVM → Solana/Stellar recovery requires
the recipient wallet to connect for destination verification. Records created
by older SDK versions without a saved source address are not included in an
account-specific list; use
`cordy.burn_recovery()` to verify and restore those records.

If the local record was cleared, `cordy.burn_recovery()` takes the burn hash
and configured route ID. For EVM → Solana or EVM → Stellar, connect the
destination wallet so Cordy can verify its address against Circle's CCTP
message (including the derived Solana USDC token account or Stellar forwarder
hook, where applicable). For Stellar/Solana → EVM, Cordy derives the EVM
recipient from the CCTP message, so an EVM wallet is not needed just to verify
the burn and restore its record. It then continues delivery for supported
routes. For EVM → Solana, the SDK submits the Solana claim step; Phantom asks
you to sign `receiveMessage` and pays the Solana network fee. If Circle has not
indexed the burn or is waiting for source-chain confirmations, recovery returns
`status: "pending"` with a retryable message instead of reporting a failed burn.
Confirm the source transaction succeeded and that you used its Deposit For
Burn hash, not the approval hash. If the burn is indexed but attestation is not
ready, the result is also `status: "pending"`.
If the page closes while the Solana destination claim is being submitted or
confirmed, check wallet activity or the Solana explorer before retrying; the
browser closing does not establish whether the claim landed.
For EVM → Stellar, keep the destination Stellar wallet connected. Once Circle
attestation is ready, Freighter or Varial signs the CCTP Forwarder's
`mint_and_forward(message, attestation)` transaction and pays the XLM fee.
Cordy checks the CCTP nonce and preserves an unconfirmed destination
transaction hash, so retrying the same recovery checks its status instead of
submitting a duplicate claim.
For non-EVM → EVM, `cordy.burn_recovery()` checks attestation before requesting
the destination EVM wallet. If attestation is pending, it returns without
opening the modal; retry with the same hash and route later. Once attestation
is ready, a mounted `<BridgeEvmWalletModal />` opens if the destination EVM
wallet is not connected. Connecting resumes the same recovery call and lets
the wallet approve the mint. If it is already connected, no modal is needed.
A route without a supported claim/resume path returns the restored pending
record.

For generic EVM validator or custom Stellar routes, Cordy does not keep a
resumable delivery job. A successful result confirms the source deposit or
payment only; destination delivery belongs to the configured validator or
service. If the call was interrupted, look up the source transaction and
check that service's bridge status before submitting another deposit.

Mount `<BridgeEvmWalletModal />` once to let Cordy manage EVM wallet prompts
for bridge and recovery. No `open`, `onClose`, or `onConnected` props or modal
state are needed for the standard flow. The SDK opens it only when an EVM
connection is required; if Circle attestation is pending, recovery returns
pending without opening the modal.

```tsx
"use client";

import { BridgeEvmWalletModal, cordy } from "@cordystackx/cordy_minikit";

export function RecoverStellarToEvmBurn({ burnTransactionHash }: {
  burnTransactionHash: string;
}) {
  async function recover() {
    const result = await cordy.burn_recovery({
      burnTransactionHash,
      routeId: "stellar-testnet-sepolia-usdc",
    });
    if (!result.success) console.error(result.error);
    else if (result.status === "pending") console.log("Still pending:", result.burnTransactionHash, result.transactionHash);
    else console.log("Destination transaction:", result.transactionHash);
  }

  return (
    <>
      <button type="button" onClick={() => void recover()}>Recover and claim</button>
      <BridgeEvmWalletModal />
    </>
  );
}
```

The saved record can be listed for a wallet address without reconnecting that
source wallet. A
destination wallet is still needed when the destination step requires a wallet
signature, such as claiming an EVM-to-Solana CCTP transfer.

### EVM validator routes

For EVM → EVM routes (`protocol: "custom"` or omitted), each side needs
`networkType: "evm"`, `chainId`, `networkName`, `bridgeAddress`,
`tokenAddress`, and matching `assetSymbol`. The route needs a 32-byte
validator-registered `resourceId`; each chain must also be configured under
`networks`. The wallet must be on the source chain and have the configured
asset and gas. Cordy approves the token if needed and submits the source
contract deposit. The bridge's validators/relayer handle destination delivery
asynchronously.

### Stellar validator routes

A custom Stellar → Stellar route pays the source asset to the configured
`bridgeAddress`. Set `networkType: "stellar"` on both sides, use a
validator-registered `resourceId`, and configure the source Stellar network,
asset, and trustline. Destination delivery is handled by the external service
that watches the source payment; Cordy does not relay or confirm it. An
optional `stellarMemo` is attached to the source payment for route
identification.

### EVM, Stellar, and Solana through CCTP

For Circle CCTP routes between Stellar or Solana and a compatible EVM network, set
`protocol: "cctp"` and configure Circle domain IDs and the deployed token,
TokenMessenger/TokenMessengerMinter, MessageTransmitter, and Stellar
CctpForwarder addresses. Stellar CCTP needs `stellarNetwork.sorobanRpcUrl` in
addition to Horizon and the matching network passphrase; configure the USDC
credit asset and issuer in `stellar`. Add the EVM chain/token to `networks`
and `evm` too. For Solana, configure the route side with the Circle domain,
USDC mint, TokenMessengerMinter and MessageTransmitter program IDs, and
`cluster`; set `solanaNetwork.cluster` and an RPC URL for that network. See the
setup guide for the full Stellar route example and field-by-field notes, and
[`demo/src/config/bridge.json`](../demo/src/config/bridge.json) for the current
demo CCTP routes.

Direction changes which wallets and completion steps are needed:

- **EVM → EVM:** Cordy saves the burn before waiting for source-chain
  confirmation and returns with `status: "pending"`. Call
  `cordy.burn_recovery({ burnTransactionHash, routeId })` after Circle
  attestation is ready. Cordy opens the mounted EVM wallet modal if no EVM
  wallet is connected, switches the connected wallet to the destination
  network, and submits `receiveMessage`; approve the transaction and its gas.
  The transmitter nonce is checked before submission, and the local recovery
  record is removed after a successful mint.

For EVM-to-Solana records, connect the original destination Solana wallet and
call `cordy.burn_recovery()` with the burn hash and route ID. It verifies
Circle's CCTP message,
restores the encrypted record, and handles the claim step internally. If
attestation is pending, it returns `status: "pending"`; call
`cordy.burn_recovery()` again with the same hash, route, and connected wallet
after Circle completes it.
Phantom then asks the connected Solana wallet to sign `receiveMessage` and pay
SOL. USDC is minted to the recipient encoded in the confirmed burn. The initial
`cordy.bridge(...)` call returns after the EVM burn confirms and does not open
Phantom to claim automatically.

- **Stellar → EVM:** Cordy requires a connected Stellar wallet with the USDC
  trustline, requesting wallet approval to create it first if missing. It signs the Stellar approval and burn, stores the burn hash in
  the local recovery vault as soon as submitted, and returns
  `{ success: true, status: "pending", burnTransactionHash }` after the burn
  confirms. It does not wait for Circle attestation or the EVM mint in this
  call. Once attestation is ready, `cordy.burn_recovery({ burnTransactionHash,
  routeId })` resumes delivery without burning again. The destination EVM
  wallet stays connected after the source burn when possible; if it was
  disconnected, recovery reconnects it before submitting the mint. If the burn confirmation itself is still unknown, Cordy
  returns `status: "pending"` with the hash so it can be checked later.
  Recovery decodes the amount from Circle's CCTP message using USDC's
  six-decimal denomination; the Stellar Soroban burn uses seven-decimal units.
  `cordy.fetch_bridge_vault()` lists saved records for the active connected
  wallet after reload.
  The former `cordy.resumeBridge()` API has been removed. Recovery is explicit:
  pass the selected record's burn hash and route ID to
  `cordy.burn_recovery({ burnTransactionHash, routeId })`. Mounting
  `<BridgeEvmWalletModal />` does not choose or resume a saved burn. This keeps
  an older or still-pending record from blocking recovery of a different
  transfer. The burn submission is announced by
  `cordy:stellar-cctp-burn-submitted` with its transaction hash. Recovery
  guards an in-flight destination mint per burn and checks the transmitter
  nonce before retrying, so reloading does not submit the same mint twice.
  Recovery records are keyed by burn hash. Starting a new bridge call submits
  a new burn; it does not silently resume an older one. A Stellar or Solana
  burn that reaches a confirmed failed state is removed from recovery; a burn
  with an unknown or pending confirmation stays saved.
  When recovering a saved Stellar/Solana burn, Cordy checks its source-chain
  status first and removes a legacy record if that transaction is confirmed
  failed. CCTP EVM transaction waits follow wallet speed-ups
  and use the replacement receipt; cancelling a pending mint clears its lock
  so the saved burn can be resumed.
  Stellar Soroban confirmation polling is bounded to two minutes. If the
  transaction is still unconfirmed, the result has `success: false`,
`status: "pending"`, and its transaction hash; the submitted burn remains
  available for recovery.
- **Solana → EVM:** Cordy stores the Solana burn hash immediately after
  submission and returns `{ success: true, status: "pending" }` once the burn
  confirms. It does not wait for Circle attestation or the EVM mint. Call
  `cordy.burn_recovery({ burnTransactionHash, routeId })` after attestation is
  ready to finish delivery. If Solana confirmation is still unknown, the submitted hash
  remains saved and the result reports a pending confirmation.
- **EVM → Stellar:** Cordy submits the EVM CCTP burn and returns with
  `status: "pending"`. Before the burn, Cordy checks the connected destination
  Stellar wallet's USDC trustline and asks it to create the line if missing.
  Its encrypted recovery record is saved as soon as the
  wallet returns the burn transaction hash, before receipt confirmation. The
  EVM wallet disconnects after the burn is confirmed (or confirmation becomes
  unknown). Call `cordy.burn_recovery()` with the same hash and route after
  Circle indexes the burn. If attestation is pending, retry later; once ready,
  the connected destination Stellar wallet signs
  `mint_and_forward(message, attestation)` on the configured CCTP Forwarder
  and pays the XLM fee. Cordy checks for an already-used CCTP nonce and keeps
  an unconfirmed destination transaction hash in the local recovery record.
  This direction does not need the EVM wallet modal during recovery.

#### SDK-managed EVM wallet modal

Mount `<BridgeEvmWalletModal />` once without visibility or callback props.
Cordy opens it when a bridge or recovery call needs an EVM wallet, then
continues that same call after the wallet connects. For Stellar/Solana → EVM
CCTP, `cordy.bridge()` returns after the source burn and does not request the
destination EVM wallet; `cordy.burn_recovery()` waits for attestation before
requesting it. EVM → Stellar recovery instead uses the destination Stellar
wallet to sign the Forwarder transaction and does not open the EVM modal.

For Stellar/Solana → EVM CCTP, `cordy.bridge()` returns after the source burn
and does not itself request the destination EVM wallet. Recovery requests it
only after attestation is ready.

```tsx
"use client";

import { BridgeEvmWalletModal, cordy } from "@cordystackx/cordy_minikit";

export function StellarToEvmActions({ amount, burnTransactionHash }: {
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
}
```

After the source burn, use `cordy.burn_recovery({ burnTransactionHash,
routeId })` once Circle attestation is available. This verifies the burn and
continues destination delivery in one call. A successful result includes both
`burnTransactionHash` and the destination `transactionHash`.

For this direction, the Stellar wallet signs the source approval/burn and the
EVM wallet is needed to receive the attested destination mint. If the user
closes or rejects its connection request, recovery returns an error, but the
confirmed source burn remains saved and can be recovered again; no second burn
is submitted. Cordy detects the burn direction from the selected route and
hash. For EVM → Stellar, recovery instead needs the destination Stellar wallet
to sign the Forwarder transaction; it does not open the EVM wallet modal.

A successful response confirms only the work indicated by that route and
`status`; it is not a general guarantee that destination funds are available.
For custom routes, destination delivery depends on the bridge validators. For
CCTP, use the direction-specific behavior above. Check the destination balance
or the relevant bridge/Circle status before treating the transfer as complete.
Amounts must be positive; EVM bridge amounts use the token's on-chain decimals
and Stellar payments allow up to seven decimal places. Testnet assets have no
real-world value.
### Deprecated compatibility APIs

These legacy helpers remain available for compatibility and are deprecated in favor of the unified `cordy.*` API:

- `CordyStackTrans()` and `CordyStackTransStellar()` → `cordy.transfer()`
- `getTokenBalance()` → `cordy.balance()`

Use `cordy.cons_verify()` or `useConsSession()` to read authentication state. For transfers and balances, prefer the typed `cordy.transfer()` and `cordy.balance()` results.
