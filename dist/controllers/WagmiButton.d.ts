import React from "react";
export default function WalletButton({ onStatusChange, onBeforeConnect, connectorGroup, searchTerm, disabled, hideCoinbaseWallet, }: {
    onStatusChange?: (status: {
        isPending: boolean;
        error?: string;
    }) => void;
    onBeforeConnect?: () => void | Promise<void>;
    connectorGroup?: "all" | "browser" | "walletconnect";
    searchTerm?: string;
    disabled?: boolean;
    hideCoinbaseWallet?: boolean;
}): React.JSX.Element;
//# sourceMappingURL=WagmiButton.d.ts.map