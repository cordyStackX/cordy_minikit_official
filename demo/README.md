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

## Commands

```bash
pnpm --dir demo dev
pnpm --dir demo build
pnpm --dir demo start
pnpm --dir demo lint
```
