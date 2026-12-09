import type { Wallet } from "@wallet-standard/base";
export default function SolanaWalletButton({ wallet, disabled, onStatusChange }: {
    wallet: Wallet;
    disabled?: boolean;
    onStatusChange?: (status: {
        isPending: boolean;
        error?: string;
    }) => void;
}): import("react").JSX.Element;
//# sourceMappingURL=SolanaWalletButton.d.ts.map