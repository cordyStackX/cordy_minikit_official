export default function StellarWalletButton({ onConnect, onStatusChange, onBeforeConnect, isLastUsed, disabled, }: {
    onConnect?: (address: string) => void;
    onBeforeConnect?: () => void | Promise<void>;
    isLastUsed?: boolean;
    disabled?: boolean;
    onStatusChange?: (status: {
        isPending: boolean;
        error?: string;
        address?: string;
        network?: string;
    }) => void;
}): import("react").JSX.Element;
//# sourceMappingURL=StellarButton.d.ts.map