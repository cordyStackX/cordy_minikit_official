/** Runs the Solana challenge and wallet-signing step for Cons sign-in. */
export async function signInWithSolana({ account, network, consPath, signIn }) {
    const challengeResponse = await fetch(`${consPath}/challenge`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ chain: "solana", account, network }),
    });
    const challenge = await challengeResponse.json();
    if (!challengeResponse.ok || challenge?.success !== true || challenge.chain !== "solana" || typeof challenge.signInInput !== "object") {
        throw new Error(typeof challenge?.message === "string" ? challenge.message : "Could not get Solana sign-in challenge.");
    }
    const signed = await signIn(challenge.signInInput);
    if (!signed)
        throw new Error("This Solana wallet does not support Sign In With Solana.");
    if (signed.account.address !== account)
        throw new Error("The Solana wallet signed in with a different account.");
    const toBase64 = (bytes) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
    return {
        chain: "solana",
        address: account,
        network,
        signedMessage: toBase64(signed.signedMessage),
        signature: toBase64(signed.signature),
        ...(signed.signedMessageFormat?.kind === "offchainMessage" ? { signedMessageFormat: signed.signedMessageFormat } : {}),
    };
}
