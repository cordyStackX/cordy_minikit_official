"use client";
import { jsx as _jsx } from "react/jsx-runtime";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProvidersClientWrapper, } from "@cordystackx/cordy_minikit";
import config from "@/config/config.json";
import evm from "@/config/evm.json";
import nonEvm from "@/config/non_evm.json";
import bridge from "@/config/bridge.json";
const queryClient = new QueryClient();
export default function Providers({ children }) {
    return (_jsx(QueryClientProvider, { client: queryClient, children: _jsx(ProvidersClientWrapper, { config: config, evm: evm, nonEvm: nonEvm, bridge: bridge, children: children }) }));
}
