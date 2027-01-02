# Cordy Minikit Demo

This Next.js app demonstrates Cordy Minikit. The repository root contains the
SDK package, and this app depends on it through `link:..` in
[`package.json`](./package.json).

## Run from this repository

Install from the repository root, build the SDK, then run the demo:

```bash
pnpm install
pnpm run build
pnpm --dir demo dev
```

The local `link:..` dependency is the recommended setup while developing the
SDK and demo together. It uses the SDK from the same checkout, so changes are
available after rebuilding the root package.

## Deploy this repository on Vercel

When Vercel imports this repository, keep the demo and SDK in the same GitHub
repository. Set **Root Directory** to `demo`. The repository checkout still
contains the parent SDK directory, so `link:..` resolves to the SDK in that
same commit; a separate GitHub dependency is not needed.

If Vercel asks whether to include files outside the Root Directory, enable that
setting so the app can trace the linked package. Use a build command that builds
the SDK before Next.js:

```bash
cd .. && pnpm run build && pnpm --dir demo build
```

Keep the package dependency as `link:..` for this monorepo deployment. This
ensures Vercel builds the SDK version committed alongside the demo.

## Deploy the demo separately from the SDK repository

If the demo is moved to a different repository or its build checkout does not
contain the SDK sibling directory, change its dependency in `package.json` to a
GitHub commit or release tag, for example:

```json
{
  "dependencies": {
    "@cordystackx/cordy_minikit": "github:cordyStackX/cordy_minikit_official#<tag-or-commit>"
  }
}
```

Then run `pnpm install` in the demo repository and commit the updated lockfile.
Use a published release tag or a specific commit so deployments are repeatable.
The GitHub dependency uses the package files committed at that revision and
will not automatically include uncommitted SDK changes from another checkout.

## Configuration and safety

Demo configuration lives in [`src/config/`](./src/config/). These files may
contain public network endpoints, chain IDs, and public token addresses. Never
put private keys, signing secrets, or credentials in them. Use test networks
and test assets when trying wallet flows.

To try Google sign-in, create an OAuth 2.0 Web client in Google Cloud Console,
add `http://localhost:3000` to its authorized JavaScript origins, and place the
client ID in `src/config/config.json` as `googleClientId`. The demo passes the
same public ID to its server verifier. Add the deployed site's exact origin
before testing production. No client secret or Supabase project is needed.

## SDK usage rule

Use `cordy.*` for blockchain reads and writes in this demo. Do not import a
chain SDK to encode arguments, build transactions, sign, simulate, or submit;
those responsibilities stay inside Cordy Minikit. The demo ESLint config
rejects direct imports of the common Stellar, EVM, Solana, WalletConnect, and
Tuwa SDKs.

## Wallet connection behavior

Cordy starts each new wallet connection from a clean app session. Before connecting
or starting a pairing, it disconnects existing EVM, Varial Stellar, Solana, and
mobile wallet sessions, then clears the authenticated app session. If a wallet
cannot disconnect, Cordy stops the new connection and shows an error rather than
continuing with overlapping wallet sessions.

While a wallet is waiting for approval, wallet choices keep their names and other
choices in the same panel are disabled. Phantom remains in the Solana list when it
is not installed; selecting it opens Phantom's official download page. EVM wallet
selection supports browser wallets and WalletConnect, Stellar mobile pairing uses
Varial, and Solana mobile sign-in uses Phantom's in-app browser because Solana QR
pairing is not supported by this demo.

## Commands

```bash
pnpm --dir demo dev
pnpm --dir demo build
pnpm --dir demo start
pnpm --dir demo lint
```
