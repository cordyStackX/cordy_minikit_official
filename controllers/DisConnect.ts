"use client";                                                                                                                                                                                                              
import { useDisconnect } from "wagmi";                                                                             
import { useWalletModal, useStellarWallet } from "../wagmi__providers";
import { requestConsDisconnect } from "../client/consRuntime";
                                                                                                                    
const ACTIVE_WALLET_SESSION_KEY = "***";                                                                           
const STELLAR_WALLET_SOURCE_KEY = "cordy_minikit_stellar_wallet_source";
const STELLAR_WALLET_STORAGE_KEY = "cordy_minikit_stellar_wallet";
const SOLANA_WALLET_STORAGE_KEY = "cordy_minikit_solana_wallet";
                                                                                                                    
export default function useDisconnectWallets() {                                                                   
  const { disconnectAsync } = useDisconnect();                                                                     
  const { closeModal, consSession, consSessionEnabled, consPath } = useWalletModal();
  const { clearStellarWallet } = useStellarWallet();                                                               
                                                                                                                    
  const clearSession = () => {                                                                                     
    if (typeof window !== "undefined") {                                                                           
      window.localStorage.removeItem(ACTIVE_WALLET_SESSION_KEY);                                                   
    }                                                                                                              
  };                                                                                                               
                                                                                                                    
  const disconnectEVM = async (): Promise<boolean> => {                                                            
    try {                                                                                                          
      if (consSession || consSessionEnabled) await requestConsDisconnect(consPath);
      await disconnectAsync();                                                                                     
      clearSession();                                                                                              
      closeModal();                                                                                                
      return true;                                                                                                 
    } catch (err) {                                                                                                
      console.error("Failed to disconnect EVM wallet:", err);                                                      
      return false;                                                                                                
    }                                                                                                              
  };                                                                                                               
                                                                                                                    
  const disconnectStellar = async (): Promise<boolean> => {                                                        
    try {                                                                                                          
      if (consSession || consSessionEnabled) await requestConsDisconnect(consPath);
      const { disconnectPairedStellarMobileWallet } = await import("./useMobileWalletPairing");
      await disconnectPairedStellarMobileWallet();
      clearStellarWallet();                                                                                        
      clearSession();                                                                                              
      closeModal();                                                                                                
      return true;                                                                                                 
    } catch (err) {                                                                                                
      console.error("Failed to disconnect Stellar wallet:", err);                                                  
      return false;                                                                                                
    }                                                                                                              
  };                                                                                                               
                                                                                                                    
  const disconnectAll = async (closeAfter = true): Promise<boolean> => {
    let disconnected = true;
    try {                                                                                                          
      if ((consSession || consSessionEnabled) && !(await requestConsDisconnect(consPath))) disconnected = false;
      const { disconnect } = await import("wagmi/actions");
      const { getActiveWagmiConfig } = await import("../config/walletConfig");
      const config = getActiveWagmiConfig();
      for (const connection of Array.from(config.state.connections.values())) {
        try {
          await disconnect(config, { connector: connection.connector });
        } catch {
          disconnected = false;
        }
      }
      if (typeof window !== "undefined" && window.localStorage.getItem(STELLAR_WALLET_SOURCE_KEY) === "extension") {
        try {
          const { disconnect: disconnectVarial } = await import("@stellar/varial-sdk");
          const result = await disconnectVarial();
          if (result.error) disconnected = false;
        } catch {
          disconnected = false;
        }
      }
      const { disconnectPairedStellarMobileWallet } = await import("./useMobileWalletPairing");
      try {
        await disconnectPairedStellarMobileWallet();
      } catch {
        disconnected = false;
      }
      const { disconnectActiveSolanaWallet } = await import("./useSolanaWalletController");
      try {
        await disconnectActiveSolanaWallet();
      } catch {
        disconnected = false;
      }
      clearStellarWallet();                                                                                        
      clearSession();                                                                                              
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(STELLAR_WALLET_STORAGE_KEY);
        window.localStorage.removeItem(STELLAR_WALLET_SOURCE_KEY);
        window.localStorage.removeItem(SOLANA_WALLET_STORAGE_KEY);
        window.dispatchEvent(new Event("cordy:disconnect-stellar-wallet"));
        window.dispatchEvent(new Event("cordy:disconnect-solana-wallet"));
      }
      if (closeAfter) closeModal();
      return disconnected;
    } catch (err) {                                                                                                
      console.error("Failed to disconnect wallets:", err);                                                         
      return false;                                                                                                
    }                                                                                                              
  };                                                                                                               
                                                                                                                    
  return {                                                                                                         
    disconnectEVM,                                                                                                 
    disconnectStellar,                                                                                             
    disconnectAll,                                                                                                 
  };                                                                                                               
}
