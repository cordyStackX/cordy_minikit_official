"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { BridgeEvmWalletModal, cordy, useConsSession, type CordyBridgeConfig, type CordyBridgeVaultRecord, type CordyNonEvmConfig, type CordySorobanArgument } from "@cordystackx/cordy_minikit";
import bridgeJson from "@/config/bridge.json";
import nonEvmJson from "@/config/non_evm.json";
import evmJson from "@/config/evm.json";
import type { CordyEvmConfig } from "@cordystackx/cordy_minikit";

type SampleResult = {
  title: string;
  data: unknown;
};

type DemoPageKey = "session" | "balance" | "transfer" | "swap" | "contracts" | "bridge" | "recovery" | "history" | "vault";
type DemoContractNetwork = "stellar" | "evm" | "solana";

const DEMO_PAGE_NAV: Array<{ id: DemoPageKey; label: string; api: string; description: string; group: string }> = [
  { id: "session", label: "Wallet session", api: "cordy.cons_verify(chainId?)", description: "Verify the session or switch its Google network preference.", group: "Wallet" },
  { id: "balance", label: "Balance", api: "cordy.balance()", description: "Read a configured asset balance.", group: "Wallet" },
  { id: "transfer", label: "Transfer", api: "cordy.transfer()", description: "Send a configured asset.", group: "Actions" },
  { id: "swap", label: "Swap", api: "cordy.swap()", description: "Quote and swap configured assets.", group: "Actions" },
  { id: "contracts", label: "Contracts", api: "cordy.contracts()", description: "Simulate or call a configured smart contract.", group: "Actions" },
  { id: "bridge", label: "Bridge", api: "cordy.bridge()", description: "Start a configured cross-chain route.", group: "Bridge" },
  { id: "recovery", label: "Burn recovery", api: "cordy.burn_recovery()", description: "Resume a CCTP claim.", group: "Bridge" },
  { id: "history", label: "TX history", api: "cordy.tx_history()", description: "Read or clear local transaction history.", group: "Data" },
  { id: "vault", label: "Recovery vault", api: "cordy.fetch_bridge_vault()", description: "Inspect saved local bridge records.", group: "Data" },
];

function stringifyResult(value: unknown) {
  return JSON.stringify(value, (_key, item: unknown) => typeof item === "bigint" ? item.toString() : item, 2);
}

const DEMO_V3_FEE_TIERS = [
  { value: 100, label: "0.01%" },
  { value: 500, label: "0.05%" },
  { value: 3000, label: "0.30%" },
  { value: 10000, label: "1.00%" },
];
const DEMO_BRIDGE_ROUTES = (bridgeJson as CordyBridgeConfig).routes ?? [];
const DEMO_CCTP_ROUTES = DEMO_BRIDGE_ROUTES.filter((route) => route.protocol === "cctp");
const DEMO_NON_EVM_CONFIG = nonEvmJson as CordyNonEvmConfig;
const DEMO_EVM_CONFIG = evmJson as CordyEvmConfig;
const DEMO_EVM_NETWORKS = DEMO_EVM_CONFIG.networks ?? [];
const DEMO_DEFAULT_EVM_CHAIN_ID = DEMO_EVM_NETWORKS.find((network) => network.name === "Ethereum Sepolia")?.chainId
  ?? DEMO_EVM_NETWORKS[0]?.chainId
  ?? 0;
const DEMO_SOLANA_CLUSTER = DEMO_NON_EVM_CONFIG.solanaNetwork?.cluster ?? "mainnet";
const DEMO_SOLANA_TO_ASSET = DEMO_SOLANA_CLUSTER === "devnet" ? "devUSDC" : "USDC";
const DEMO_SOLANA_SYSTEM_PROGRAM_ID = "11111111111111111111111111111111";
const DEMO_SOLANA_SELF_TRANSFER_DATA = "0x020000000100000000000000";
const DEMO_TESTNET_USDC_CONTRACT_ID = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const DEMO_TESTNET_APPROVAL_EXPIRY_LEDGER = 7_000_000;
const DEMO_USDC_METHODS = [
  { name: "allowance", signature: "allowance(from, spender) · read", readOnly: true },
  { name: "approve", signature: "approve(from, spender, amount, live_until_ledger) · write", readOnly: false },
  { name: "balance", signature: "balance(address) · read", readOnly: true },
  { name: "burn", signature: "burn(from, amount) · write · destroys tokens", readOnly: false },
  { name: "burn_from", signature: "burn_from(spender, from, amount) · write · destroys tokens", readOnly: false },
  { name: "decimals", signature: "decimals() · read", readOnly: true },
  { name: "name", signature: "name() · read", readOnly: true },
  { name: "symbol", signature: "symbol() · read", readOnly: true },
  { name: "transfer", signature: "transfer(from, to, amount) · write · sends tokens", readOnly: false },
  { name: "transfer_from", signature: "transfer_from(spender, from, to, amount) · write · spends allowance", readOnly: false },
];
const DEMO_EVM_METHODS = [
  { name: "balanceOf", signature: "balanceOf(address owner) · read", abi: "function balanceOf(address owner) view returns (uint256)", readOnly: true },
  { name: "allowance", signature: "allowance(address owner, address spender) · read", abi: "function allowance(address owner, address spender) view returns (uint256)", readOnly: true },
  { name: "decimals", signature: "decimals() · read", abi: "function decimals() view returns (uint8)", readOnly: true },
  { name: "name", signature: "name() · read", abi: "function name() view returns (string)", readOnly: true },
  { name: "symbol", signature: "symbol() · read", abi: "function symbol() view returns (string)", readOnly: true },
  { name: "totalSupply", signature: "totalSupply() · read", abi: "function totalSupply() view returns (uint256)", readOnly: true },
  { name: "approve", signature: "approve(address spender, uint256 amount) · write", abi: "function approve(address spender, uint256 amount) returns (bool)", readOnly: false },
  { name: "transfer", signature: "transfer(address to, uint256 amount) · write", abi: "function transfer(address to, uint256 amount) returns (bool)", readOnly: false },
  { name: "transferFrom", signature: "transferFrom(address from, address to, uint256 amount) · write", abi: "function transferFrom(address from, address to, uint256 amount) returns (bool)", readOnly: false },
];

