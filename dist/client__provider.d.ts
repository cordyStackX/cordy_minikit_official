import { ReactNode } from 'react';
import { type CordyConfigInput } from './client/transfer';
export default function ProvidersClientWrapper({ children, assets, config, evm, nonEvm, non_evm, wallets, walletTheme, postQuantum, bridge, consPath, }: CordyConfigInput & {
    children: ReactNode;
    consPath?: string;
}): import("react").JSX.Element;
//# sourceMappingURL=client__provider.d.ts.map