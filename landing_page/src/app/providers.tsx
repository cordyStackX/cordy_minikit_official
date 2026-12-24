"use client";

import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  ProvidersClientWrapper,
  type CordyBridgeFileConfig,
  type CordyEvmConfig,
  type CordyNonEvmConfig,
  type CordyWalletConfig,
} from "@cordystackx/cordy_minikit";

const walletConfig: CordyWalletConfig = {
  walletConnectProjectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID,
  stellarWalletConnectProjectId: process.env.NEXT_PUBLIC_STELLAR_WALLETCONNECT_PROJECT_ID,
  walletTheme: "theme-1",
};

export type RecoveryEnvironment = "testnet" | "mainnet";
const RecoveryEnvironmentContext = createContext<{
  environment: RecoveryEnvironment;
  setEnvironment: (environment: RecoveryEnvironment) => void;
} | null>(null);

export function useRecoveryEnvironment() {
  const context = useContext(RecoveryEnvironmentContext);
  if (!context) throw new Error("useRecoveryEnvironment must be used inside Providers.");
  return context;
}

const evmConfig: CordyEvmConfig = {
  networks: [
    {
      chainId: 11155111,
      name: "Ethereum Sepolia",
      nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
      rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
      blockExplorerUrl: "https://sepolia.etherscan.io/",
    },
    {
      chainId: 84532,
      name: "Base Sepolia",
      nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
      rpcUrl: "https://sepolia.base.org",
      blockExplorerUrl: "https://sepolia.basescan.org/",
    },
    {
      chainId: 1,
      name: "Ethereum Mainnet",
      nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
      rpcUrl: "https://ethereum-rpc.publicnode.com",
      blockExplorerUrl: "https://etherscan.io/",
    },
    {
      chainId: 8453,
      name: "Base Mainnet",
      nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
      rpcUrl: "https://mainnet.base.org",
      blockExplorerUrl: "https://basescan.org/",
    },
  ],
  evm: {
    "11155111": [{ symbol: "USDC", contractAddress: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238", decimals: 6 }],
    "84532": [{ symbol: "USDC", contractAddress: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", decimals: 6 }],
    "1": [{ symbol: "USDC", contractAddress: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 }],
    "8453": [{ symbol: "USDC", contractAddress: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 }],
  },
};

const testnetNonEvmConfig: CordyNonEvmConfig = {
  stellarNetwork: {
    horizonUrl: "https://horizon-testnet.stellar.org/",
    sorobanRpcUrl: "https://soroban-testnet.stellar.org",
    networkPassphrase: "Test SDF Network ; September 2015",
  },
  stellar: [
    { symbol: "USDC", type: "credit", code: "USDC", issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" },
  ],
  solanaNetwork: { cluster: "devnet", rpcUrl: "https://api.devnet.solana.com" },
  solana: [
    { symbol: "SOL", type: "native", decimals: 9, cluster: "devnet" },
    { symbol: "USDC", type: "spl", mint: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU", decimals: 6, cluster: "devnet" },
  ],
};

const mainnetNonEvmConfig: CordyNonEvmConfig = {
  stellarNetwork: {
    horizonUrl: "https://horizon.stellar.org/",
    sorobanRpcUrl: "https://soroban-rpc.mainnet.stellar.org",
    networkPassphrase: "Public Global Stellar Network ; September 2015",
  },
  stellar: [
    { symbol: "USDC", type: "credit", code: "USDC", issuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN" },
  ],
  solanaNetwork: { cluster: "mainnet", rpcUrl: "https://solana-rpc.publicnode.com" },
  solana: [
    { symbol: "SOL", type: "native", decimals: 9, cluster: "mainnet" },
    { symbol: "USDC", type: "spl", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", decimals: 6, cluster: "mainnet" },
  ],
};

const bridgeConfig: CordyBridgeFileConfig = {
  routes: [
    {
      id: "sepolia-base-sepolia-usdc",
      name: "Ethereum Sepolia ↔ Base Sepolia · USDC",
      protocol: "cctp",
      resourceId: "cctp-sepolia-base-sepolia",
      internal: {
        networkType: "evm",
        networkName: "Ethereum Sepolia",
        chainId: 11155111,
        domain: 0,
        assetSymbol: "USDC",
        tokenAddress: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
        tokenMessenger: "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
        messageTransmitter: "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275",
      },
      external: {
        networkType: "evm",
        networkName: "Base Sepolia",
        chainId: 84532,
        domain: 6,
        assetSymbol: "USDC",
        tokenAddress: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
        tokenMessenger: "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
        messageTransmitter: "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275",
      },
    },
    {
      id: "ethereum-base-mainnet-usdc",
      name: "Ethereum Mainnet ↔ Base Mainnet · USDC",
      protocol: "cctp",
      resourceId: "cctp-ethereum-base-mainnet",
      internal: {
        networkType: "evm",
        networkName: "Ethereum Mainnet",
        chainId: 1,
        domain: 0,
        assetSymbol: "USDC",
        tokenAddress: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
        tokenMessenger: "0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d",
        messageTransmitter: "0x81D40F21F12A8F0E3252Bccb954D722d4c464B64",
      },
      external: {
        networkType: "evm",
        networkName: "Base Mainnet",
        chainId: 8453,
        domain: 6,
        assetSymbol: "USDC",
        tokenAddress: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        tokenMessenger: "0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d",
        messageTransmitter: "0x81D40F21F12A8F0E3252Bccb954D722d4c464B64",
      },
    },
    {
      id: "solana-devnet-sepolia-usdc",
      name: "Solana Devnet ↔ Ethereum Sepolia · USDC",
      protocol: "cctp",
      resourceId: "cctp-solana-devnet-sepolia",
      internal: {
        networkType: "solana",
        cluster: "devnet",
        networkName: "Solana Devnet",
        domain: 5,
        assetSymbol: "USDC",
        tokenAddress: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
        tokenMessengerMinter: "CCTPV2vPZJS2u2BBsUoscuikbYjnpFmbFsvVuJdgUMQe",
        messageTransmitter: "CCTPV2Sm4AdWt5296sk4P66VBZ7bEhcARwFaaS9YPbeC",
      },
      external: {
        networkType: "evm",
        networkName: "Ethereum Sepolia",
        chainId: 11155111,
        domain: 0,
        assetSymbol: "USDC",
        tokenMessenger: "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
        messageTransmitter: "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275",
        tokenAddress: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
      },
    },
    {
      id: "stellar-testnet-sepolia-usdc",
      name: "Stellar Testnet ↔ Ethereum Sepolia · USDC",
      protocol: "cctp",
      resourceId: "cctp-stellar-sepolia",
      internal: {
        networkType: "stellar",
        networkName: "Stellar Testnet",
        domain: 27,
        assetSymbol: "USDC",
        tokenAddress: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
        tokenMessengerMinter: "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP",
        messageTransmitter: "CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY",
        cctpForwarder: "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ",
        tokenIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
      },
      external: {
        networkType: "evm",
        networkName: "Ethereum Sepolia",
        chainId: 11155111,
        domain: 0,
        assetSymbol: "USDC",
        tokenMessenger: "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
        messageTransmitter: "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275",
        tokenAddress: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
      },
    },
    {
      id: "solana-mainnet-ethereum-mainnet-usdc",
      name: "Solana Mainnet ↔ Ethereum Mainnet · USDC",
      protocol: "cctp",
      resourceId: "cctp-solana-mainnet-ethereum",
      internal: {
        networkType: "solana",
        cluster: "mainnet",
        networkName: "Solana Mainnet",
        domain: 5,
        assetSymbol: "USDC",
        tokenAddress: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
        tokenMessengerMinter: "CCTPV2vPZJS2u2BBsUoscuikbYjnpFmbFsvVuJdgUMQe",
        messageTransmitter: "CCTPV2Sm4AdWt5296sk4P66VBZ7bEhcARwFaaS9YPbeC",
      },
      external: {
        networkType: "evm",
        networkName: "Ethereum Mainnet",
        chainId: 1,
        domain: 0,
        assetSymbol: "USDC",
        tokenMessenger: "0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d",
        messageTransmitter: "0x81D40F21F12A8F0E3252Bccb954D722d4c464B64",
        tokenAddress: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      },
    },
    {
      id: "stellar-mainnet-ethereum-mainnet-usdc",
      name: "Stellar Mainnet ↔ Ethereum Mainnet · USDC",
      protocol: "cctp",
      resourceId: "cctp-stellar-mainnet-ethereum",
      internal: {
        networkType: "stellar",
        networkName: "Stellar Mainnet",
        domain: 27,
        assetSymbol: "USDC",
        tokenAddress: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
        tokenMessengerMinter: "CAE2G5Z77UP7GYPYGFOWFGW7C7J6I4YP2AFGSADRKQY62SYUFLPNFTXL",
        messageTransmitter: "CACMENFFJPJMSDAJQLX4R7K3SFZIW2LJSE3R2UMLGSWHFHS353FVXAZV",
        cctpForwarder: "CBZL2IH7F6BIDAA3WBNXYKIXSATJGMSW7K5P5MJ6STX5RXN47TZJDF5T",
        tokenIssuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
      },
      external: {
        networkType: "evm",
        networkName: "Ethereum Mainnet",
        chainId: 1,
        domain: 0,
        assetSymbol: "USDC",
        tokenMessenger: "0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d",
        messageTransmitter: "0x81D40F21F12A8F0E3252Bccb954D722d4c464B64",
        tokenAddress: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      },
    },
  ],
};

export default function Providers({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [environment, setEnvironment] = useState<RecoveryEnvironment>("testnet");
  const activeEvmConfig = useMemo<CordyEvmConfig>(() => {
    const preferredChainIds = environment === "mainnet" ? new Set([1, 8453]) : new Set([11155111, 84532]);
    const networks = evmConfig.networks ?? [];
    return {
      ...evmConfig,
      // The first configured chain is Wagmi's default for a new connection.
      // Keep the selected recovery environment first so wallets start on the
      // expected network and the balance panel reads the matching USDC asset.
      networks: [
        ...networks.filter((network) => preferredChainIds.has(network.chainId)),
        ...networks.filter((network) => !preferredChainIds.has(network.chainId)),
      ],
    };
  }, [environment]);
  useEffect(() => setMounted(true), []);

  if (!mounted) return <div className="recovery-provider-placeholder" aria-live="polite">Preparing wallet connections…</div>;

  return (
    <RecoveryEnvironmentContext.Provider value={{ environment, setEnvironment }}>
      <ProvidersClientWrapper config={walletConfig} evm={activeEvmConfig} nonEvm={environment === "mainnet" ? mainnetNonEvmConfig : testnetNonEvmConfig} bridge={bridgeConfig}>
        {children}
      </ProvidersClientWrapper>
    </RecoveryEnvironmentContext.Provider>
  );
}
