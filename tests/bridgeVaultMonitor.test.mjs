import assert from "node:assert/strict";
import test from "node:test";
import { webcrypto } from "node:crypto";

// Minimal browser globals for testing the encrypted Vault + monitor in Node.
const memoryStorage = new Map();
const idbKeys = new Map();

globalThis.window = {
  location: { origin: "https://cordy.test" },
  localStorage: {
    get length() {
      return memoryStorage.size;
    },
    key(index) {
      return Array.from(memoryStorage.keys())[index] ?? null;
    },
    getItem(key) {
      return memoryStorage.has(key) ? memoryStorage.get(key) : null;
    },
    setItem(key, value) {
      memoryStorage.set(key, String(value));
    },
    removeItem(key) {
      memoryStorage.delete(key);
    },
    clear() {
      memoryStorage.clear();
    },
  },
};

globalThis.indexedDB = {
  open() {
    const req = {};
    queueMicrotask(() => {
      req.result = {
        objectStoreNames: { contains: () => true },
        createObjectStore() {},
        transaction() {
          return {
            objectStore() {
              return {
                get(id) {
                  const r = {};
                  queueMicrotask(() => {
                    r.result = idbKeys.get(id);
                    r.onsuccess?.();
                  });
                  return r;
                },
                put(value, id) {
                  const r = {};
                  queueMicrotask(() => {
                    idbKeys.set(id, value);
                    r.onsuccess?.();
                  });
                  return r;
                },
              };
            },
          };
        },
        close() {},
      };
      req.onupgradeneeded?.();
      req.onsuccess?.();
    });
    return req;
  },
};

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const { setCordyRuntimeConfig, setActiveSolanaAddress } = await import("../dist/client/runtimeConfig.js");
const { cordy_fetch_bridge_vault, cordy_storeBridgeVaultRecord } = await import("../dist/client/bridgeVaultApi.js");
const { checkBridgeVaultAttestations } = await import("../dist/client/bridgeVaultMonitor.js");

const OWNER_EVM = "0x1111111111111111111111111111111111111111";
const OWNER_SOLANA = "66Txgakm61cfeknToUTRrAbuvxUjhmvqkrLXsYsw5YVE";
const OWNER_STELLAR = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

const routes = [
  {
    id: "sepolia-base-sepolia-usdc",
    name: "Ethereum Sepolia ↔ Base Sepolia · USDC",
    protocol: "cctp",
    internal: { networkType: "evm", chainId: 11155111, domain: 0, networkName: "Ethereum Sepolia", assetSymbol: "USDC" },
    external: { networkType: "evm", chainId: 84532, domain: 6, networkName: "Base Sepolia", assetSymbol: "USDC" },
  },
  {
    id: "stellar-testnet-sepolia-usdc",
    name: "Stellar Testnet ↔ Ethereum Sepolia · USDC",
    protocol: "cctp",
    internal: { networkType: "stellar", domain: 27, networkName: "Stellar Testnet", assetSymbol: "USDC" },
    external: { networkType: "evm", chainId: 11155111, domain: 0, networkName: "Ethereum Sepolia", assetSymbol: "USDC" },
  },
  {
    id: "solana-devnet-sepolia-usdc",
    name: "Solana Devnet ↔ Ethereum Sepolia · USDC",
    protocol: "cctp",
    internal: { networkType: "solana", cluster: "devnet", domain: 5, networkName: "Solana Devnet", assetSymbol: "USDC" },
    external: { networkType: "evm", chainId: 11155111, domain: 0, networkName: "Ethereum Sepolia", assetSymbol: "USDC" },
  },
  {
    id: "unsupported-stellar-solana",
    name: "Stellar Testnet ↔ Solana Devnet · USDC",
    protocol: "cctp",
    internal: { networkType: "stellar", domain: 27, networkName: "Stellar Testnet", assetSymbol: "USDC" },
    external: { networkType: "solana", cluster: "devnet", domain: 5, networkName: "Solana Devnet", assetSymbol: "USDC" },
  },
];

