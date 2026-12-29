# Public runtime configuration

The Minikit reads browser-visible network and asset settings from the JSON object passed to `ProvidersClientWrapper`. Keep these values together in an app-owned JSON file and import it in the provider. The Minikit no longer reads `NEXT_PUBLIC_*` variables for wallet, network, or asset configuration.

Authentication keys are separate from this public configuration. If you enable wallet sign-in, pass server environment values to `createCordyServer()` from a server-only module. Use a Stellar secret key for `SIGNING_SECRET` and a random value of at least 32 bytes for `JWT_SECRET`. Never put these values in `assets.json`, a `NEXT_PUBLIC_*` variable, or a client component. See [Server authentication](./api.md#server-authentication).

```tsx
import assets from "./assets.json";
import type { CordyAssetsConfig } from "@cordystackx/cordy_minikit";

<ProvidersClientWrapper assets={assets as CordyAssetsConfig}>
  {children}
</ProvidersClientWrapper>
```

Or pass separated JSON files (`config.json`, `evm.json`, `non_evm.json`, `bridge.json`):

```tsx
import config from "./config.json";
import evm from "./evm.json";
import nonEvm from "./non_evm.json";
import bridge from "./bridge.json";

<ProvidersClientWrapper
  config={config}
  evm={evm}
  nonEvm={nonEvm}
  bridge={bridge}
>
  {children}
</ProvidersClientWrapper>
```

`bridge.json` can either define `{ "routes": [...] }` directly or wrap it in `{ "bridge": { "routes": [...] } }`.

## Configuration shape

```json
{
  "walletConnectProjectId": "your-evm-walletconnect-project-id",
  "stellarWalletConnectProjectId": "your-stellar-walletconnect-project-id",
  "networks": [
    {
      "chainId": 1,
      "name": "Ethereum Mainnet",
      "nativeCurrency": { "name": "Ether", "symbol": "ETH", "decimals": 18 },
      "rpcUrl": "https://ethereum.publicnode.com",
      "blockExplorerUrl": "https://etherscan.io",
      "swapRouterAddress": "0xRouterAddress",
      "swapV3": {
        "routerAddress": "0xV3SwapRouter",
        "quoterAddress": "0xQuoterV2",
        "feeTiers": [500, 3000, 10000],
        "routerType": "swapRouter"
      },
      "wrappedNativeTokenAddress": "0xWrappedNativeAddress"
    }
  ],
  "evm": {
    "1": [
      { "symbol": "USDC", "contractAddress": "0xTokenContract", "decimals": 6 }
    ]
  },
  "stellarNetwork": {
    "horizonUrl": "https://horizon-testnet.stellar.org",
    "sorobanRpcUrl": "https://soroban-testnet.stellar.org",
    "contractId": "CCXI...",
    "networkPassphrase": "Test SDF Network ; September 2015"
  },
  "stellar": [
    { "symbol": "XLM", "type": "native" },
    { "symbol": "USDC", "type": "credit", "code": "USDC", "issuer": "G..." }
  ],
  "solanaNetwork": {
    "cluster": "devnet",
    "rpcUrl": "https://api.devnet.solana.com",
    "orcaPools": [
      "3KBZiL2g8C7tiJ32hTv5v3KM7aK9htpqTw4cTXz1HvPt"
    ]
  },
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

For Solana, `solanaNetwork.cluster` selects `"mainnet"`, `"devnet"`, or `"testnet"` (defaulting to `"mainnet"`), and `rpcUrl` provides an optional RPC endpoint. The `solana[]` array declares native `SOL` (`type: "native"`) and SPL tokens (`type: "spl"`, with `mint`, `decimals`, optional `cluster`, and optional `programId`). Cordy supports native SOL and standard SPL token transfers, using Wallet Standard transaction signing; set `programId` for Token-2022 mints. On Devnet, `solanaNetwork.orcaPools` is a list of Whirlpool addresses; Cordy reads their token mints and matches the configured `solana[]` assets. Add an Orca pool address for each available pair you want to route. Mainnet uses Jupiter; Testnet has no configured swap route. Solana bridge routes are supported through CCTP to and from compatible EVM networks; generic Solana validator routes are not supported.

`walletConnectProjectId` is a public client identifier, not a secret. `networks` provides the EVM chain ID, RPC, currency, explorer, and optional swap contracts. `swapRouterAddress` configures a V2-compatible router; `swapV3` configures a V3-compatible router and QuoterV2. Its `feeTiers` list is the default set queried by V3 swaps. A `cordy.swap()` call can override this list with `options.feeTiers` to choose pools for that call; common values are `500` (0.05%), `3000` (0.30%), and `10000` (1.00%). Tiers must match pools deployed by that DEX for the selected token pair. Group each EVM token or native asset under its numeric chain ID in `evm`, for example `"1": [...]` and `"11155111": [...]`.

`walletConnectProjectId` can be shared by EVM and Stellar/Varial. Set the
optional `stellarWalletConnectProjectId` only when Stellar should use a
different project. The clients still use separate storage prefixes and wallet
sessions.

Native EVM currencies come only from `networks[].nativeCurrency`. Do not
repeat ETH, BOT, or another native currency in `evm`; use `evm` for ERC-20
contracts. Wallets may connect on an unconfigured chain, but balance,
transfer, and swap operations reject that chain with an explicit configuration
error.

## Bridge routes

Put routes in `bridge.routes` in the same `assets.json` passed to
`ProvidersClientWrapper`. Keep the route ID stable: your UI passes it to
`cordy.bridge()`. Each route has `internal` and `external` sides; these names
are labels only. `networkType` selects the implementation (`"evm"` or
`"stellar"`), and `from`/`to` select the source and destination sides.

### EVM to EVM: validator based route

Use `protocol: "custom"` (or omit `protocol`) when both sides use compatible
EVM bridge contracts and a bridge validator/relayer delivers the destination
asset. Every EVM side must have a matching chain in `networks` and the route
needs a validator-registered 32-byte `resourceId`.

```json
{
  "bridge": {
    "routes": [
      {
        "id": "my-evm-route",
        "name": "Chain A ↔ Chain B · USDC",
        "protocol": "custom",
        "resourceId": "0x<64-hex-characters-registered-with-the-bridge>",
        "internal": {
          "networkType": "evm",
          "chainId": 11155111,
          "networkName": "Ethereum Sepolia",
          "bridgeAddress": "0x<bridge-contract-on-sepolia>",
          "tokenAddress": "0x<usdc-on-sepolia>",
          "assetSymbol": "USDC"
        },
        "external": {
          "networkType": "evm",
          "chainId": 97,
          "networkName": "BNB Smart Chain Testnet",
          "bridgeAddress": "0x<bridge-contract-on-bnb-testnet>",
          "tokenAddress": "0x<usdc-on-bnb-testnet>",
          "assetSymbol": "USDC"
        }
      }
    ]
  }
}
```

For this route type, each bridge contract must implement the SDK's `deposit`
interface and validators must be configured to observe the source event and
release the destination asset. The token symbols must match. An optional
`minimumAmountExclusive` is enforced only when that side is the source. The
wallet must be connected to the source EVM chain, hold the configured token,
and have native gas. Cordy requests token approval when needed, submits the
source deposit, waits for its confirmation, then returns; validator delivery
happens separately. If the app closes after broadcast, check wallet activity
and the source-chain explorer, then check the validator/relayer status. This
generic route has no Cordy recovery record; do not submit another deposit until
you know the first one failed.

### Stellar to Stellar: validator based route

A custom Stellar route sends the configured Stellar asset from the source account
to a Stellar bridge receiver account. Set `networkType: "stellar"` on both
sides and use a 32-byte `resourceId` registered with the service that handles
destination delivery. `bridgeAddress` on the source side must be a valid
Stellar public receiver address. That service must watch the source payment
(and the optional `stellarMemo`) and deliver the matching asset on the
destination network; Cordy only submits the source payment.

```json
{
  "bridge": {
    "routes": [
      {
        "id": "stellar-testnet-to-public-usdc",
        "name": "Stellar Testnet ↔ Stellar Public · USDC",
        "protocol": "custom",
        "resourceId": "0x<64-hex-characters-registered-with-the-bridge>",
        "internal": {
          "networkType": "stellar",
          "networkName": "Stellar Testnet",
          "bridgeAddress": "G<TESTNET-BRIDGE-RECEIVER>",
          "assetSymbol": "USDC",
          "stellarMemo": "<OPTIONAL-ROUTE-MEMO>"
        },
        "external": {
          "networkType": "stellar",
          "networkName": "Stellar Public",
          "assetSymbol": "USDC"
        }
      }
    ]
  }
}
```

Configure the source Stellar network, asset issuer, and trustline in
`stellarNetwork` and `stellar`. The configured Stellar passphrase must match
the connected Freighter network. Set up the destination receiver and delivery
service separately; there is no automatic validator setup in the SDK. If the
app closes after the payment is broadcast, check its hash in wallet activity
or a Stellar explorer and then check the delivery service. Cordy does not
persist a recovery job for this custom route.

### Stellar/Solana and EVM: Circle CCTP

For the configured Circle route, set `protocol` to `"cctp"`. Use the actual
Circle-supported USDC contract/token messenger/forwarder deployments and
Circle domain IDs for the networks you select. Do not substitute a bridge
`resourceId`: CCTP uses `domain` plus Circle contract addresses. The Stellar
side uses Soroban, so `stellarNetwork` needs both Horizon (for Stellar wallet
account data) and Soroban RPC (for CCTP contract calls). Configure Stellar
USDC as a credit asset with the correct issuer so the account has the required
trustline.

```json
{
  "stellarNetwork": {
    "horizonUrl": "https://horizon-testnet.stellar.org",
    "sorobanRpcUrl": "https://soroban-testnet.stellar.org",
    "networkPassphrase": "Test SDF Network ; September 2015"
  },
  "stellar": [
    { "symbol": "USDC", "type": "credit", "code": "USDC", "issuer": "G<USDC-ISSUER>" }
  ],
  "bridge": {
    "routes": [
      {
        "id": "stellar-testnet-sepolia-usdc",
        "name": "Stellar Testnet ↔ Ethereum Sepolia · USDC",
        "protocol": "cctp",
        "internal": {
          "networkType": "stellar",
          "networkName": "Stellar Testnet",
          "domain": 27,
          "assetSymbol": "USDC",
          "tokenAddress": "C<STELLAR-USDC-CONTRACT>",
          "tokenMessengerMinter": "C<STELLAR-TOKEN-MESSENGER-MINTER>",
          "messageTransmitter": "C<STELLAR-MESSAGE-TRANSMITTER>",
          "cctpForwarder": "C<STELLAR-CCTP-FORWARDER>",
          "tokenIssuer": "G<USDC-ISSUER>"
        },
        "external": {
          "networkType": "evm",
          "networkName": "Ethereum Sepolia",
          "chainId": 11155111,
          "domain": 0,
          "assetSymbol": "USDC",
          "tokenMessenger": "0x<SEPOLIA-TOKEN-MESSENGER>",
          "messageTransmitter": "0x<SEPOLIA-MESSAGE-TRANSMITTER>",
          "tokenAddress": "0x<SEPOLIA-USDC>"
        }
      }
    ]
  }
}
```

The demo's current bridge route definitions are in
[`demo/src/config/bridge.json`](../demo/src/config/bridge.json). Solana CCTP
route sides also need the Circle domain, USDC mint (`tokenAddress`),
`tokenMessengerMinter` and `messageTransmitter` program IDs, and a `cluster`;
set `solanaNetwork.cluster` and `rpcUrl` for that Solana network. Add each EVM
chain to `networks` and its USDC token to `evm[chainId]` as well. `domain` is
Circle's domain ID, not an EVM chain ID. Stellar CCTP also requires
`stellarNetwork.sorobanRpcUrl` and a connected Stellar account with USDC
trustline and enough XLM for fees.

On Stellar → EVM and Solana → EVM, Cordy saves the source burn hash in the
local recovery vault as soon as the wallet submits it. After source-chain
confirmation, `cordy.bridge()` returns `success: true` with `status: "pending"`;
it does not wait for Circle's attestation or the EVM mint. Call
`cordy.burn_recovery({ burnTransactionHash, routeId })` after attestation is
ready to finish delivery. If burn confirmation is still unknown, the result
reports pending confirmation and includes the saved hash. Use
`cordy.burn_recovery()` for both source directions; EVM → Stellar/Solana likewise saves
the burn hash before waiting for its EVM receipt, then disconnects the EVM
wallet and returns pending after confirmation. For EVM → Solana, recovery
submits `receiveMessage` after Circle attestation is ready, with the connected
Solana wallet signing and paying SOL. For EVM → Stellar, keep the destination
Stellar wallet connected; after attestation is ready, it signs
`mint_and_forward(message, attestation)` on the configured CCTP Forwarder and
pays XLM. Cordy checks the CCTP nonce and preserves an unconfirmed Stellar
transaction hash so a retry checks that transaction instead of blindly
submitting another claim. This Stellar destination step does not need the EVM
wallet modal. Do not treat a pending result as delivered USDC; wait for the
destination transaction to confirm and check the destination balance.

The encrypted CCTP recovery record survives a normal page reload or browser
restart on the same browser profile. It is not synced to another device and is
removed if the site's browser data is cleared. If the app closes after a burn
was broadcast, use the saved record or the burn hash with
`cordy.burn_recovery({ burnTransactionHash, routeId })`; if the burn hash was
not yet saved, find it in wallet activity or the source-chain explorer. For an
uncertain EVM → Solana destination claim, check the wallet or Solana explorer
before retrying. EVM → Stellar recovery records the submitted Stellar
destination hash so a retry can check that transaction.

### Call a configured route

```ts
const result = await cordy.bridge(
  "10.5",
  "internal", // source side: "internal" or "external"
  "external", // destination side
  { routeId: "my-evm-route" },
);

if (!result.success) {
  console.error(result.error);
} else {
  console.log(result.status, result.transactionHash);
}
```

The connected destination wallet supplies the recipient address. EVM-to-EVM
uses the same connected EVM account on both chains; cross-family routes need a
connected wallet for the destination family. For more than one configured route,
`routeId` is required. Mount `BridgeEvmWalletModal` once in the client tree if
the SDK should open its EVM connection dialog when a route needs an EVM wallet.

A successful response confirms the source-side operation only. For custom
routes, validator delivery is external. For CCTP, use the direction-specific
completion behavior above and verify the destination token balance. Testnet
tokens have no real-world value.
Stellar balance and payment operations require `stellarNetwork.horizonUrl`, `stellarNetwork.networkPassphrase`, and at least one `stellar` asset. Soroban calls through `cordy.contracts()` also require `stellarNetwork.sorobanRpcUrl`; `contractId` is an optional default for app-specific contract calls. A credit asset must match the account's issuer and trustline.

The wallet's selected EVM network must match the selected asset's chain ID. An RPC URL cannot switch the wallet's network. Stellar's configured passphrase must match the connected Freighter network.
