export default function StellarWalletButton({ onConnect, onStatusChange, disabled, }: {
    onConnect?: (address: string) => void;
    disabled?: boolean;
    onStatusChange?: (status: {
        isPending: boolean;
        error?: string;
        address?: string;
        network?: string;
    }) => void;
}): import("react").JSX.Element;
//# sourceMappingURL=StellarButton.d.ts.map