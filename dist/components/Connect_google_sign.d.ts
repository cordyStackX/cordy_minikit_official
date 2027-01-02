type GoogleCredentialResponse = {
    credential?: string;
};
type GoogleIdentity = {
    accounts: {
        id: {
            initialize(options: {
                client_id: string;
                nonce: string;
                callback: (response: GoogleCredentialResponse) => void;
            }): void;
            renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
            cancel(): void;
            disableAutoSelect(): void;
        };
    };
};
declare global {
    interface Window {
        google?: GoogleIdentity;
    }
}
type ConnectGoogleSignProps = {
    className?: string;
    cons_session: true;
    navigate: string;
    network?: string;
    title?: string;
    label?: string;
    onPendingChange?: (pending: boolean) => void;
};
export default function ConnectGoogleSign(props: ConnectGoogleSignProps): import("react").JSX.Element;
export {};
//# sourceMappingURL=Connect_google_sign.d.ts.map