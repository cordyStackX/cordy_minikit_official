import { configureCordyAssets, cordy_balance, cordy_bridge, cordy_burn_recovery, cordy_contracts, cordy_swap, cordy_transfer } from "./transfer";
import { cordy_fetch_bridge_vault } from "./bridgeVaultApi";
import { clearCordyTxHistory, getCordyTxHistory } from "../controllers/pulsarTxHistory";
export type ConsVerifyResult = {
    success: boolean;
    authenticated: boolean;
    address?: string;
    chain?: "evm" | "stellar" | "solana";
    chainId?: number | string;
    provider?: "google";
    network?: string;
    subject?: string;
    email?: string;
    name?: string;
    message?: string;
};
export type ConsSessionResult = {
    loading: boolean;
    authenticated: boolean;
    address?: string;
    chain?: "evm" | "stellar" | "solana";
    chainId?: number | string;
    provider?: "google";
    network?: string;
    subject?: string;
    email?: string;
    name?: string;
};
export type ConsDisconnectResult = {
    success: boolean;
    walletDisconnected: boolean;
    error?: string;
};
export declare function cons_verify(chainId?: number | string): Promise<ConsVerifyResult>;
export declare function cons_disconnect(): Promise<ConsDisconnectResult>;
export declare const cordy: {
    configure: typeof configureCordyAssets;
    cons_verify: typeof cons_verify;
    cons_disconnect: typeof cons_disconnect;
    balance: typeof cordy_balance;
    transfer: typeof cordy_transfer;
    contracts: typeof cordy_contracts;
    swap: typeof cordy_swap;
    bridge: typeof cordy_bridge;
    burn_recovery: typeof cordy_burn_recovery;
    fetch_bridge_vault: typeof cordy_fetch_bridge_vault;
    tx_history: typeof getCordyTxHistory;
    tx_clearHistory: typeof clearCordyTxHistory;
};
//# sourceMappingURL=cons.d.ts.map