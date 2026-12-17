import type { CordyBridgeVaultRecord } from "./bridgeVaultTypes";
/** Ask the source wallet to unlock the recovery key before a bridge burn begins. */
export declare function cordy_prepareBridgeVault(walletAddress: string): Promise<void>;
/** Fetch encrypted CCTP recoveries for the active wallet. New vaults do not require a message signature. */
export declare function cordy_fetch_bridge_vault(): Promise<CordyBridgeVaultRecord[]>;
/** Fetch encrypted CCTP recoveries for a specific wallet address. */
export declare function cordy_fetchBridgeVaultRecords(walletAddress: string): Promise<CordyBridgeVaultRecord[]>;
export declare function cordy_storeBridgeVaultRecord(record: CordyBridgeVaultRecord): Promise<void>;
export declare function cordy_removeBridgeVaultRecord(burnTransactionHash: string): Promise<void>;
/** Internal hash lookup; decryption still requires the source wallet signature. */
export declare function cordy_findBridgeVaultRecord(burnTransactionHash: string): Promise<CordyBridgeVaultRecord | undefined>;
//# sourceMappingURL=bridgeVaultApi.d.ts.map