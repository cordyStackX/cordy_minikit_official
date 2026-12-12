import React from "react";
export default function WalletButton({ onStatusChange, onBeforeConnect, connectorGroup, }: {
    onStatusChange?: (status: {
        isPending: boolean;
        error?: string;
    }) => void;
    onBeforeConnect?: () => void;
    connectorGroup?: "all" | "browser" | "walletconnect";
}): React.JSX.Element;
//# sourceMappingURL=WagmiButton.d.ts.map