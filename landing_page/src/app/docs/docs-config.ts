export const DOC_PAGE_KEYS = ["quick-start", "wallet-session", "wallet-operations", "asset-actions", "bridge-recovery", "resources"] as const;
export type DocsPageKey = typeof DOC_PAGE_KEYS[number];

export const DOC_PAGES: Record<DocsPageKey, { title: string; lead: string; sections: { id: string; label: string }[] }> = {
  "quick-start": {
    title: "Getting Started",
    lead: "Install Cordy Minikit, add the client provider, and configure the wallet families and networks your app needs.",
    sections: [{ id: "install", label: "Install" }, { id: "getting-started", label: "Provider setup" }, { id: "configuration", label: "Configure assets" }],
  },
  "wallet-session": {
    title: "Wallet Sessions",
    lead: "Verify wallet ownership with Cordy server sessions and check the current authenticated wallet.",
    sections: [{ id: "authentication", label: "Wallet sign-in" }, { id: "wallet-checks", label: "Check session" }],
  },
  "wallet-operations": {
    title: "Wallet Operations",
    lead: "Read transaction history, call SDK functions from your app, and display configured asset balances.",
    sections: [{ id: "tx-history", label: "Transaction history" }, { id: "use-functions", label: "Use the functions" }, { id: "balance", label: "Read balances" }],
  },
  "asset-actions": {
    title: "Asset Actions",
    lead: "Call configured contracts, transfer assets, swap tokens, and disconnect wallets.",
    sections: [{ id: "contracts", label: "Contracts" }, { id: "transfer", label: "Transfer assets" }, { id: "swap", label: "Swap assets" }, { id: "disconnect", label: "Disconnect wallet" }],
  },
  "bridge-recovery": {
    title: "Bridge and Recovery",
    lead: "Configure bridge routes and resume supported CCTP transfers after source-chain confirmation.",
    sections: [{ id: "bridge-api", label: "Bridge" }],
  },
  resources: {
    title: "Resources",
    lead: "Find the package, repository, release notes, and network developer references.",
    sections: [{ id: "links", label: "More resources" }],
  },
};
