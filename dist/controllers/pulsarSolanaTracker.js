import { solanaTrackerForStore } from "@tuwaio/pulsar-solana";
import { getCordyPulsarStore, recordSolanaTxInPulsarHistory } from "./pulsarTxHistory";
/** Track an already-submitted Solana transaction signature using @tuwaio/pulsar-solana. */
export function trackSolanaTransactionWithPulsar({ signature, rpcUrl, cluster, label = "Solana transaction", }) {
    const tx = recordSolanaTxInPulsarHistory({ signature, cluster, title: label });
    if (!tx)
        return Promise.resolve({ signature });
    const store = getCordyPulsarStore();
    const state = store.getState();
    return new Promise((resolve, reject) => {
        let settled = false;
        const finishResolve = () => {
            if (settled)
                return;
            settled = true;
            resolve({ signature });
        };
        const finishReject = (error) => {
            if (settled)
                return;
            settled = true;
            reject(error instanceof Error ? error : new Error(String(error ?? `${label} failed.`)));
        };
        void solanaTrackerForStore({
            tx,
            rpcUrl,
            updateTxParams: state.updateTxParams,
            removeTxFromPool: state.removeTxFromPool,
            transactionsPool: state.transactionsPool,
            isTxTracked: state.isTxTracked,
            onSuccess: async () => {
                finishResolve();
            },
            onError: async (error, failedTransaction) => {
                const message = failedTransaction?.error?.message
                    ?? (error instanceof Error ? error.message : typeof error === "string" ? error : `${label} failed on Solana.`);
                finishReject(new Error(message));
            },
        }).catch(finishReject);
    });
}
