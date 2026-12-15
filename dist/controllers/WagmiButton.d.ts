import React from "react";
export default function WalletButton({ onStatusChange, onBeforeConnect, connectorGroup, disabled, }: {
    onStatusChange?: (status: {
        isPending: boolean;
        error?: string;
    }) => void;
    onBeforeConnect?: () => void | Promise<void>;
    connectorGroup?: "all" | "browser" | "walletconnect";
    disabled?: boolean;
}): React.JSX.Element;
//# sourceMappingURL=WagmiButton.d.ts.map