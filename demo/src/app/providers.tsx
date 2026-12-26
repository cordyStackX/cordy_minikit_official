"use client";

import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  ProvidersClientWrapper,
  type CordyBridgeFileConfig,
  type CordyEvmConfig,
  type CordyNonEvmConfig,
  type CordyWalletConfig,
} from "@cordystackx/cordy_minikit";
import config from "@/config/config.json";
import evm from "@/config/evm.json";
import nonEvm from "@/config/non_evm.json";
import bridge from "@/config/bridge.json";

const queryClient = new QueryClient();

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ProvidersClientWrapper
        config={config as CordyWalletConfig}
        evm={evm as CordyEvmConfig}
        nonEvm={nonEvm as CordyNonEvmConfig}
        bridge={bridge as CordyBridgeFileConfig}
        wallets={{ solana: true, evm: true, stellar: true }}
        postQuantum={true}
      >
        {children}
      </ProvidersClientWrapper>
    </QueryClientProvider>
  );
}