const cases = [
  {
    label: "EVM -> EVM (Sepolia domain 0 -> Base Sepolia domain 6)",
    routeId: "sepolia-base-sepolia-usdc",
    from: "internal",
    to: "external",
    owner: OWNER_EVM,
    walletType: "evm",
    expectedUrlPrefix: "https://iris-api-sandbox.circle.com/v2/messages/0?transactionHash=",
    burnHash: "0xevm2evm000000000000000000000000000000000000000000000000000000001",
    fromNetwork: "Ethereum Sepolia",
    toNetwork: "Base Sepolia",
    fromNetworkType: "evm",
    toNetworkType: "evm",
  },
  {
    label: "Stellar -> EVM (Stellar domain 27 -> Sepolia domain 0)",
    routeId: "stellar-testnet-sepolia-usdc",
    from: "internal",
    to: "external",
    owner: OWNER_STELLAR,
    walletType: "stellar",
    expectedUrlPrefix: "https://iris-api-sandbox.circle.com/v2/messages/27?transactionHash=",
    burnHash: "stellarburnhash001",
    fromNetwork: "Stellar Testnet",
    toNetwork: "Ethereum Sepolia",
    fromNetworkType: "stellar",
    toNetworkType: "evm",
  },
  {
    label: "Solana -> EVM (Solana domain 5 -> Sepolia domain 0)",
    routeId: "solana-devnet-sepolia-usdc",
    from: "internal",
    to: "external",
    owner: OWNER_SOLANA,
    walletType: "solana",
    expectedUrlPrefix: "https://iris-api-sandbox.circle.com/v2/messages/5?transactionHash=",
    burnHash: "solanaburnsig001",
    fromNetwork: "Solana Devnet",
    toNetwork: "Ethereum Sepolia",
    fromNetworkType: "solana",
    toNetworkType: "evm",
  },
  {
    label: "EVM -> Solana (Sepolia domain 0 -> Solana domain 5)",
    routeId: "solana-devnet-sepolia-usdc",
    from: "external",
    to: "internal",
    owner: OWNER_SOLANA,
    walletType: "solana",
    expectedUrlPrefix: "https://iris-api-sandbox.circle.com/v2/messages/0?transactionHash=",
    burnHash: "0xevm2sol000000000000000000000000000000000000000000000000000000001",
    fromNetwork: "Ethereum Sepolia",
    toNetwork: "Solana Devnet",
    fromNetworkType: "evm",
    toNetworkType: "solana",
  },
  {
    label: "EVM -> Stellar (Sepolia domain 0 -> Stellar domain 27)",
    routeId: "stellar-testnet-sepolia-usdc",
    from: "external",
    to: "internal",
    owner: OWNER_STELLAR,
    walletType: "stellar",
    expectedUrlPrefix: "https://iris-api-sandbox.circle.com/v2/messages/0?transactionHash=",
    burnHash: "0xevm2xlm000000000000000000000000000000000000000000000000000000001",
    fromNetwork: "Ethereum Sepolia",
    toNetwork: "Stellar Testnet",
    fromNetworkType: "evm",
    toNetworkType: "stellar",
  },
];

for (const c of cases) {
  test(`monitor updates ${c.label} to ready_to_mint`, async () => {
    memoryStorage.clear();
    setCordyRuntimeConfig({ bridge: { routes } });
    if (c.walletType === "solana") {
      window.localStorage.setItem("cordy_minikit_active_wallet_session", "solana");
      setActiveSolanaAddress(c.owner);
    } else if (c.walletType === "stellar") {
      window.localStorage.setItem("cordy_minikit_active_wallet_session", "stellar");
      window.localStorage.setItem("cordy_minikit_stellar_wallet", JSON.stringify({ address: c.owner }));
    } else {
      window.localStorage.setItem("cordy_minikit_active_wallet_session", "stellar");
      window.localStorage.setItem("cordy_minikit_stellar_wallet", JSON.stringify({ address: c.owner }));
    }

    await cordy_storeBridgeVaultRecord({
      ownerAddress: c.owner,
      burnTransactionHash: c.burnHash,
      from: c.from,
      to: c.to,
      routeId: c.routeId,
      amount: "10",
      recipient: c.owner,
      asset: "USDC",
      fromNetwork: c.fromNetwork,
      toNetwork: c.toNetwork,
      fromNetworkType: c.fromNetworkType,
      toNetworkType: c.toNetworkType,
      status: "pending",
    });

    const requestedUrls = [];
    globalThis.fetch = async (url) => {
      requestedUrls.push(String(url));
      return new Response(
        JSON.stringify({ messages: [{ status: "complete", message: "0xabc", attestation: "0xdef" }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };

    // cordy.fetch_bridge_vault() must NOT trigger any network requests.
    const before = await cordy_fetch_bridge_vault();
    assert.equal(requestedUrls.length, 0);
    assert.equal(before[0]?.status, "pending");

    const updated = await checkBridgeVaultAttestations();
    assert.equal(updated.length, 1);
    assert.equal(updated[0].status, "ready_to_mint");
    assert.equal(requestedUrls[0], `${c.expectedUrlPrefix}${encodeURIComponent(c.burnHash)}`);

    // Subsequent fetch returns persisted ready_to_mint without extra network calls.
    const after = await cordy_fetch_bridge_vault();
    assert.equal(requestedUrls.length, 1);
    assert.equal(after[0]?.status, "ready_to_mint");
  });
}

test("monitor skips unsupported Stellar -> Solana CCTP combination", async () => {
  memoryStorage.clear();
  setCordyRuntimeConfig({ bridge: { routes } });
  window.localStorage.setItem("cordy_minikit_active_wallet_session", "stellar");
  window.localStorage.setItem("cordy_minikit_stellar_wallet", JSON.stringify({ address: OWNER_STELLAR }));

  await cordy_storeBridgeVaultRecord({
    ownerAddress: OWNER_STELLAR,
    burnTransactionHash: "unsupportedhash001",
    from: "internal",
    to: "external",
    routeId: "unsupported-stellar-solana",
    amount: "5",
    recipient: OWNER_SOLANA,
    asset: "USDC",
    fromNetwork: "Stellar Testnet",
    toNetwork: "Solana Devnet",
    fromNetworkType: "stellar",
    toNetworkType: "solana",
    status: "pending",
  });

  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    return new Response("{}", { status: 200 });
  };

  const updated = await checkBridgeVaultAttestations();
  assert.equal(updated.length, 0);
  assert.equal(fetchCalls, 0);
});