export default function Dashboard() {
  const router = useRouter();
  const authSession = useConsSession();
  const [activePage, setActivePage] = useState<DemoPageKey>("balance");
  const activePageInfo = DEMO_PAGE_NAV.find((item) => item.id === activePage) ?? DEMO_PAGE_NAV[1];
  const isEvmWallet = authSession.chain === "evm";
  const isStellarWallet = authSession.chain === "stellar";
  const isSolanaWallet = authSession.chain === "solana";
  const [amount, setAmount] = useState("1");
  const [recipient, setRecipient] = useState("");
  const [asset, setAsset] = useState("");
  const [selectedEvmChainId, setSelectedEvmChainId] = useState(DEMO_DEFAULT_EVM_CHAIN_ID);
  const [swapFrom, setSwapFrom] = useState("ETH");
  const [swapTo, setSwapTo] = useState("USDC");
  const [swapVersion, setSwapVersion] = useState<"auto" | "v2" | "v3">("auto");
  const [swapFeeTiers, setSwapFeeTiers] = useState<number[]>(DEMO_V3_FEE_TIERS.map((tier) => tier.value));
  const [swapTolerance, setSwapTolerance] = useState("0.5");
  const [bridgeRouteId, setBridgeRouteId] = useState(DEMO_BRIDGE_ROUTES[0]?.id ?? "");
  const [recoveryRouteId, setRecoveryRouteId] = useState(DEMO_CCTP_ROUTES[0]?.id ?? "");
  const [bridgeFrom, setBridgeFrom] = useState<"internal" | "external">("internal");
  const [bridgeAmount, setBridgeAmount] = useState("10.5");
  const [recoveryBurnHash, setRecoveryBurnHash] = useState("");
  const [recoveryRecords, setRecoveryRecords] = useState<CordyBridgeVaultRecord[]>([]);
  const [recoveryVaultLoading, setRecoveryVaultLoading] = useState(false);
  const [recoveryVaultError, setRecoveryVaultError] = useState<string | null>(null);
  const [balanceAsset, setBalanceAsset] = useState("");
  const configuredContractId = DEMO_NON_EVM_CONFIG.stellarNetwork?.contractId ?? "";
  const [contractId, setContractId] = useState(/^C[A-Z2-7]{55}$/.test(configuredContractId) ? configuredContractId : DEMO_TESTNET_USDC_CONTRACT_ID);
  const [contractMethod, setContractMethod] = useState("balance");
  const [customContractMethod, setCustomContractMethod] = useState(false);
  const [contractArgs, setContractArgs] = useState("[]");
  const [contractNetwork, setContractNetwork] = useState<DemoContractNetwork>("stellar");
  const [evmContractAddress, setEvmContractAddress] = useState(DEMO_EVM_CONFIG.evm?.[String(DEMO_DEFAULT_EVM_CHAIN_ID)]?.[0]?.contractAddress ?? "");
  const [evmContractAbi, setEvmContractAbi] = useState('["function balanceOf(address owner) view returns (uint256)"]');
  const [evmContractMethod, setEvmContractMethod] = useState("balanceOf");
  const [customEvmContractMethod, setCustomEvmContractMethod] = useState(false);
  const [evmContractArgs, setEvmContractArgs] = useState("[]");
  const [solanaProgramId, setSolanaProgramId] = useState(DEMO_SOLANA_SYSTEM_PROGRAM_ID);
  const [solanaContractMethod, setSolanaContractMethod] = useState("transfer");
  const [customSolanaContractMethod, setCustomSolanaContractMethod] = useState(false);
  const [solanaInstructionData, setSolanaInstructionData] = useState(DEMO_SOLANA_SELF_TRANSFER_DATA);
  const [solanaContractAccounts, setSolanaContractAccounts] = useState("[]");
  const [result, setResult] = useState<SampleResult | null>(null);
  const [busy, setBusy] = useState(false);
  const effectiveContractArgs = contractArgs.trim() === "[]" && contractMethod.trim() === "balance" && authSession.address
    ? JSON.stringify([{ type: "address", value: authSession.address }], null, 2)
    : contractArgs;
  const effectiveEvmContractArgs = evmContractArgs.trim() === "[]" && evmContractMethod.trim() === "balanceOf" && isEvmWallet && authSession.address
    ? JSON.stringify([authSession.address], null, 2)
    : evmContractArgs;
  const effectiveSolanaContractAccounts = solanaContractAccounts.trim() === "[]" && isSolanaWallet && authSession.address
    ? JSON.stringify([
        { address: authSession.address, isSigner: true, isWritable: true },
        { address: authSession.address, isWritable: true },
      ], null, 2)
    : solanaContractAccounts;
  const selectedContractMethod = DEMO_USDC_METHODS.find((method) => method.name === contractMethod);
  const selectedEvmContractMethod = DEMO_EVM_METHODS.find((method) => method.name === evmContractMethod);

  function selectEvmContractMethod(method: string) {
    if (method === "custom") {
      setCustomEvmContractMethod(true);
      setEvmContractMethod("");
      return;
    }
    const selected = DEMO_EVM_METHODS.find((candidate) => candidate.name === method);
    if (!selected) return;
    setCustomEvmContractMethod(false);
    setEvmContractMethod(selected.name);
    setEvmContractAbi(JSON.stringify([selected.abi], null, 2));
    setEvmContractArgs("[]");
  }

  function selectSolanaContractMethod(method: string) {
    setCustomSolanaContractMethod(method === "custom");
    if (method === "system-transfer") {
      setSolanaProgramId(DEMO_SOLANA_SYSTEM_PROGRAM_ID);
      setSolanaContractMethod("transfer");
      setSolanaInstructionData(DEMO_SOLANA_SELF_TRANSFER_DATA);
      setSolanaContractAccounts("[]");
    } else if (method === "custom") {
      setSolanaContractMethod("");
    }
  }

  function selectContractMethod(method: string) {
    if (method === "custom") {
      setCustomContractMethod(true);
      setContractMethod("");
      setContractArgs("[]");
      return;
    }
    setCustomContractMethod(false);
    setContractMethod(method);
    const account = authSession.address || "G…";
    const exampleArgs: Record<string, CordySorobanArgument[]> = {
      allowance: [{ type: "address", role: "owner", value: account }, { type: "address", role: "spender", value: "G…spender" }],
      approve: [{ type: "address", role: "owner", value: account }, { type: "address", role: "spender", value: "G…spender" }, { type: "i128", role: "amount", value: "1000000" }, { type: "u32", role: "live_until_ledger", value: DEMO_TESTNET_APPROVAL_EXPIRY_LEDGER }],
      balance: [{ type: "address", role: "owner", value: account }],
      burn: [{ type: "address", role: "owner", value: account }, { type: "i128", role: "amount", value: "1000000" }],
      burn_from: [{ type: "address", role: "spender", value: account }, { type: "address", role: "from", value: "G…holder" }, { type: "i128", role: "amount", value: "1000000" }],
      decimals: [],
      name: [],
      symbol: [],
      transfer: [{ type: "address", role: "from", value: account }, { type: "address", role: "to", value: "G…recipient" }, { type: "i128", role: "amount", value: "1000000" }],
      transfer_from: [{ type: "address", role: "spender", value: account }, { type: "address", role: "from", value: "G…holder" }, { type: "address", role: "to", value: "G…recipient" }, { type: "i128", role: "amount", value: "1000000" }],
    };
    setContractArgs(JSON.stringify(exampleArgs[method] ?? [], null, 2));
  }
  const selectedBridgeRoute = DEMO_BRIDGE_ROUTES.find((route) => route.id === bridgeRouteId);
  const selectedRecoveryRoute = DEMO_CCTP_ROUTES.find((route) => route.id === recoveryRouteId);
  const selectedEvmNetwork = DEMO_EVM_NETWORKS.find((network) => network.chainId === selectedEvmChainId);
  const bridgeTo = bridgeFrom === "internal" ? "external" : "internal";
  const sourceNetwork = selectedBridgeRoute?.[bridgeFrom];
  const destinationNetwork = selectedBridgeRoute?.[bridgeTo];
  const sourceMinimumAmount = sourceNetwork && "minimumAmountExclusive" in sourceNetwork
    ? sourceNetwork.minimumAmountExclusive
    : undefined;
  const balanceAssets = isEvmWallet
    ? Array.from(new Set([
        ...(DEMO_EVM_CONFIG.networks ?? []).map((network) => network.nativeCurrency.symbol),
        ...Object.values(DEMO_EVM_CONFIG.evm ?? {}).flat().map((token) => token.symbol),
      ]))
    : isStellarWallet
      ? Array.from(new Set((DEMO_NON_EVM_CONFIG.stellar ?? []).map((token) => token.symbol)))
      : isSolanaWallet
        ? Array.from(new Set((DEMO_NON_EVM_CONFIG.solana ?? [])
            .filter((token) => !token.cluster || token.cluster === DEMO_SOLANA_CLUSTER)
            .map((token) => token.symbol)))
        : [];
  const transferAssets = isEvmWallet && selectedEvmNetwork
    ? Array.from(new Set([
          selectedEvmNetwork.nativeCurrency.symbol,
          ...(DEMO_EVM_CONFIG.evm?.[String(selectedEvmNetwork.chainId)] ?? []).map((token) => token.symbol),
        ]))
    : balanceAssets;
  const swapAssets = isEvmWallet && selectedEvmNetwork
    ? Array.from(new Set([
        selectedEvmNetwork.nativeCurrency.symbol,
        ...(DEMO_EVM_CONFIG.evm?.[String(selectedEvmNetwork.chainId)] ?? []).map((token) => token.symbol),
      ]))
    : isStellarWallet
      ? Array.from(new Set((DEMO_NON_EVM_CONFIG.stellar ?? []).map((token) => token.symbol)))
      : isSolanaWallet
        ? Array.from(new Set((DEMO_NON_EVM_CONFIG.solana ?? [])
            .filter((token) => !token.cluster || token.cluster === DEMO_SOLANA_CLUSTER)
            .map((token) => token.symbol)))
        : [];

  function selectEvmNetwork(chainId: string) {
    const network = DEMO_EVM_NETWORKS.find((candidate) => candidate.chainId === Number(chainId));
    if (!network) return;
    const symbols = [
        network.nativeCurrency.symbol,
        ...(DEMO_EVM_CONFIG.evm?.[String(network.chainId)] ?? []).map((token) => token.symbol),
    ];
    const nextFrom = symbols.includes(swapFrom) ? swapFrom : network.nativeCurrency.symbol;
    const nextTo = symbols.includes(swapTo) && swapTo !== nextFrom
        ? swapTo
        : symbols.find((symbol) => symbol !== nextFrom) ?? nextFrom;
    setSelectedEvmChainId(network.chainId);
    setAsset((current) => current && !symbols.includes(current) ? "" : current);
    setSwapFrom(nextFrom);
    setSwapTo(nextTo);
  }

  const refreshRecoveryVault = useCallback(async () => {
    setRecoveryVaultLoading(true);
    try {
      setRecoveryRecords(await cordy.fetch_bridge_vault());
      setRecoveryVaultError(null);
    } catch (error) {
      setRecoveryVaultError(error instanceof Error ? error.message : "Could not read the local recovery vault.");
    } finally {
      setRecoveryVaultLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authSession.loading && !authSession.authenticated) router.replace("/");
  }, [authSession.authenticated, authSession.loading, router]);

  useEffect(() => {
    if (authSession.loading || !authSession.authenticated || !authSession.address) return;
    let active = true;
    setRecoveryVaultLoading(true);
    void cordy.fetch_bridge_vault()
      .then((records) => {
        if (!active) return;
        setRecoveryRecords(records);
        setRecoveryVaultError(null);
      })
      .catch((error) => {
        if (!active) return;
        setRecoveryVaultError(error instanceof Error ? error.message : "Could not read the local recovery vault.");
      })
      .finally(() => {
        if (active) setRecoveryVaultLoading(false);
      });
    return () => { active = false; };
  }, [authSession.address, authSession.authenticated, authSession.loading]);

  useEffect(() => {
    if (authSession.loading || !authSession.authenticated) return;
    const handleVaultUpdated = () => { void refreshRecoveryVault(); };
    window.addEventListener("cordy:bridge-vault-updated", handleVaultUpdated);
    return () => window.removeEventListener("cordy:bridge-vault-updated", handleVaultUpdated);
  }, [authSession.authenticated, authSession.loading, refreshRecoveryVault]);

  useEffect(() => {
    if (isSolanaWallet) {
      setSwapFrom("SOL");
      setSwapTo(DEMO_SOLANA_TO_ASSET);
      return;
    }
    if (isStellarWallet) {
      setSwapFrom("XLM");
      setSwapTo("USDC");
      return;
    }
    if (isEvmWallet && selectedEvmNetwork) {
      const symbols = [
        selectedEvmNetwork.nativeCurrency.symbol,
        ...(DEMO_EVM_CONFIG.evm?.[String(selectedEvmNetwork.chainId)] ?? []).map((token) => token.symbol),
      ];
      setSwapFrom((current) => symbols.includes(current) ? current : symbols[0] ?? "");
      setSwapTo((current) => symbols.includes(current) && current !== symbols[0]
        ? current
        : symbols.find((symbol) => symbol !== symbols[0]) ?? symbols[0] ?? "");
    }
  }, [isEvmWallet, isSolanaWallet, isStellarWallet, selectedEvmNetwork]);

  async function readBalance(symbol?: string) {
    const requestedAsset = symbol ?? "";
    setBalanceAsset(requestedAsset);
    setBusy(true);
    try {
      const balance = isEvmWallet && selectedEvmNetwork
        ? symbol
          ? await cordy.balance(symbol, selectedEvmNetwork.chainId)
          : await cordy.balance({ network: selectedEvmNetwork.chainId })
        : symbol
          ? await cordy.balance({ asset: symbol })
          : await cordy.balance();
      const networkLabel = isEvmWallet && selectedEvmNetwork ? ` (${selectedEvmNetwork.name})` : "";
      setResult({ title: `${symbol ? `${symbol} balance` : "Default balance"}${networkLabel}`, data: balance });
    } catch (error) {
      setResult({
        title: `${symbol ? `${symbol} balance` : "Default balance"} failed`,
        data: { success: false, error: error instanceof Error ? error.message : "Could not read wallet balance." },
      });
    } finally {
      setBusy(false);
    }
  }

  async function verifySession() {
    setBusy(true);
    try {
      const session = await cordy.cons_verify();
      setResult({ title: "Wallet session verification", data: session });
    } catch (error) {
      setResult({ title: "Wallet session verification failed", data: { success: false, error: error instanceof Error ? error.message : "Could not verify the wallet session." } });
    } finally {
      setBusy(false);
    }
  }

  async function switchGoogleNetwork(chainId: number | string) {
    if (authSession.provider !== "google") return;
    setBusy(true);
    try {
      const session = await cordy.cons_verify(chainId);
      setResult({ title: "Google session network preference", data: session });
    } catch (error) {
      setResult({ title: "Network preference update failed", data: { success: false, error: error instanceof Error ? error.message : "Could not update the network preference." } });
    } finally {
      setBusy(false);
    }
  }

  async function runSwap() {
    const tolerancePercent = Number(swapTolerance);
    if (!Number.isFinite(tolerancePercent) || tolerancePercent < 0 || tolerancePercent >= 100) {
      setResult({ title: "Swap", data: { success: false, error: "Slippage tolerance must be from 0% up to, but not including, 100%." } });
      return;
    }
    if (isEvmWallet && !selectedEvmNetwork) {
      setResult({ title: "Swap", data: { success: false, error: "Choose a configured EVM network first." } });
      return;
    }
    setBusy(true);
    try {
      const swap = isEvmWallet && selectedEvmNetwork
        ? await cordy.swap(amount, selectedEvmNetwork.chainId, swapFrom, swapTo, tolerancePercent, { version: swapVersion, feeTiers: swapFeeTiers })
        : await cordy.swap(amount, swapFrom, swapTo, tolerancePercent);
      const networkLabel = isStellarWallet ? "Stellar" : isSolanaWallet ? "Solana" : selectedEvmNetwork?.name ?? "EVM";
      setResult({ title: `${networkLabel} swap · ${swapFrom} → ${swapTo}`, data: swap });
    } finally {
      setBusy(false);
    }
  }

  async function runBridge() {
    if (!selectedBridgeRoute) {
      setResult({ title: "Bridge", data: { success: false, error: "Choose a configured bridge route first." } });
      return;
    }
    setBusy(true);
    try {
      const bridge = await cordy.bridge(
        bridgeAmount,
        bridgeFrom,
        bridgeTo,
        { routeId: bridgeRouteId },
      );
      setResult({
        title: `${bridge.asset ?? selectedBridgeRoute[bridgeFrom].assetSymbol} bridge · ${bridge.fromNetwork ?? selectedBridgeRoute[bridgeFrom].networkName} → ${bridge.toNetwork ?? selectedBridgeRoute[bridgeTo].networkName}`,
        data: bridge,
      });
      if (bridge.ownerAddress) await refreshRecoveryVault();
    } catch (error) {
      setResult({
        title: "Bridge",
        data: { success: false, error: error instanceof Error ? error.message : "Bridge failed." },
      });
    } finally {
      setBusy(false);
    }
  }

  async function recoverBurn(burnHashOverride?: string, routeIdOverride?: string) {
    const targetRouteId = routeIdOverride ?? selectedRecoveryRoute?.id;
    const targetBurnHash = (burnHashOverride ?? recoveryBurnHash).trim();
    if (!targetRouteId || !targetBurnHash) {
      setResult({ title: "CCTP burn recovery", data: { success: false, error: "Choose the configured CCTP route and burn hash for this recovery." } });
      return;
    }
    setBusy(true);
    try {
      const recovery = await cordy.burn_recovery({
        burnTransactionHash: targetBurnHash,
        routeId: targetRouteId,
      });
      setResult({ title: "CCTP burn recovery", data: recovery });
      await refreshRecoveryVault();
    } catch (error) {
      setResult({
        title: "CCTP burn recovery",
        data: { success: false, error: error instanceof Error ? error.message : "CCTP burn recovery failed." },
      });
    } finally {
      setBusy(false);
    }
  }

  async function sendTransfer() {
    if (!recipient.trim()) {
      setResult({ title: "Transfer", data: { success: false, error: "Enter a recipient address first." } });
      return;
    }
    if (isEvmWallet && !selectedEvmNetwork) {
      setResult({ title: "Transfer", data: { success: false, error: "Choose a configured EVM network first." } });
      return;
    }

    setBusy(true);
    try {
      const options = asset.trim() ? { asset: asset.trim() } : {};
      const transfer = isEvmWallet && selectedEvmNetwork
        ? await cordy.transfer(amount, recipient.trim(), selectedEvmNetwork.chainId, options)
        : await cordy.transfer(amount, recipient.trim(), options);
      setResult({ title: "Transfer", data: transfer });
    } finally {
      setBusy(false);
    }
  }

  async function runContractCall(readOnly: boolean) {
    if (contractNetwork === "stellar" && !readOnly && selectedContractMethod?.readOnly) {
      setResult({ title: "Contract call", data: { success: false, error: `${contractMethod} is a read-only method. Use Simulate read-only.` } });
      return;
    }
    if (contractNetwork === "evm" && !readOnly && selectedEvmContractMethod?.readOnly) {
      setResult({ title: "Contract call", data: { success: false, error: `${evmContractMethod} is a read-only method. Use Simulate read-only.` } });
      return;
    }
    const connectedForNetwork = contractNetwork === "stellar" ? isStellarWallet : contractNetwork === "evm" ? isEvmWallet : isSolanaWallet;
    if (!connectedForNetwork) {
      setResult({ title: "Contract call", data: { success: false, error: `Connect and select a ${contractNetwork === "evm" ? "EVM" : contractNetwork === "solana" ? "Solana" : "Stellar"} wallet first.` } });
      return;
    }
    setBusy(true);
    try {
      if (contractNetwork === "evm") {
        const abi = JSON.parse(evmContractAbi) as string[];
        const args = JSON.parse(effectiveEvmContractArgs) as unknown[];
        if (!Array.isArray(abi) || !Array.isArray(args)) throw new Error("EVM ABI and arguments must each be JSON arrays.");
        const call = await cordy.contracts({
          network: "evm",
          chainId: selectedEvmChainId,
          contractAddress: evmContractAddress.trim(),
          abi,
          method: evmContractMethod.trim(),
          args,
          readOnly,
        });
        setResult({ title: `${readOnly ? "Simulate" : "Invoke"} EVM contract · ${evmContractMethod}`, data: call });
        return;
      }
      if (contractNetwork === "solana") {
        const accounts = JSON.parse(effectiveSolanaContractAccounts) as Array<{ address: string; isSigner?: boolean; isWritable?: boolean }>;
        if (!Array.isArray(accounts)) throw new Error("Solana accounts must be a JSON array.");
        const call = await cordy.contracts({
          network: "solana",
          programId: solanaProgramId.trim(),
          method: solanaContractMethod.trim(),
          instructionData: solanaInstructionData.trim(),
          accounts,
          readOnly,
        });
        setResult({ title: `${readOnly ? "Simulate" : "Invoke"} Solana program · ${solanaContractMethod}`, data: call });
        return;
      }
      const parsed = JSON.parse(effectiveContractArgs) as CordySorobanArgument[];
      if (!Array.isArray(parsed)) throw new Error("Arguments must be a JSON array.");
      const args = parsed.map((argument) => {
        if (!argument || typeof argument !== "object" || typeof argument.type !== "string") {
          throw new Error("Each argument needs a type and value.");
        }
        switch (argument.type) {
          case "address":
            if (typeof argument.value !== "string") throw new Error("Address arguments need a string value.");
            return argument;
          case "bool":
            if (typeof argument.value !== "boolean") throw new Error("Bool arguments need true or false.");
            return argument;
          case "i128":
            return { ...argument, value: String(argument.value) };
          case "string":
            if (typeof argument.value !== "string") throw new Error("String arguments need a string value.");
            return argument;
          case "u32":
            return { ...argument, value: Number(argument.value) };
          case "u64":
            return { ...argument, value: String(argument.value) };
          default:
            throw new Error("Unsupported demo argument type.");
        }
      });
      const call = await cordy.contracts({
        contractId: contractId.trim(),
        method: contractMethod.trim(),
        args,
        readOnly,
      });
      setResult({ title: `${readOnly ? "Simulate" : "Invoke"} contract · ${contractMethod}`, data: call });
    } catch (error) {
      setResult({ title: "Contract call", data: { success: false, error: error instanceof Error ? error.message : "Could not prepare the contract call." } });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="demo-app-shell">
      <aside className="demo-sidebar">
        <div className="demo-sidebar-brand">
          <Image className="demo-sidebar-mark" src="/cordy-logo.png" alt="Cordy Minikit" width={32} height={32} priority />
          <div><strong>Cordy Minikit</strong><span>Demo sample lab</span></div>
        </div>
        <div className="demo-environment-chip"><span /> TESTNET FIRST</div>
        <nav className="demo-function-nav" aria-label="Demo functions">
          {[...new Set(DEMO_PAGE_NAV.map((item) => item.group))].map((group) => (
            <div className="demo-nav-group" key={group}>
              <p>{group}</p>
              {DEMO_PAGE_NAV.filter((item) => item.group === group).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={activePage === item.id ? "demo-nav-item demo-nav-item-active" : "demo-nav-item"}
                  aria-current={activePage === item.id ? "page" : undefined}
                  onClick={() => setActivePage(item.id)}
                >
                  <span>{item.label}</span><small>{item.api}</small>
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="demo-sidebar-identity">
          <span className={authSession.authenticated ? "demo-status-dot demo-status-dot-on" : "demo-status-dot"} />
          <div><strong>{authSession.chain ?? "No wallet"}</strong><span>{authSession.address ? `${authSession.address.slice(0, 6)}…${authSession.address.slice(-5)}` : "Connect to try a function"}</span></div>
        </div>
      </aside>

      <div className="demo-workspace-column">
        <header className="demo-dashboard-header">
          <div>
            <p className="demo-eyebrow">DEMO SAMPLE · SIMULATION WORKSPACE</p>
            <h1>{activePageInfo.label}</h1>
            <p>{activePageInfo.description} Check the selected network before approving wallet actions.</p>
          </div>
          <button
            className="demo-secondary-button"
            type="button"
            onClick={async () => {
              const response = await cordy.cons_disconnect();
              setResult({
                title: "Log out",
                data: response.success ? response : { ...response, error: response.error ?? "Logout failed." },
              });
              if (response.success) router.replace("/");
            }}
          >
            Log out
          </button>
        </header>

        <div className="demo-function-content">

      <section className="demo-api-card" hidden={activePage !== "session"}>
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.cons_verify(chainId?)</p>
            <h2>Verify sign-in session</h2>
          </div>
          <span className="demo-tag">HTTP-only session cookie</span>
        </div>
        <p className="demo-help">Check the wallet or Google identity session. For Google sign-in, switch the local network preference without signing out.</p>
        <p><strong>Identity:</strong> <code>{authSession.loading ? "Loading…" : authSession.address ?? authSession.email ?? authSession.subject ?? "Not authenticated"}</code></p>
        <p><strong>Provider:</strong> {authSession.provider ?? authSession.chain ?? "—"}</p>
        {authSession.provider === "google" && <>
          <p><strong>Selected chain:</strong> {authSession.chain ?? "—"} · <strong>Chain ID:</strong> {authSession.chainId ?? "—"}</p>
          <p><strong>Network:</strong> <code>{authSession.network ?? "—"}</code></p>
          <p className="demo-help">Switch Google session preference:</p>
          <div className="demo-button-row">
            {DEMO_EVM_NETWORKS.map((network) => <button key={network.chainId} type="button" onClick={() => void switchGoogleNetwork(network.chainId)} disabled={busy}>{network.name}</button>)}
            <button type="button" onClick={() => void switchGoogleNetwork("stellar:testnet")} disabled={busy}>Stellar Testnet</button>
            <button type="button" onClick={() => void switchGoogleNetwork("stellar:public")} disabled={busy}>Stellar Mainnet</button>
            <button type="button" onClick={() => void switchGoogleNetwork(`solana:${DEMO_SOLANA_CLUSTER}`)} disabled={busy}>Solana {DEMO_SOLANA_CLUSTER}</button>
          </div>
        </>}
        <div className="demo-button-row">
          <button type="button" onClick={() => void verifySession()} disabled={busy}>Verify session</button>
        </div>
        <pre className="demo-code">{"const result = await cordy.cons_verify();\nconsole.log(result.authenticated, result.provider, result.chain, result.chainId);\n\n// Google session only: switch locally, without signing out\nawait cordy.cons_verify(84532); // or \"stellar:testnet\", \"solana:devnet\""}</pre>
      </section>


      <section className="demo-api-card" hidden={activePage !== "balance"}>
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.balance()</p>
            <h2>Read a balance</h2>
          </div>
          <span className="demo-tag">Full precision</span>
        </div>
        <p className="demo-help">Choose from the assets configured for the connected wallet family and network. For EVM, you can select any configured network to read via RPC without switching your wallet.</p>
        {isEvmWallet && (
          <div className="demo-form-grid" style={{ marginBottom: 14 }}>
            <label>
              EVM network
              <select
                value={selectedEvmNetwork?.chainId ?? ""}
                onChange={(event) => selectEvmNetwork(event.target.value)}
                disabled={busy || DEMO_EVM_NETWORKS.length === 0}
              >
                {DEMO_EVM_NETWORKS.map((network) => (
                  <option key={network.chainId} value={network.chainId}>{network.name}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        <div className="demo-button-row">
          <button type="button" aria-pressed={!balanceAsset} className={!balanceAsset ? "demo-choice-active" : undefined} onClick={() => void readBalance()} disabled={busy}>Default asset</button>
          {balanceAssets.map((symbol) => (
            <button key={symbol} type="button" aria-pressed={balanceAsset === symbol} className={balanceAsset === symbol ? "demo-choice-active" : undefined} onClick={() => void readBalance(symbol)} disabled={busy}>{symbol}</button>
          ))}
        </div>
        <pre className="demo-code">{isEvmWallet && selectedEvmNetwork
          ? `const result = await cordy.balance(${balanceAsset ? `"${balanceAsset}"` : ""}${balanceAsset ? ", " : ""}${selectedEvmNetwork.chainId});\nconsole.log(result.network, result.balance, result.asset);`
          : `const result = await cordy.balance(${balanceAsset ? `{ asset: "${balanceAsset}" }` : ""});\nconsole.log(result.network, result.balance, result.asset);`}</pre>
      </section>

      <section className="demo-api-card" hidden={activePage !== "swap"}>
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.swap()</p>
            <h2>Swap configured assets</h2>
          </div>
          <span className="demo-tag">Wallet confirmation required</span>
        </div>
        <p className="demo-help">Choose the EVM network for this swap; Cordy asks MetaMask to switch before quoting or submitting. EVM uses configured V2/V3 routers, Stellar uses a Horizon path payment, and Solana routes through Jupiter on Mainnet or the configured Orca pool on Devnet.</p>
        <div className="demo-form-grid">
          {isEvmWallet && <label>
            EVM network
            <select
              value={selectedEvmNetwork?.chainId ?? ""}
              onChange={(event) => selectEvmNetwork(event.target.value)}
              disabled={busy || DEMO_EVM_NETWORKS.length === 0}
            >
              {DEMO_EVM_NETWORKS.map((network) => (
                <option key={network.chainId} value={network.chainId}>{network.name}</option>
              ))}
            </select>
          </label>}
          <label>
            Amount to swap
            <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
          </label>
          <label>
            Slippage tolerance (%)
            <input type="number" min="0" max="99.99" step="0.1" value={swapTolerance} onChange={(event) => setSwapTolerance(event.target.value)} disabled={busy} />
          </label>
          <label>
            From asset symbol
            <select value={swapFrom} onChange={(event) => {
              const nextFrom = event.target.value;
              setSwapFrom(nextFrom);
              if (swapTo === nextFrom) {
                setSwapTo(swapAssets.find((symbol) => symbol !== nextFrom) ?? nextFrom);
              }
            }} disabled={busy || swapAssets.length === 0}>
              {swapAssets.map((symbol) => <option key={symbol} value={symbol}>{symbol}</option>)}
            </select>
          </label>
          <label>
            To asset symbol
            <select value={swapTo} onChange={(event) => setSwapTo(event.target.value)} disabled={busy || swapAssets.length === 0}>
              {swapAssets.map((symbol) => <option key={symbol} value={symbol} disabled={symbol === swapFrom}>{symbol}</option>)}
            </select>
          </label>
          {isEvmWallet && <label>
              EVM router version
              <select value={swapVersion} onChange={(event) => setSwapVersion(event.target.value as "auto" | "v2" | "v3")}>
                <option value="auto">Auto · best configured quote</option>
                <option value="v2">V2</option>
                <option value="v3">V3</option>
              </select>
            </label>}
        </div>
        {isEvmWallet && <fieldset className="demo-fee-tier-fieldset" disabled={swapVersion === "v2"}>
          <legend>V3 pool fee tiers</legend>
          <div className="demo-fee-tier-options">
            {DEMO_V3_FEE_TIERS.map((tier) => (
              <label key={tier.value}>
                <input
                  type="checkbox"
                  checked={swapFeeTiers.includes(tier.value)}
                  onChange={(event) => setSwapFeeTiers((current) => event.target.checked
                    ? [...current, tier.value].sort((a, b) => a - b)
                    : current.filter((feeTier) => feeTier !== tier.value))}
                />
                {tier.label} <span>({tier.value})</span>
              </label>
            ))}
          </div>
          <p className="demo-help">These are pool fees, not slippage. Sepolia test USDT is configured for bridge testing and may not have a swap pool. Try ETH → USDC first; the selected fee tier must also have liquidity.</p>
        </fieldset>}
        {isSolanaWallet && <p className="demo-help">Solana {DEMO_SOLANA_CLUSTER}: {DEMO_SOLANA_CLUSTER === "mainnet" ? "Jupiter finds a Mainnet route automatically." : "Orca uses the configured Devnet SOL/devUSDC pool. The Circle Devnet USDC mint has no pool configured here."}</p>}
        <button className="demo-primary-button" type="button" onClick={() => void runSwap()} disabled={busy || !authSession.chain || (isEvmWallet && swapVersion !== "v2" && swapFeeTiers.length === 0)}>
          {busy ? "Preparing swap…" : `Swap ${swapFrom || "…"} to ${swapTo || "…"}`}
        </button>
        <pre className="demo-code">{isEvmWallet
          ? `const network = ${selectedEvmNetwork?.chainId ?? "selectedNetwork.chainId"};\nconst result = await cordy.swap("${amount || "1"}", network, "${swapFrom}", "${swapTo}", ${swapTolerance || "0"}, {\n  version: "${swapVersion}",\n  feeTiers: [${swapFeeTiers.join(", ")}],\n});`
          : isStellarWallet
            ? `const result = await cordy.swap("${amount || "1"}", "${swapFrom}", "${swapTo}", ${swapTolerance || "0"});`
            : isSolanaWallet
              ? `const result = await cordy.swap("${amount || "1"}", "${swapFrom}", "${swapTo}", ${swapTolerance || "0"});`
              : "// Connect a wallet to swap."}</pre>
        <p className="demo-help">{isEvmWallet
          ? "Each EVM network needs compatible routers, QuoterV2, fee tiers, token addresses, and liquidity. Auto picks the best configured V2/V3 quote."
          : isStellarWallet
            ? "Stellar asks Horizon for a strict-send path and matching trustlines. The selected tolerance sets the minimum destination amount. EVM router versions and V3 pool fees do not apply."
            : isSolanaWallet
              ? "The same tolerance argument controls slippage on both Solana routes. Mainnet swaps use Jupiter; Devnet swaps use Orca and require the configured pool tokens."
              : "Connect a wallet to see swap options for its network."}</p>
      </section>

      <section className="demo-api-card" hidden={activePage !== "transfer"}>
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.transfer()</p>
            <h2>Send a transfer</h2>
          </div>
          <span className="demo-tag">Wallet approval required</span>
        </div>
        <p className="demo-help">Choose an EVM network for the transfer; Cordy asks MetaMask to switch before sending. Other wallet families use their configured network. Choose an asset configured for the selected network and approve the transfer in your wallet.</p>
        <div className="demo-form-grid">
          {isEvmWallet && <label>
            EVM network
            <select
              value={selectedEvmNetwork?.chainId ?? ""}
              onChange={(event) => selectEvmNetwork(event.target.value)}
              disabled={busy || DEMO_EVM_NETWORKS.length === 0}
            >
              {DEMO_EVM_NETWORKS.map((network) => (
                <option key={network.chainId} value={network.chainId}>{network.name}</option>
              ))}
            </select>
          </label>}
          <label>
            Amount
            <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
          </label>
          <label>
            Asset symbol
            <select value={asset} onChange={(event) => setAsset(event.target.value)} disabled={busy || !authSession.chain}>
              <option value="">Default asset</option>
              {transferAssets.map((symbol) => <option key={symbol} value={symbol}>{symbol}</option>)}
            </select>
          </label>
          <label className="demo-recipient-field">
            Recipient address
            <input value={recipient} onChange={(event) => setRecipient(event.target.value)} placeholder="Paste recipient address" autoComplete="off" />
          </label>
        </div>
        <button className="demo-primary-button" type="button" onClick={() => void sendTransfer()} disabled={busy}>
          {busy ? "Working…" : "Send transfer"}
        </button>
        <pre className="demo-code">{isEvmWallet
          ? `const network = ${selectedEvmNetwork?.chainId ?? "selectedNetwork.chainId"};\nconst result = await cordy.transfer(${amount || '"1"'}, recipient, network${asset.trim() ? `, { asset: "${asset.trim()}" }` : ""});`
          : `const result = await cordy.transfer(${amount || '"1"'}, recipient${asset.trim() ? `, { asset: "${asset.trim()}" }` : ""});`}</pre>
      </section>

      <section className="demo-api-card" hidden={activePage !== "contracts"}>
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.contracts()</p>
            <h2>Call a smart contract</h2>
          </div>
          <span className="demo-tag">{contractNetwork === "stellar" ? "Stellar testnet" : contractNetwork === "evm" ? selectedEvmNetwork?.name ?? "EVM testnet" : `Solana ${DEMO_SOLANA_CLUSTER}`}</span>
        </div>
        <p className="demo-help">Choose the connected chain family. Cordy simulates read-only calls without submitting a transaction; write calls require approval in the connected wallet.</p>
        <div className="demo-button-row demo-contract-network-picker" role="group" aria-label="Contract network">
          {(["stellar", "evm", "solana"] as const).map((network) => (
            <button key={network} type="button" className={contractNetwork === network ? "demo-choice-active" : ""} onClick={() => setContractNetwork(network)}>
              {network === "stellar" ? "Stellar · Soroban" : network === "evm" ? "EVM" : "Solana"}
            </button>
          ))}
        </div>
        <div hidden={contractNetwork !== "stellar"}>
        <div className="demo-form-grid">
          <label className="demo-recipient-field">
            Contract ID
            <input value={contractId} onChange={(event) => setContractId(event.target.value)} placeholder="C… · deployed contract" autoComplete="off" />
          </label>
          <label>
            Contract method · Stellar token methods
            <select value={customContractMethod ? "custom" : contractMethod} onChange={(event) => selectContractMethod(event.target.value)}>
              <optgroup label="Standard token interface · SEP-41">
                {DEMO_USDC_METHODS.map((method) => <option key={method.name} value={method.name}>{method.signature}</option>)}
              </optgroup>
              <option value="custom">Custom contract method…</option>
            </select>
            {customContractMethod && (
              <input value={contractMethod} onChange={(event) => setContractMethod(event.target.value)} placeholder="method_name" autoComplete="off" />
            )}
          </label>
          <label className="demo-recipient-field">
            Arguments · typed JSON array
            <textarea value={effectiveContractArgs} onChange={(event) => setContractArgs(event.target.value)} spellCheck={false} />
          </label>
        </div>
        <p className="demo-help">These methods follow Stellar's standard token interface (SEP-41), which the selected USDC asset contract implements. A different contract may expose a different interface. The optional <code>role</code> labels explain each argument and are ignored by Cordy when encoding. Read methods can only be simulated; writes require wallet approval. Selecting a method fills its argument template; replace example addresses before invoking a write. The approve template uses testnet ledger {DEMO_TESTNET_APPROVAL_EXPIRY_LEDGER.toLocaleString()}; it must be greater than the current ledger when submitted. Burn methods permanently destroy tokens from the specified account. Amounts use the token's raw units. Types supported here: address, bool, i128, string, u32, and u64. <code>total_supply</code> is not part of the standard token interface.</p>
        <div className="demo-button-row">
          <button type="button" onClick={() => void runContractCall(true)} disabled={busy || !contractId.trim() || !contractMethod.trim()}>Simulate read-only</button>
          <button type="button" onClick={() => void runContractCall(false)} disabled={busy || !contractId.trim() || !contractMethod.trim() || selectedContractMethod?.readOnly === true}>
            {selectedContractMethod?.readOnly ? "Read-only method" : busy ? "Preparing contract call…" : "Invoke with wallet approval"}
          </button>
        </div>
        <pre className="demo-code">{`const result = await cordy.contracts({\n  contractId: "${contractId.trim() || "C…"}",\n  method: "${contractMethod.trim() || "balance"}",\n  args: ${effectiveContractArgs.trim() || "[]"},\n  readOnly: ${selectedContractMethod?.readOnly ?? true}, // false submits after wallet approval\n});\nconsole.log(result.status, result.returnValue, result.transactionHash);`}</pre>
        <p className="demo-help">No chain SDK import is needed in app code; Cordy encodes these typed arguments internally. This Contracts example currently uses the Stellar testnet RPC configured in <code>non_evm.json</code> and needs a deployed contract ID.</p>
        </div>

        <div hidden={contractNetwork !== "evm"}>
          <div className="demo-form-grid">
            <label>
              EVM network
              <select value={selectedEvmChainId} onChange={(event) => setSelectedEvmChainId(Number(event.target.value))}>
                {DEMO_EVM_NETWORKS.map((network) => <option key={network.chainId} value={network.chainId}>{network.name} · {network.chainId}</option>)}
              </select>
            </label>
            <label>
              Contract address
              <input value={evmContractAddress} onChange={(event) => setEvmContractAddress(event.target.value)} placeholder="0x…" autoComplete="off" />
            </label>
            <label>
              Contract method
              <select value={customEvmContractMethod ? "custom" : evmContractMethod} onChange={(event) => selectEvmContractMethod(event.target.value)}>
                <optgroup label="ERC-20 methods">
                  {DEMO_EVM_METHODS.map((method) => <option key={method.name} value={method.name}>{method.signature}</option>)}
                </optgroup>
                <option value="custom">Custom ABI method…</option>
              </select>
              {customEvmContractMethod && <input value={evmContractMethod} onChange={(event) => setEvmContractMethod(event.target.value)} placeholder="methodName" autoComplete="off" />}
            </label>
            <label className="demo-recipient-field">
              ABI · JSON array
              <textarea value={evmContractAbi} onChange={(event) => setEvmContractAbi(event.target.value)} spellCheck={false} />
            </label>
            <label className="demo-recipient-field">
              Arguments · JSON array
              <textarea value={effectiveEvmContractArgs} onChange={(event) => setEvmContractArgs(event.target.value)} spellCheck={false} placeholder='["0x..."]' />
            </label>
          </div>
          <p className="demo-help">This sample starts with the configured Sepolia USDT address and a read-only ERC-20 <code>balanceOf</code> ABI. EVM arguments use normal ABI values. For a write method, replace the address, ABI, method, and args with a test contract you control.</p>
          <div className="demo-button-row">
            <button type="button" onClick={() => void runContractCall(true)} disabled={busy || !evmContractAddress.trim() || !evmContractMethod.trim()}>Simulate read-only</button>
            <button type="button" onClick={() => void runContractCall(false)} disabled={busy || !evmContractAddress.trim() || !evmContractMethod.trim() || selectedEvmContractMethod?.readOnly === true}>{selectedEvmContractMethod?.readOnly ? "Read-only method" : busy ? "Preparing contract call…" : "Invoke with wallet approval"}</button>
          </div>
          <pre className="demo-code">{`const result = await cordy.contracts({\n  network: "evm",\n  chainId: ${selectedEvmChainId},\n  contractAddress: "${evmContractAddress.trim() || "0x…"}",\n  abi: ${evmContractAbi.trim() || "[]"},\n  method: "${evmContractMethod.trim() || "balanceOf"}",\n  args: ${effectiveEvmContractArgs.trim() || "[]"},\n  readOnly: true, // false requests wallet approval\n});`}</pre>
        </div>

        <div hidden={contractNetwork !== "solana"}>
          <div className="demo-form-grid">
            <label>
              Solana cluster
              <input value={DEMO_SOLANA_CLUSTER} readOnly />
            </label>
            <label>
              Program ID
              <input value={solanaProgramId} onChange={(event) => setSolanaProgramId(event.target.value)} placeholder="Program public key" autoComplete="off" />
            </label>
            <label>
              Instruction label
              <select value={customSolanaContractMethod ? "custom" : "system-transfer"} onChange={(event) => selectSolanaContractMethod(event.target.value)}>
                <option value="system-transfer">System Program · transfer 1 lamport to self</option>
                <option value="custom">Custom program instruction…</option>
              </select>
              {customSolanaContractMethod && <input value={solanaContractMethod} onChange={(event) => setSolanaContractMethod(event.target.value)} placeholder="instruction label" autoComplete="off" />}
            </label>
            <label>
              Instruction data · 0x hex
              <input value={solanaInstructionData} onChange={(event) => setSolanaInstructionData(event.target.value)} placeholder="0x…" autoComplete="off" />
            </label>
            <label className="demo-recipient-field">
              Accounts · ordered JSON array
              <textarea value={effectiveSolanaContractAccounts} onChange={(event) => setSolanaContractAccounts(event.target.value)} spellCheck={false} placeholder={'[{"address":"...","isSigner":true,"isWritable":true}]'} />
            </label>
          </div>
          <p className="demo-help">This starts with a System Program transfer of 1 lamport to the connected wallet itself, using the configured {DEMO_SOLANA_CLUSTER} cluster. The instruction data and account order are prefilled so you can simulate it immediately. A real program needs its own IDL to encode instructions.</p>
          <div className="demo-button-row">
            <button type="button" onClick={() => void runContractCall(true)} disabled={busy || !solanaProgramId.trim() || !solanaContractMethod.trim()}>Simulate read-only</button>
            <button type="button" onClick={() => void runContractCall(false)} disabled={busy || !solanaProgramId.trim() || !solanaContractMethod.trim()}>{busy ? "Preparing contract call…" : "Invoke with wallet approval"}</button>
          </div>
          <pre className="demo-code">{`const result = await cordy.contracts({\n  network: "solana",\n  programId: "${solanaProgramId.trim() || "…"}",\n  method: "${solanaContractMethod.trim() || "instruction_name"}",\n  instructionData: "${solanaInstructionData.trim() || "0x…"}",\n  accounts: ${effectiveSolanaContractAccounts.trim() || "[]"},\n  readOnly: true, // false requests wallet approval\n});`}</pre>
        </div>
      </section>

      <section className="demo-api-card" hidden={activePage !== "bridge"}>
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.bridge()</p>
            <h2>Bridge configured {selectedBridgeRoute?.internal.assetSymbol ?? "asset"}</h2>
          </div>
          <span className="demo-tag">{selectedBridgeRoute?.name ?? "No bridge route configured"}</span>
        </div>
        <p className="demo-help">Choose a configured route and source network. Cordy opens the EVM wallet modal automatically whenever the SDK needs an EVM connection. For Stellar/Solana → EVM, the bridge returns after the source burn; use burn recovery later to claim when Circle attestation is ready. The configured Mainnet route uses real USDC.</p>
        <div className="demo-form-grid">
          <label>
            Bridge route
            <select value={bridgeRouteId} onChange={(event) => setBridgeRouteId(event.target.value)}>
              {DEMO_BRIDGE_ROUTES.map((route) => (
                <option key={route.id} value={route.id}>{route.name}</option>
              ))}
            </select>
          </label>
          <label>
            {selectedBridgeRoute?.[bridgeFrom].assetSymbol ?? "Asset"} amount
            <input value={bridgeAmount} onChange={(event) => setBridgeAmount(event.target.value)} inputMode="decimal" />
          </label>
          <label>
            Bridge from
            <select value={bridgeFrom} onChange={(event) => setBridgeFrom(event.target.value === "internal" ? "internal" : "external")}>
              <option value="internal">{selectedBridgeRoute?.internal.networkName ?? "Internal"}</option>
              <option value="external">{selectedBridgeRoute?.external.networkName ?? "External"}</option>
            </select>
          </label>
        </div>
        <p className="demo-help">Recipient is taken from the connected wallet on {destinationNetwork?.networkName ?? "the destination network"}. EVM-to-EVM bridges use the same connected EVM account on both chains.</p>
        <button className="demo-primary-button" type="button" onClick={() => void runBridge()} disabled={busy || !selectedBridgeRoute}>
          {busy ? "Submitting bridge…" : `Bridge from ${selectedBridgeRoute?.[bridgeFrom].networkName ?? "…"}`}
        </button>
        <pre className="demo-code">{`const result = await cordy.bridge("${bridgeAmount || "10.5"}", "${bridgeFrom}", "${bridgeFrom === "internal" ? "external" : "internal"}", { routeId: "${bridgeRouteId}" });\nconsole.log(result);`}</pre>
        <p className="demo-help">{sourceMinimumAmount
          ? `This source requires more than ${sourceMinimumAmount} ${selectedBridgeRoute?.[bridgeFrom].assetSymbol}; the default amount is 10.5. `
          : "No minimum is configured for this source. "}Both directions need source-chain gas. Add or edit routes in bridge.json; the demo offers only routes configured there.</p>
      </section>

      <section className="demo-api-card" hidden={activePage !== "recovery"}>
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.burn_recovery()</p>
          <h2>Recover and claim a CCTP burn</h2>
          </div>
          <span className="demo-tag">{selectedRecoveryRoute?.id ?? "Choose a CCTP route"}</span>
        </div>
        <p className="demo-help">Paste the later <strong>Deposit For Burn</strong> transaction hash, not the earlier ERC-20 <strong>Approve</strong> hash. Cordy opens the EVM wallet modal automatically when recovery needs the recipient EVM connection. If Circle’s attestation is pending, retry with the same hash later. For EVM → Solana, connect the recipient Solana wallet; Phantom asks you to sign the claim and pay Solana gas.</p>
        <div className="demo-form-grid">
          <label>
            CCTP route
            <select value={recoveryRouteId} disabled={busy} onChange={(event) => setRecoveryRouteId(event.target.value)}>
              {DEMO_CCTP_ROUTES.map((route) => (
                <option key={route.id} value={route.id}>{route.id} · {route.name}</option>
              ))}
            </select>
          </label>
          <label>
            Deposit For Burn transaction hash
            <input value={recoveryBurnHash} onChange={(event) => setRecoveryBurnHash(event.target.value)} placeholder="0x… (not the Approve hash)" autoComplete="off" />
          </label>
        </div>
        <button className="demo-primary-button" type="button" onClick={() => void recoverBurn()} disabled={busy || !selectedRecoveryRoute || !recoveryBurnHash.trim()}>
            {busy ? "Recovering and claiming…" : "Recover and claim"}
        </button>
        <pre className="demo-code">{`const result = await cordy.burn_recovery({\n  burnTransactionHash,\n  routeId: "${selectedRecoveryRoute?.id ?? "route-id"}",\n});\n// Verifies the connected destination wallet, restores the record, and handles claiming.`}</pre>
      </section>

      <section className="demo-api-card" hidden={activePage !== "history"}>
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.tx_history()</p>
            <h2>EVM, Stellar, &amp; Solana transaction history</h2>
          </div>
          <span className="demo-tag">Pulsar + Stellar stores</span>
        </div>
        <p className="demo-help">View or clear locally saved transaction history. EVM and Solana transfers, swaps, and bridges are tracked by Pulsar, while Stellar transactions come from the Stellar store.</p>
        <div className="demo-button-row">
          <button type="button" onClick={() => setResult({ title: "EVM & Solana transaction history", data: cordy.tx_history() })} disabled={busy}>
            Read TX history
          </button>
          <button type="button" onClick={() => { cordy.tx_clearHistory(); setResult({ title: "EVM & Solana transaction history", data: { cleared: true, entries: cordy.tx_history() } }); }} disabled={busy}>
            Clear TX history
          </button>
        </div>
        <pre className="demo-code">{`const history = cordy.tx_history();\ncordy.tx_clearHistory();`}</pre>
      </section>

      <section className="demo-api-card" hidden={activePage !== "vault"}>
        <div className="demo-section-heading">
          <div>
            <p className="demo-eyebrow">cordy.fetch_bridge_vault()</p>
            <h2>LocalStorage recovery vault</h2>
          </div>
          <button type="button" className="demo-text-button" onClick={() => void refreshRecoveryVault()} disabled={recoveryVaultLoading}>
            {recoveryVaultLoading ? "Reading…" : "Refresh"}
          </button>
        </div>
        <p className="demo-help">The vault is automatically scoped to your active connected Cordy wallet. Cordy stores a non-exportable encryption key in this browser's IndexedDB, so bridge, recovery, and refresh do not ask for a separate message signature. This local key is not an authorization boundary against scripts running on this site. Clearing this site's browser data removes the recovery copy, not the on-chain burns.</p>
        {recoveryVaultError && <p className="demo-help" role="alert">{recoveryVaultError}</p>}
        {!recoveryVaultError && !recoveryVaultLoading && recoveryRecords.length === 0 && <p className="demo-help">No local CCTP recovery records found.</p>}
        {recoveryRecords.length > 0 && (
          <>
            <div className="demo-button-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
              {recoveryRecords.map((record) => (
                <div
                  key={record.burnTransactionHash}
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.75rem",
                    padding: "0.75rem 0.9rem",
                    border: "1px solid rgba(220, 210, 255, 0.12)",
                    borderRadius: "0.7rem",
                    background: "#0b0b10",
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                      {record.amount} {record.asset} · {record.fromNetwork} → {record.toNetwork}
                    </div>
                    <div className="demo-help" style={{ margin: "0.2rem 0 0", fontSize: "0.75rem", wordBreak: "break-all" }}>
                      {record.status} · {record.routeId} · {record.burnTransactionHash}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="demo-primary-button"
                    style={{ marginTop: 0 }}
                    disabled={busy}
                    onClick={() => void recoverBurn(record.burnTransactionHash, record.routeId)}
                  >
                    {busy ? "Recovering…" : (record.status as string) === "ready_to_mint" ? "Claim now" : "Recover & claim"}
                  </button>
                </div>
              ))}
            </div>
            <pre className="demo-code">{JSON.stringify(recoveryRecords, null, 2)}</pre>
          </>
        )}
      </section>
        </div>
      </div>

      <aside className="demo-output-panel" aria-live="polite">
        <div className="demo-output-header">
          <div>
            <p className="demo-eyebrow">OUTPUT / RESULT</p>
            <span>Persistent console</span>
          </div>
          {result && <button type="button" className="demo-text-button" onClick={() => setResult(null)}>Clear</button>}
        </div>
        {busy && <div className="demo-output-running"><span /> Running {activePageInfo.api}</div>}
        {result ? (
          <div className="demo-output-result">
            <h2>{result.title}</h2>
            <pre className="demo-code">{stringifyResult(result.data)}</pre>
          </div>
        ) : (
          <div className="demo-output-empty">
            <span className="demo-output-glyph">›_</span>
            <strong>Waiting for a call</strong>
            <p>Choose a function on the left and run it. Results will stay here while you move between pages.</p>
          </div>
        )}
        <div className="demo-output-footer">
          <span className={authSession.authenticated ? "demo-status-dot demo-status-dot-on" : "demo-status-dot"} />
          <span>{authSession.chain ? `${authSession.chain} wallet connected` : "Wallet not connected"}</span>
        </div>
      </aside>
      <BridgeEvmWalletModal />
    </main>
  );
}
