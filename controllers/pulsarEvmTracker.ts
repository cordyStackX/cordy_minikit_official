import { evmTracker } from "@tuwaio/pulsar-evm";
import type { Hex } from "viem";
import { getActiveWagmiConfig } from "../config/walletConfig";
import { recordEvmTxInPulsarHistory } from "./pulsarTxHistory";

export type PulsarEvmTrackedResult = {
  hash: string;
  status: "success" | "reverted";
};

/** Track an already-submitted EVM transaction hash using @tuwaio/pulsar-evm's standalone evmTracker. */
export function trackEvmTransactionWithPulsar({
  hash,
  chainId,
  label = "EVM transaction",
  receiptAttempts,
}: {
  hash: string;
  chainId: number;
  label?: string;
  receiptAttempts?: number;
}): Promise<PulsarEvmTrackedResult> {
  const config = getActiveWagmiConfig();
  recordEvmTxInPulsarHistory({ hash, chainId, title: label });
  return new Promise((resolve, reject) => {
    let settled = false;
    const finishResolve = (result: PulsarEvmTrackedResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const finishReject = (error: unknown) => {
      if (settled) return;
      settled = true;
      reject(error instanceof Error ? error : new Error(String(error ?? `${label} failed.`)));
    };

    void evmTracker({
      tx: { txKey: hash as Hex, chainId },
      config,
      ...(receiptAttempts === undefined ? {} : { receiptAttempts }),
      onTxDetailsFetched: () => {},
      onSuccess: async (_txDetails, receipt) => {
        finishResolve({
          hash: receipt.transactionHash,
          status: receipt.status,
        });
      },
      onReplaced: (replacement) => {
        if (replacement.reason !== "repriced") {
          finishReject(new Error(`${label} was cancelled in the wallet.`));
          return;
        }
        finishResolve({
          hash: replacement.transaction.hash,
          status: replacement.transactionReceipt.status,
        });
      },
      onFailure: (error) => {
        finishReject(error ?? new Error(`${label} could not be confirmed.`));
      },
    }).catch(finishReject);
  });
}
