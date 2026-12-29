import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{js,jsx,ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        paths: [
          { name: "@stellar/stellar-sdk", message: "Use Cordy's cordy.* APIs for Stellar operations; raw Soroban encoding belongs inside the SDK." },
          { name: "@stellar/varial-sdk", message: "Use Cordy's wallet and transaction APIs instead of calling wallet SDKs from the demo." },
          { name: "ethers", message: "Use Cordy's cordy.* APIs for EVM operations." },
          { name: "viem", message: "Use Cordy's cordy.* APIs for EVM operations." },
          { name: "wagmi", message: "Use Cordy's cordy.* APIs for EVM operations." },
        ],
        patterns: [
          { group: ["ethers/*", "viem/*", "wagmi/*", "@stellar/*", "@solana/*", "@walletconnect/*", "@wallet-standard/*", "@tuwaio/*", "@orca-so/*", "@coinbase/*", "@metamask/*", "@creit.tech/*"], message: "Use Cordy's cordy.* APIs for blockchain operations in the demo." },
        ],
      }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
