export default function StellarWalletButton({ onConnect, onStatusChange, onBeforeConnect, disabled, }: {
    onConnect?: (address: string) => void;
    onBeforeConnect?: () => void | Promise<void>;
    disabled?: boolean;
    onStatusChange?: (status: {
        isPending: boolean;
        error?: string;
        address?: string;
        network?: string;
    }) => void;
}): import("react").JSX.Element;
//# sourceMappingURL=StellarButton.d.ts.map