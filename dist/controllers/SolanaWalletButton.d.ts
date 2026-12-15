import type { Wallet } from "@wallet-standard/base";
export default function SolanaWalletButton({ wallet, disabled, onStatusChange, onBeforeConnect }: {
    wallet: Wallet;
    disabled?: boolean;
    onStatusChange?: (status: {
        isPending: boolean;
        error?: string;
    }) => void;
    onBeforeConnect?: () => void | Promise<void>;
}): import("react").JSX.Element;
//# sourceMappingURL=SolanaWalletButton.d.ts.map