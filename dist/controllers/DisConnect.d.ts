export declare function disconnectAllWallets(): Promise<boolean>;
export default function useDisconnectWallets(): {
    disconnectEVM: (closeAfter?: boolean) => Promise<boolean>;
    disconnectStellar: (closeAfter?: boolean) => Promise<boolean>;
    disconnectAll: (closeAfter?: boolean) => Promise<boolean>;
};
//# sourceMappingURL=DisConnect.d.ts.map