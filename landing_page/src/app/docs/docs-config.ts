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
    lead: "Sign in with a supported wallet or Google, then check the authenticated session.",
    sections: [{ id: "authentication", label: "Wallet sign-in" }, { id: "google-sign-in", label: "Google sign-in" }, { id: "wallet-checks", label: "Check session" }, { id: "disconnect", label: "Sign out" }],
  },
  "wallet-operations": {
    title: "Wallet Operations",
    lead: "Read transaction history, call SDK functions from your app, and display configured asset balances.",
    sections: [{ id: "tx-history", label: "Transaction history" }, { id: "use-functions", label: "Use the functions" }, { id: "balance", label: "Read balances" }],
  },
  "asset-actions": {
    title: "Asset Actions",
    lead: "Call configured contracts, transfer assets, and swap tokens.",
    sections: [{ id: "contracts", label: "Contracts (Beta)" }, { id: "transfer", label: "Transfer assets" }, { id: "swap", label: "Swap assets" }],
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
