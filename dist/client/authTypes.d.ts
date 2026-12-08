export type ConsSignedResult = {
    chain: "evm";
    address: `0x${string}`;
    network: "testnet" | "public";
    signature: `0x${string}`;
    message: string;
} | {
    chain: "stellar";
    address: string;
    network: "testnet" | "public";
    signedXdr: string;
} | {
    chain: "solana";
    address: string;
    network: "mainnet" | "devnet" | "testnet";
    signedMessage: string;
    signature: string;
    signedMessageFormat?: {
        kind: "offchainMessage";
        messageVersion: 1;
    };
};
//# sourceMappingURL=authTypes.d.ts.map