<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Demo SDK boundary

- Implement blockchain reads and writes only through the public `cordy.*` APIs from `@cordystackx/cordy_minikit`.
- Do not import Stellar, Soroban, EVM, Solana, WalletConnect, Tuwa, or wallet-provider SDKs in demo source. Encoding, signing, simulation, and submission belong inside Cordy Minikit.
- UI may use the Minikit's exported components and hooks, plus normal React and Next.js APIs.
- The demo ESLint config enforces the direct-chain-SDK import restriction. Keep it enabled.
