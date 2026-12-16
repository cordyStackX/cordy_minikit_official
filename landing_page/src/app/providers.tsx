"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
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

const evmConfig: CordyEvmConfig = {
  networks: [{
    chainId: 11155111,
    name: "Ethereum Sepolia",
    nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
    rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
    blockExplorerUrl: "https://sepolia.etherscan.io/",
  }],
  evm: {
    "11155111": [{ symbol: "USDC", contractAddress: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238", decimals: 6 }],
  },
};

const nonEvmConfig: CordyNonEvmConfig = {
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

const bridgeConfig: CordyBridgeFileConfig = {
  routes: [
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
  ],
};

export default function Providers({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) return <div className="recovery-provider-placeholder" aria-live="polite">Preparing wallet connections…</div>;

  return (
    <ProvidersClientWrapper config={walletConfig} evm={evmConfig} nonEvm={nonEvmConfig} bridge={bridgeConfig}>
      {children}
    </ProvidersClientWrapper>
  );
}
