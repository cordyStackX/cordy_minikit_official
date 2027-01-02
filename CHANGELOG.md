## Cordy Minikit milestones

- **1.0 — EVM wallet toolkit:** The first release focused on connecting EVM wallets and providing reusable wallet UI and transaction helpers.
- **2.0 — Stellar and Soroban:** Added Stellar support through Freighter, including XLM transfers, Horizon balances, wallet status, and disconnect helpers.
- **3.0 — Unified SDK:** Introduced the `cordy.*` API and JSON-based configuration for balances, transfers, swaps, and experimental bridging across configured networks.
- **3.5 — Solana and cross-chain recovery:** Expands wallet support to Solana alongside EVM and Stellar, adds Solana balances, transfers, and swaps, and improves CCTP bridge recovery and wallet themes.
- **4.0 — Planned community themes:** Make wallet-panel themes available online so developers can browse and reuse designs shared by other developers. Theme selection will let apps customize the wallet panels while keeping the same Cordy wallet connections and SDK behavior. This is a planned direction, not a feature of 3.5.

## [Unreleased] — planned for 3.8.0

These changes are planned for the next release and have not been published yet.

### Added

- Added `ConnectGoogleSign` for Google identity sign-in that uses Cordy's signed challenge and HTTP-only JWT session, with server-side Google ID-token validation and `provider`, `subject`, `email`, and `name` available from `cordy.cons_verify()`.
- `ConnectGoogleSign` now opens Cordy's configured network gallery before Google sign-in. `cordy.cons_verify()` returns the selected `network`, `chain`, and `chainId`; passing a chain ID/network switches the browser-local preference without signing out or writing a database record. Google sign-in still does not connect a blockchain wallet.
- Added configurable `title` labels to `ConnectGoogleSign` and `ConnectWalletBT`; the defaults remain “Continue with Google” and “Connect Wallet”.
- Network cards in the Google sign-in gallery now load supported chain logos from WalletConnect/Reown's hosted asset service using the configured WalletConnect project ID. Missing logos fall back to network initials, with a Stellar-specific mark.
- Added the standard Cordy footer, loading status, spinner, and entrance animations to the Google network picker. Its close control has a solid accent hover state and is disabled while Google verification is pending.
- Expanded the demo Contracts page with EVM and Solana method dropdowns. EVM includes common ERC-20 method and ABI templates plus a custom-method option; Solana includes the System Program transfer sample plus a custom instruction option.
- Wallet selection now remembers the most recently used wallet family and wallet in local storage, ranks that wallet first, and marks the matching family tab and wallet with a “Last used” badge.
- Coinbase Wallet is now listed in the compact EVM wallet gallery even when WalletConnect is available.
- The compact EVM gallery hides MetaMask and only shows Phantom when its injected provider is available, keeping Coinbase Wallet and WalletConnect visible on mobile.
- EVM WalletConnect QR connections now count as the last-used wallet and show the badge on the WalletConnect pairing panel.
- WalletConnect provider initialization can start when the Connect Wallet button is hovered or focused, allowing Core setup to begin before the EVM QR pairing is requested.

### Fixed

- Hid the EVM wallet-list scrollbar during wallet-card entrance animations and restored scrolling after the animation, preventing a temporary scrollbar flash while switching wallet families.
- The wallet dialog's Disconnect wallet action and `cordy.cons_disconnect()` reload after EVM, Stellar, and Solana cleanup, clearing stale in-memory WalletConnect state before the next connection. Internal cleanup before a new connection does not reload.
- EVM and Stellar WalletConnect panels now close after a wallet connection succeeds when no sign-in approval is pending; sign-in flows keep the dialog open for verification.
- Wallet-family tabs are disabled during wallet approval so switching between EVM and Stellar/Solana cannot interrupt an active WalletConnect pairing.
- Closing the wallet picker remains available while an EVM WalletConnect QR is preparing; dismissal cancels the pending pairing attempt. Other wallet connection and sign-in verification states continue to guard against interruption.
- Google sign-out through `cordy.cons_disconnect()` clears the server session and reloads without waiting for unrelated wallet-provider cleanup. Wallet-backed sign-out still disconnects the connected wallet family before reloading.
- A failed Stellar sign-in no longer starts a second wallet signature prompt while disconnect cleanup is clearing the failed connection.
- Opening the wallet picker no longer runs a full EVM, Stellar, mobile-pairing, and Solana disconnect sweep before starting a new connection.
- Server SIWE verification can validate EIP-1271 and ERC-6492 smart-wallet signatures when `evmRpcUrls` are configured. The demo leaves this optional server setting unset.


## [3.8.0] - 2026-12-30 (Beta)

### Added

- Added `cordy.contracts()` for Soroban method invocations through the connected Stellar wallet, including typed arguments and read-only simulation. Write calls are simulated before signing, submitted to the configured Soroban RPC, and recorded in Stellar transaction history.
- Added `stellarNetwork.sorobanRpcUrl` and optional `stellarNetwork.contractId` guidance for app-specific Soroban calls.
- Added a Soroban method dropdown to the demo with standard SEP-41 token methods, matching argument templates, a custom-method option, and simulation-only controls for read methods.
- Stellar balance results now include `trustline` to report whether the selected credit asset is trusted by the connected account. Stellar transfers, swaps, and Stellar-source bridge calls request wallet approval to create a required missing trustline before continuing.


