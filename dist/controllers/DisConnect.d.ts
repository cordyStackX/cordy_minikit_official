export default function useDisconnectWallets(): {
    disconnectEVM: () => Promise<boolean>;
    disconnectStellar: () => Promise<boolean>;
    disconnectAll: (closeAfter?: boolean) => Promise<boolean>;
};
//# sourceMappingURL=DisConnect.d.ts.map