## [3.6.1] - 2026-12-28

### Security

- Fixed two high-severity CodeQL alerts (#2 and #3), "Clear text storage of sensitive information" ([CWE-312](https://cwe.mitre.org/data/definitions/312.html)), in `controllers/pulsarTxHistory.ts`.
- Stellar transaction history now identifies the wallet by a SHA-256 hash instead of its plain-text address.

### Changed

- Older Stellar history entries with a plain-text `from` address are converted to the hashed format when that wallet next reads, records or clears history.
- No changes are needed in your code: `cordy.tx_history()` and `cordy.tx_clearHistory()` remain synchronous.

## [3.6.0] - 2026-12-27

### Added

- Added the optional `postQuantum` provider preference and a `postQuantum` field to balance results. The field reports whether the active wallet is using a supported PQ signing path; current wallet integrations report `false` and continue with classic signing.
- Added Stellar transaction history to `cordy.tx_history()` for transfers, swaps, bridge deposits, and Soroban CCTP submissions. Stellar entries use the same base fields and terminal status values as Pulsar's EVM and Solana entries, and are scoped to the active Stellar address.
- Assigned WalletConnect Core a dedicated EVM storage prefix so its global Core instance stays separate from Stellar WalletConnect/AppKit; separate project IDs alone do not isolate Core instances.

### Fixed

- The bridge EVM wallet dialog no longer auto-starts WalletConnect pairing on compact screens. Mobile users tap a WalletConnect button to open pairing, avoiding an unsolicited second wallet dialog; desktop QR pairing remains automatic.
- Stellar mobile pairing now waits for a user tap and opens WalletConnect's wallet picker so users can select Varial on the same phone. Desktop pairing uses a direct SignClient request and Cordy's embedded QR, avoiding the extra AppKit popup.
- The wallet picker now hides all Solana wallet options when `wallets.solana` is set to `false`, including wallets discovered through Wallet Standard.
- The single-family Solana wallet picker now uses a centered, narrower dialog without an empty pairing column.
- Stellar WalletConnect now falls back to the shared `walletConnectProjectId`; `stellarWalletConnectProjectId` remains available as an optional override. EVM and Stellar still keep separate sessions and storage.
- Added Phantom as an EVM browser wallet and labeled its EVM and Solana choices separately.
- Styled Phantom's EVM and Solana network labels as the same compact badges used by the other wallet choices.
- Added EVM badges to EVM wallet choices and moved network badges beneath wallet names in compact layouts.
- Aligned the mobile Stellar WalletConnect option with the other wallet tiles in the wallet gallery.
- EVM and Varial wallet tiles load available logos from WalletConnect Explorer; Solana uses wallet-provided icons first. Missing logos use enlarged letter fallbacks, so provider icons no longer need to be bundled with the SDK.
- Compact Stellar wallet selection now opens Varial through WalletConnect instead of presenting the desktop extension action, and external Stellar disconnects clear stale pairing and sign-in progress state.
- Stellar WalletConnect Mobile now reloads immediately when the WalletConnect modal is closed or cancelled before approval, matching the EVM behavior. Closing the Cordy Minikit wallet dialog itself no longer triggers a page reload.
- Stellar WalletConnect Mobile now restricts the Reown AppKit modal to Varial only (looking up Varial's Explorer ID and hiding the other wallets).
- Added `border-radius` directly to the wallet icon images inside the **Get a Wallet** showcase and directory cards.
- Restored the top loading status banner for browser extension wallet connections on desktop while keeping WalletConnect QR pairing status hidden on desktop.
- Fixed light-mode colors in the wallet dialog: hover states no longer turn dark, and the connected wallet address, borders, and network badges now follow the active color scheme.
- Disconnecting now revokes site access for authorized EVM browser wallets that support `wallet_revokePermissions`, including MetaMask and wallets that Wagmi no longer tracks as connected.
- `cordy.cons_disconnect()` and the wallet dialog now share the same wallet disconnect logic for EVM, Stellar, and Solana, so both paths clear wallets consistently alongside the server session.

## [3.5.9] - 2026-12-24

### Added

- `cordy.balance()` now accepts an optional EVM-only network selector (`cordy.balance("USDC", 11155111)` or `cordy.balance({ asset, network })`) to read balances directly from a configured network's RPC without forcing the wallet to switch networks.
- Added an EVM network selector dropdown to the `cordy.balance()` card on the demo dashboard.

## [3.5.8] - 2026-12-24

### Fixed

- EIP-6963 browser wallet discovery now runs during the initial client Wagmi setup. The wallet provider is dynamically loaded without Next.js SSR, avoiding deferred discovery that hid installed extensions.


## [3.5.7] - 2026-12-24

### Fixed

- Browser wallets that announce through EIP-6963 are rediscovered after the wallet provider mounts, including when Wagmi defers its initial scan for React hydration safety.

## [3.5.6] - 2026-12-24

### Fixed

- The Solana balance panel now shows a concise message when its RPC request fails instead of displaying the encoded SDK transport error. The landing page Mainnet demo now uses PublicNode's Solana RPC endpoint rather than Solana's shared public endpoint.
- Stellar accounts that have never been funded now show a zero XLM balance when Horizon returns 404, instead of showing “Not Found” as a balance error.

## [3.5.5] - 2026-12-24

### Added

- Added browser-side CCTP Bridge Vault attestation monitoring through `client/bridgeVaultMonitor.ts`.
- Added internal attestation checking to inspect pending Vault records and verify completed CCTP attestations through Circle Iris.
- Added `startBridgeVaultAttestationMonitor()` for periodic attestation checks, with configurable polling intervals and an update callback.
- Added the `ready_to_mint` Vault status to distinguish burns with available Circle attestations from transfers still awaiting attestation.
- Added route-aware attestation detection for supported EVM, Stellar, and Solana CCTP source-to-destination combinations.
- Added automated tests for EVM → EVM, Stellar → EVM, Solana → EVM, EVM → Stellar, and EVM → Solana attestation monitoring.
- Added test coverage confirming unsupported Stellar → Solana CCTP routes are skipped.
- Added a package test script to run automated tests against freshly built `dist` output.

### Changed

- Wallet sign-in keeps the connected-wallet modal open during verification and authenticated redirects, with a rotating progress edge and disabled close/disconnect controls until the destination route loads. Rejected or failed signatures keep the wallet connected and re-enable Disconnect; a sign-in that hangs for two minutes times out and disconnects the wallet.
- On compact screens, Coinbase Wallet uses the existing WalletConnect flow when configured, avoiding the Coinbase SDK disconnect reload path. The direct Coinbase connector remains available on desktop for browser extensions.
- EVM, Stellar, and Solana disconnect actions now return to the wallet picker without closing the wallet modal.
- Wallet connection and bridge wallet dialogs now close when users click the backdrop outside the panel.
- Reused the existing `cordy_fetch_bridge_vault()` API to retrieve pending recovery records instead of introducing another Vault retrieval function.
- Reused the existing encrypted Bridge Vault storage implementation to persist `ready_to_mint` status updates.
- Kept Vault retrieval separate from network monitoring: calling `cordy.fetch_bridge_vault()` does not independently trigger Circle API requests.
- Reused existing CCTP attestation helpers for route-specific Circle Iris verification.
- Kept `checkBridgeVaultAttestations()` private and exposed monitoring through the intended public monitor interface.
- Added protection against overlapping attestation-check operations within the monitor.
- Updated monitor tests to exercise `startBridgeVaultAttestationMonitor()` rather than directly accessing internal implementation details.
- Corrected EVM → EVM test wallet initialization to use an EVM wallet context.

### Behavior

- Pending CCTP recovery records can be checked automatically while the browser application is running.
- Records are updated to `ready_to_mint` when a completed Circle attestation is detected.
- Updated Vault records are persisted through the existing encrypted storage implementation.
- The monitor dispatches the `cordy:bridge-vault-updated` event when records are updated.
- Attestation detection does not automatically submit destination-chain mint transactions. Users must explicitly initiate recovery through `cordy.burn_recovery()`.
- Unsupported CCTP route combinations are skipped rather than incorrectly marked as ready.
- The monitor can be stopped through its returned stop function.

### Limitations / Follow-up

- Monitoring currently depends on the browser application running; independent backend monitoring is not included.
- Public package export integration for the monitoring functions remains to be completed and verified.
- Additional tests for HTTP 404, rate limiting, network failures, wallet switching, and monitor shutdown edge cases should be considered.
- Pulsar remains responsible for its existing EVM and Solana transaction-tracking functionality; the new monitor handles Circle attestation readiness separately.
- Stellar transaction tracking through Pulsar remains outside this change.

## [3.5.4] - 2026-12-23

### Security

- Hardened server-side wallet authentication: auth request bodies are limited to 64 KiB, forwarded host headers are ignored unless trusted proxy headers are explicitly enabled, and verified sign-in challenges can only be consumed once. Multi-instance deployments should configure an atomic shared challenge store; the default store is process-local.
- Updated vulnerable transitive dependencies where patched releases are available. `bigint-buffer` and `elliptic` still have upstream advisories with no patched release available.
- Added GitHub Actions dependency security checks. Production dependency audits emit a warning when high or critical advisories are found; pull requests are blocked when they introduce high or critical dependency vulnerabilities.
- CCTP EVM mint recovery now reports an unknown confirmation as pending with the submitted hash, retains its recovery record and blocks another mint while that transaction has no definitive receipt. A reverted mint clears its saved hash so recovery can retry; a consumed CCTP nonce remains authoritative.
- Clarified that v2 recovery encryption uses a random IndexedDB-persisted key and protects data at rest, not against same-origin JavaScript or XSS. Documented that deleting the key makes local records unrecoverable and that legacy v1 records use wallet-signature-derived keys.

## [3.5.3] - 2026-12-23

### Fixed

- EVM `cordy.swap()` and non-CCTP `cordy.bridge()` deposits now keep tracking submitted transactions beyond Pulsar's default receipt window. Slow transactions remain pending instead of being reported as failed while they can still be mined, preventing a retry from submitting a duplicate swap or deposit.

## [3.5.2] - 2026-12-23

### Fixed

- EVM transfers now continue tracking past Pulsar's default 435-second receipt window, so a slow transaction is not reported as failed while it remains pending in the mempool.
- EVM transaction replacements now count as successful only when they are repriced replacements and their receipt succeeded. Cancelled or different same-nonce transactions are reported as failures, and reverted speed-ups no longer report success.
- Solana transaction tracking now surfaces the readable on-chain error instead of `[object Object]`. Failed Solana CCTP burns are reported as failed and their recovery records are removed.
- EVM transaction history now starts tracking immediately after a record is saved, so `cordy.tx_history()` reflects mined, reverted, cancelled, and replaced transactions without requiring a page reload.
- EVM-to-Solana CCTP recovery now checks the Solana used-nonce account before submitting a receive. If the message was already received, it removes the stale recovery-vault entry instead of retrying a transaction that fails with an account-already-in-use error.
- Session-gated `ConnectWalletBT` now shows “Redirecting…” only during the active sign-in flow or authenticated redirect. Logout clears stale redirect state, and a three-second fallback resets the button state without closing the modal if navigation does not complete. Clearing the previous session before a new wallet selection keeps the sign-in modal open for signature approval. External Solana disconnect events clear Cordy's saved wallet selection.
- Phantom disconnect now calls its injected Solana provider when Wallet Standard disconnect is unavailable or leaves the provider connected, so explicit disconnect and Cordy logout revoke the Phantom site connection as well as clearing local wallet state.
- Wagmi now hydrates persisted connections after mount in Next.js apps, preventing connection-state updates from firing during React hydration.

## [3.5.1] - 2026-12-21

### Fixed

- `cordy.balance()` now recognizes an active Stellar wallet paired through Varial Mobile's WalletConnect QR session, even though that wallet is not stored as a browser-extension account. It can then read the configured Stellar balance through Horizon.

## [3.5.0] - 2026-12-21

### Fixed

- Added Solana native SOL and configured SPL token transfers using the connected Wallet Standard wallet; recipient token accounts are created when needed.
- Fixed EVM-to-Solana CCTP burns to encode the destination USDC associated token account (ATA), as required by Circle's Solana receiver. This applies to configured Devnet and Mainnet routes; it cannot change recipients in burns already submitted.
- Fixed CCTP bridge timing so Stellar → EVM and Solana → EVM calls return after the source burn is confirmed instead of waiting for Circle attestation and destination minting. These return `success: true` with `status: "pending"` and the burn hash; destination delivery is a later recovery step.
- Fixed recovery persistence for slow or interrupted CCTP submissions: Stellar and Solana source burn hashes are saved as soon as the wallet submits them, and EVM → Stellar/Solana hashes are saved before waiting for the EVM receipt. Unknown confirmation results retain the hash and report `pending` so callers can recover instead of starting another burn.
- Fixed EVM-to-EVM CCTP burns not appearing in the local recovery vault; their pending burn record is now encrypted and saved before waiting for source-chain confirmation.
- Fixed CCTP recovery lookups to report a retryable `pending` result while Circle indexes a burn or waits for confirmations, instead of labeling the lookup as a burned transfer.
- Added EVM-to-EVM CCTP destination mint recovery to `cordy.burn_recovery()`. After attestation is ready, the connected EVM wallet submits `receiveMessage` on the destination network; nonce checks prevent duplicate mints and successful records are removed from the local vault.
- Fixed destination EVM network switching during CCTP recovery by recreating the ethers provider before verifying the wallet's new chain.
- Fixed Stellar-origin CCTP recovery amounts to decode Circle's six-decimal USDC message units instead of Stellar's seven-decimal Soroban token units.
- Fixed non-EVM-to-EVM CCTP recovery to derive and verify the EVM recipient from Circle's burn message, without requiring an already-connected EVM wallet just to look up the burn. `cordy.burn_recovery({ burnTransactionHash, routeId })` now verifies/restores the burn and handles the supported destination claim or mint; it returns pending when attestation is not ready and can be retried later. Solana claims still require the connected Solana wallet to approve `receiveMessage`; EVM mints require an EVM wallet transaction approval.
- Added EVM → Stellar CCTP destination delivery to `cordy.burn_recovery()`. After Circle attestation is ready, the connected recipient Stellar wallet signs `mint_and_forward(message, attestation)` on the configured CCTP Forwarder and pays XLM; recovery checks the CCTP nonce and retains an unconfirmed transaction hash for safe retries.
- Changed the landing-page burn recovery flow to rely on SDK-managed wallet prompts. Cordy infers direction from the burn hash and opens the EVM modal only when attestation is ready and a destination EVM connection is needed.
- Fixed the recovery prompt loop for new local vault records. New records use a random non-exportable AES-GCM key stored in IndexedDB, so bridge, recovery, and vault refresh do not request an extra wallet message signature. The encrypted record remains in localStorage and is partitioned by wallet address.
- EVM-to-Stellar/Solana CCTP now disconnects the EVM wallet after the `depositForBurn` is confirmed (or confirmation becomes unknown after saving the hash). `cordy.burn_recovery()` reconnects an EVM wallet later if the destination action needs one.
- Stellar/Solana-to-EVM CCTP now disconnects the destination EVM wallet as soon as the source burn is submitted, including while source confirmation is pending or unknown. The saved hash remains available for explicit `cordy.burn_recovery()`.
- The connected Solana wallet panel now displays the native SOL balance, matching the Stellar wallet panel; the wallet button continues to show the configured default Solana asset balance.
- Corrected the Sepolia demo swap configuration to use the `SwapRouter02` call format for its configured Uniswap router.
- Added the 0.01% V3 fee tier to the Sepolia demo and set its swap example to ETH → USDC; bridge-test USDT may not have a Uniswap pool.
- Stellar-origin bridge transactions now use the paired Varial Mobile wallet to sign standard Stellar bridge deposits and Stellar CCTP approvals/burns when mobile pairing is active.
- Failed EVM, Stellar, and Solana CCTP burns now remove their recovery record when the source transaction is confirmed failed. Explicit recovery checks saved source-chain status and removes stale failed records before querying Circle. A new EVM-to-EVM bridge checks for an unresolved burn in the same wallet, route, and direction; it returns that burn's hash for explicit recovery without submitting a duplicate.

### Cordy Minikit × Pulsar and Solana

- Added Solana Wallet Standard discovery and wallet connection for the configured cluster (`mainnet`, `devnet`, or `testnet`).
- Added SIWS sign-in with a signed-message fallback and server-side signature verification.
- Added Solana native SOL and configured SPL-token balance reads, with optional custom RPC configuration.
- Added Solana `cordy.swap()` support with Jupiter routing on Mainnet and configured Orca Whirlpool pools on Devnet. The shared `tolerancePercent` argument controls slippage, and Wallet Standard signs the swap transaction. The demo Devnet route is SOL ↔ `devUSDC`; Solana Testnet has no configured route.
- Orca Devnet configuration now lists only Whirlpool addresses; the SDK matches pools against the mints in the configured Solana assets.
- Added wallet-family switches (`evm`, `stellar`, and `solana`) so applications can disable wallet families they do not use; all remain enabled by default.
- Added composable provider configuration for unified assets or separate wallet, EVM, Non-EVM, and bridge config objects.
- Added Theme 2, a bottom-anchored wallet sheet with EVM and Non-EVM navigation that follows the existing light/dark palette.
- Added Theme 1 Stellar mobile QR pairing through WalletConnect. After Varial pairs, Cordy automatically requests a SEP-10 challenge signature and verifies the signed XDR on the server.
- Reused one lazily initialized Stellar WalletConnect module while keeping Stellar and EVM WalletConnect sessions isolated with a dedicated Stellar storage prefix.
- Added a Theme 1 WalletConnect QR panel. Selecting EVM starts pairing and displays a locally rendered QR with pending, retry, and scan-instruction states; Theme 2 keeps the WalletConnect modal.
- Added `@tuwaio/pulsar-evm` (`evmTracker`) and `@tuwaio/pulsar-solana` (`solanaTrackerForStore`) tracking for EVM and Solana transfers, swaps, custom EVM bridge deposits, and CCTP burns/mints.
- Added persisted EVM and Solana transaction history via `@tuwaio/pulsar-core` (`createPulsarStore` + `pulsarEvmAdapter` + `pulsarSolanaAdapter`), exposed as `cordy.tx_history()` and `cordy.tx_clearHistory()`.

### Changed

- Added explicit EVM network selectors to `cordy.transfer()` and `cordy.swap()` while preserving the current-network call forms. The SDK switches through the wallet's EIP-1193 provider and refreshes the ethers provider before continuing; the demo exposes configured networks from `evm.json`.
- Added EVM-to-EVM CCTP recovery routes to the landing page for Ethereum Sepolia ↔ Base Sepolia and Ethereum Mainnet ↔ Base Mainnet, with their configured Base networks and USDC contracts.
- Replaced `cordy.fetchBridgeVault(walletAddress)` with `cordy.fetch_bridge_vault()`, which reads the active connected wallet from SDK state instead of requiring a frontend-supplied address.
- Removed `cordy.resumeBridge()` and automatic recovery selection when the EVM wallet modal mounts. Resume a specific burn with `cordy.burn_recovery({ burnTransactionHash, routeId })`, so a stuck record cannot block another transfer.
- Phantom now remains visible in the Solana wallet list when it is not detected; selecting it opens Phantom's official download page.
- Expanded the wallet chooser to show only enabled wallet families and the configured Stellar/Solana options.
- A newly paired Varial Mobile wallet now takes precedence over a stale active Solana selection, so SEP-10 sign-in uses the paired Stellar address.
- Simplified Theme 1 with a neutral wallet heading and Cordy version branding only in the footer; it opens on EVM, keeps family navigation above the QR and wallet list on narrow screens, and uses consistent EVM/Stellar QR sizing.
- Theme 1 keeps the wallet list beside the QR on desktop; on phones it uses a bottom-anchored sheet with grid-style wallet choices beneath the family tabs, with WalletConnect first when configured.
- Theme 2 now has a centered wallet dialog that adapts to the system light/dark preference, an EVM/Stellar-Solana switch, searchable wallet rows, and Varial Mobile QR pairing beside the wallet list on desktop screens wider than 790px; the QR panel is hidden at 790px and below. EVM WalletConnect starts automatically on desktop and shows its QR beside the browser-wallet list; on smaller screens, WalletConnect remains available from its wallet row.
- Theme 2 uses “WALLET ACCESS” as its wallet-picker heading instead of the Cordy Minikit brand label.
- Varial QR pairing now selects the latest active WalletConnect session for SEP-10 signing, avoiding stale account-to-session mappings retained by Stellar Wallets Kit after reconnects.
- A paired Varial session now starts SEP-10 sign-in only once automatically, preventing successful sign-in from reopening the modal and prompting the same account repeatedly.
- Stellar swaps now use the paired Varial Mobile WalletConnect session when it is the active Stellar signer, matching the mobile transfer flow.
- `cordy.cons_disconnect()` now asks Varial to revoke the active browser extension authorization before clearing Cordy's wallet session.
- `cordy.cons_disconnect()` now awaits the active Solana wallet's Wallet Standard disconnect before clearing its local session.
- Wallet names remain visible while EVM, Stellar, or Solana connections are pending; other wallet choices in the same panel are disabled until the attempt finishes.
- Starting a new wallet connection now clears existing EVM, Varial, Solana, and mobile wallet sessions first to prevent cross-network session collisions; the attempt stops with an error if disconnect fails.
- Successful sign-in no longer closes the paired Varial WalletConnect session; Stellar `cordy.transfer()` uses that session to sign and submits the signed transaction through Horizon.
- `cordy.balance()` now reads the paired Varial account through Horizon without prompting for a browser extension connection.
- Varial SEP-10 now makes one sign-only request per pairing, has no timeout or retry control, and returns to the wallet chooser on failure.
- Added console diagnostics for EVM WalletConnect setup, Stellar module initialization, and the start and response of `stellar_signXDR` requests.
- Grouped Stellar and Solana wallet choices together in the Non-EVM panel, with the Varial mobile QR alongside them. Removed Solana QR pairing because its MobileConnect flow only shares an address and cannot sign SIWS.
- Extended `cordy.balance()` to use the active Solana wallet for native and configured SPL assets.
- Updated package exports, setup/environment docs, and the landing-page documentation for wallet-family configuration and wallet themes.
- Updated the landing-page recovery guide to state that `BridgeEvmWalletModal` only handles an explicit recovery/bridge request and never scans or resumes saved burns on mount.

### Limitations

- Solana CCTP bridges are configured for Devnet ↔ Sepolia and Mainnet ↔ Ethereum Mainnet. Solana swaps support Mainnet through Jupiter and configured Devnet Orca pools; Solana Testnet has no configured route.
- Stellar QR sign-in uses the connected WalletConnect session to sign Cordy's existing SEP-10 challenge, then sends the signed XDR to the existing server-side verifier. Varial Mobile signing and the authenticated Stellar dashboard session were confirmed on the deployed demo.
- EVM and Stellar may share `walletConnectProjectId`; `stellarWalletConnectProjectId` is an optional override when separate WalletConnect projects are desired.
- Solana mobile QR pairing is not included because the available MobileConnect flow only returns an address; use a browser wallet or Phantom's in-app browser for SIWS sign-in.
- Pulsar tracking integration for Stellar remains planned.

### Validation

- Root `pnpm run build` passed after adding the Solana Mainnet and Devnet swap paths; the test suite was not run.
- Root `pnpm run build` passed after the wallet UI and Stellar SEP-10 changes.
- Root `pnpm run build` and `git diff --check` passed after fixing the EVM-to-Solana CCTP mint recipient.
- `demo` `pnpm run build` passed; static generation emitted a non-fatal `indexedDB is not defined` warning.
- TypeScript check and `git diff --check` passed after WalletConnect module isolation and diagnostic logging.

## [3.1.5] - 2026-11-30

### Fixed

- CCTP recovery now guards an in-flight mint per burn and checks the transmitter nonce before retrying, preventing reloads from prompting duplicate mints.
- Stellar CCTP recovery records are kept per burn hash; starting the same route again resumes its saved burn instead of overwriting it or burning again.
- CCTP EVM mint, approval, and burn waits now follow speed-up replacements and return the replacement receipt; cancelling a pending mint releases its recovery lock.
- EVM wallets now disconnect after CCTP bridge attempts settle, including failures and wallet cancellations, in either direction.

## [3.1.4] - 2026-11-25

### Fixed

- Soroban transaction confirmation polling now stops after two minutes and returns the submitted transaction hash when confirmation is still pending. Stellar CCTP burn submissions retain their recovery record for later resumption.
- Replaced trailing-slash regular-expression normalization for the configurable auth path with a bounded string operation.

### Security

- Updated the landing page's `minimatch` resolution to patched version 11.0.1 for the ESLint TypeScript parser dependency.

## [3.1.3] - 2026-11-25

### Added

- Added `cordy_resumeBridge()` to retry Stellar-to-EVM CCTP attestation and minting from the saved burn hash without submitting another burn.
- The SDK now resumes a saved Stellar-to-EVM CCTP burn when its `<BridgeEvmWalletModal />` mounts, opening the wallet flow if needed.

### Fixed

- Stellar-to-EVM CCTP failures after a confirmed Stellar burn now return `status: "burned"` and the burn transaction hash so the transfer can be recovered.
- Stellar CCTP recovery can use the injected EVM provider when a restored wallet connector does not expose `getProvider()`.
- `ConnectWalletBT` now redirects to its configured path when a valid server session already exists, including after returning to the app in a new tab.

## [3.1.2] - 2026-11-06

### Fixed

- EVM bridge flows no longer disconnect wallets after a successful bridge, preserving the connected wallet and SIWE UI session.
- Wallet connection changes no longer clear an active SIWE or SEP-10 session; use `cordy.cons_disconnect()` to log out explicitly.
- CCTP bridge flows involving Stellar disconnect the EVM wallet after completion or failure without clearing its SIWE session.

## [3.1.1] - 2026-11-04

### Fixed

- Fixed `cordy.transfer()` for native EVM assets such as BOT by sending native currency instead of looking for an ERC-20 contract.

## [3.1.0] - 2026-11-03

### Added

- Added `createCordyServer()` as a server-only factory for SIWE and SEP-10 challenges, signature verification, session reads, and logout.
- Added signed short-lived challenge cookies and 24-hour HTTP-only session cookies.
- Added the `useConsSession()` hook for reading authentication state in client UI.
- Added configurable domain allowlisting through `allowedDomains`.

### Changed

- `ConnectWalletBT` with `cons_session` now verifies a wallet signature through the configured server handler before navigating.
- `cordy.cons_verify()` now reads the server session; `cordy.cons_disconnect()` clears the server session and disconnects wallets.
- Removed SDK reads of `process.env`; applications pass server secrets explicitly to `createCordyServer()`.
- Documented server-only auth setup and the single dynamic Next.js route.

### Security

- Signing and JWT keys are accepted only by the server factory, never by client providers or components.

## [3.0.10] - 2026-11-02

### Added

- Added chain-keyed EVM asset configuration: `evm["<chainId>"]` groups ERC-20 assets by network.
- Added SDK-owned `BridgeEvmWalletModal` orchestration for automatic wallet connection and bridge continuation.
- Added automatic configured-network preparation during bridge wallet connection, including wallet network addition/switching and token watch-asset prompts when supported.
- Added explicit unsupported-EVM-network validation before balance, transfer, and swap asset resolution.
- Added configurable EVM V3 swaps alongside V2, including per-network router, QuoterV2, and fee-tier settings.
- Added automatic V2/V3 quote comparison and an option to select a swap version explicitly.
- Added per-swap `feeTiers` selection to limit which V3 pools are quoted for a call.
- Added app-configurable bridge sides, token and bridge addresses, and resource IDs through the assets JSON.
- Added multiple bridge routes with per-call route selection, plus route selection controls in the demo.

### Changed

- Renamed the wallet button's navigation prop from `jwt_session` to `cons_session` to match the local `cons_verify()` and `cons_disconnect()` APIs.
- Promoted `cordy.bridge()` from experimental to a supported API for configured compatible EVM bridge sides.
- Native EVM currencies now come from `networks[].nativeCurrency`; they no longer need redundant entries in the `evm` registry.
- Successful EVM bridge transactions disconnect the EVM connector after the final required transaction step without clearing Stellar wallet state.
- CCTP bridge flows validate V2 arguments and preserve underlying provider error details.


## [3.0.6] - 2026-10-30

### Fixed

- Bundled wallet icons with the package so wallet choices do not depend on runtime image requests to GitHub.
- Added a fallback icon for Freighter if its image cannot be displayed.

## [3.0.5] - 2026-10-27

### Changed

- `cordy.cons_verify()` now checks the connected EVM or Stellar wallet locally and returns status `200` or `401`, without requiring a session endpoint.
- `cordy.cons_disconnect()` now disconnects the wallet locally without requiring a logout endpoint or session environment variables.
- Removed the demo's unused SIWE/SEP-10 session routes.

### Removed

- Modified `jwt_confirm()` and `jwt_disconnect()` alias. Use `cordy.cons_verify()` and `cons_disconnect()` for session checks.

## [3.0.4] - 2026-10-27

### Added

- Added the optional `tolerancePercent` argument to `cordy.swap(amount, from, to, tolerancePercent?)`.
- Added configurable slippage tolerance for both EVM and Stellar swaps. For example, `1` applies a 1% tolerance.
- Kept the default swap tolerance at 1% when the fourth argument is omitted.

### Changed

- Swap minimum-output calculations now derive from the caller-provided percentage.
- Reject swap tolerance values below 0% or at/above 100%.
- Updated the 3.0.0 API documentation and migration guidance with the new swap signature.

## [3.0.3] - 2026-10-27

### Security

- Override vulnerable transitive `uuid` versions with patched `11.1.1`.
- Override vulnerable transitive `zod` versions with patched `4.6.6`.

### Changed

- Update Coinbase Wallet SDK to `4.4.0`, Stellar SDK to `17.4.0`, and Node.js types to `26.6.5`.

## [3.0.2] - 2026-10-27

### Removed

- Removed the confusing `jwt_confirm()` alias. Use `cordy.jwt_verify()` for session checks.

### Changed

- Read public WalletConnect, EVM, and Stellar runtime settings from the JSON passed to `ProvidersClientWrapper` instead of `NEXT_PUBLIC_*` variables.

## [3.0.1] - 2026-10-27

### Removed

- Remove the deprecated `AirDrop_Faucet` helper from the package source and public exports.

### Changed

- Read public WalletConnect, EVM, and Stellar runtime settings from the JSON passed to `ProvidersClientWrapper` instead of `NEXT_PUBLIC_*` variables.

## [3.0.0] - 2026-10-27

### Added

- Added the unified `cordy.*` API: `configure`, `jwt_verify`, `jwt_disconnect`, `balance`, `transfer`, and `swap`.
- Added `cordy.transfer()` for configured EVM ERC-20 and Stellar assets, including optional Stellar memos.
- Added `cordy.balance()` for native EVM balances, configured EVM tokens, and Stellar assets.
- Added `cordy.swap()` for configured EVM and Stellar asset pairs.
- Added experimental `cordy.bridge(amount, from, to, recipient)` for test USDT between BOT Chain Testnet and Ethereum Sepolia.
- Added the `jwt_session` and `navigate` options to the wallet connection button.
- Added JSON asset configuration through `ProvidersClientWrapper` and `cordy.configure()`.
- Added BOT Chain Testnet ↔ Sepolia bridge examples to the demo and Sepolia to the default EVM wallet chain list.

### Deprecated

- Deprecated `jwt_confirm()` in favor of `cordy.jwt_verify()`; the alias is removed in 3.0.2.
- Deprecated `CordyStackTrans()` and `CordyStackTransStellar()` in favor of `cordy.transfer()`.
- Deprecated `getTokenBalance()` in favor of `cordy.balance()`.

### Notes

- `cordy.bridge()` is experimental and intended for testnet evaluation only. It is not production-ready and does not support mainnet or Stellar bridging.
- Bridge deposits may require a separate USDT approval transaction, and destination delivery is asynchronous.
- Deprecated APIs remain available for compatibility in 3.0.0. The unused `AirDrop_Faucet` helper is scheduled for removal in 3.0.1.

## [2.0.6] - 2026-06-26

  ### Changed

  - Improved `WalletButton` mobile wallet support by keeping mobile-capable connectors available without requiring a desktop injected provider.
  - Improved `StellarWalletButton` Freighter handling for mobile users with provider availability checks and clearer fallback messaging.

## [2.0.0] - 2026-06-24                                                                                            
                                                                                                                     
  ### 🎉 Major Release                                                                                               
                                                                                                                     
  Cordy MiniKit `2.0.0` introduces Non-EVM wallet support, starting with Stellar / Soroban integration through       
Freighter. This release expands the toolkit beyond EVM-only apps and adds reusable wallet status, balance, and       
disconnect controllers.                                                                                              
                                                                                                                     
  ### Added                                                                                                          
                                                                                                                     
  - Added **Non-EVM wallet support** for Stellar / Soroban.                                                          
  - Added **Freighter wallet connection** via `StellarWalletButton`.                                                 
  - Added **native Stellar / XLM transfer helper** via `CordyStackTransStellar`.                                     
  - Added **Stellar balance loading** through Horizon.                                                               
  - Added **Soroban RPC and Stellar Horizon environment support**:                                                                                                                                       
    - `NEXT_PUBLIC_STELLAR_HORIZON`                                                                                  
    - `NEXT_PUBLIC_STELLAR_CONTRACT_ID`                                                                              
    - `NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE`                                                                       
  - Added `useWalletStatus()` hook for unified wallet state management.                                              
  - Added wallet context detection:                                                                                  
    - `EVM`                                                                                                          
    - `Non_EVM`                                                                                                      
    - `MULTI`                                                                                                        
    - `NONE`                                                                                                         
  - Added `useDisconnectWallets()` hook with:                                                                        
    - `disconnectEVM()`                                                                                              
    - `disconnectStellar()`                                                                                          
    - `disconnectAll()`                                                                                              
  - Added refresh helpers:                                                                                           
    - `refreshEvmBalance()`                                                                                          
    - `refreshStellarBalance()`                                                                                      
    - `refreshBalances()`                                                                                            
  - Added optional `disableWalletStatus` prop for `UI_Comp`.                                                         
  - Added active wallet session tracking for EVM and Stellar wallets.                                                
                                                                                                                     
  ### Changed                                                                                                        
                                                                                                                     
  - Improved `UI_Comp` to support both EVM and Stellar wallet flows.                                                 
  - Improved `ConnectWalletBT` to display either EVM or Stellar balances.                                            
  - Improved wallet connection architecture by separating UI, modal control, wallet status, and disconnect logic.    
  - Improved TypeScript support for new wallet status and Non-EVM APIs.                                              
  - Updated README with Stellar / Soroban usage examples and Non-EVM documentation.                                  
                                                                                                                     
  ### Documentation                                                                                                  
                                                                                                                     
  - Added Non-EVM / Stellar announcement.                                                                            
  - Added `CordyStackTransStellar` usage guide.                                                                      
  - Added `useWalletStatus()` API documentation.                                                                     
  - Added `useDisconnectWallets()` API documentation.                                                                
  - Added `WalletButton` and `StellarWalletButton` manual sections.                                                  
  - Added ERC20 transaction helper conditions.                                                                       
  - Updated architecture notes to reflect EVM + Non-EVM support.                                                     
                                                                                                                     
  ### Notes                                                                                                          
                                                                                                                     
  - This is a major release because Cordy MiniKit now supports both EVM and Non-EVM wallet workflows.                
  - Apps using Stellar features must configure the Horizon endpoint, network passphrase, and assets in `ProvidersClientWrapper` JSON.
