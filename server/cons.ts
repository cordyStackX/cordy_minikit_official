import { Keypair, Networks, StrKey, WebAuth } from "@stellar/stellar-sdk";
import { createRemoteJWKSet, SignJWT, jwtVerify, type JWTPayload } from "jose";
import { SiweMessage } from "siwe";
import { JsonRpcProvider } from "ethers";
import { createPublicClient, http, type Address } from "viem";
import { generateSiweNonce } from "viem/siwe";
import { address as toSolanaAddress, assertOffchainMessageV1Equal, getAddressEncoder, getOffchainMessageDecoder, getOffchainMessageV1Encoder, getUtf8Encoder, signatureBytes, verifyOffchainMessageEnvelope, verifySignature, type OffchainMessageBytes } from "@solana/kit";
import { createSignInMessageText } from "@solana/wallet-standard-util";
import type { SolanaSignInInput } from "@solana/wallet-standard-features";
import type { CordyBridgeVaultOwner, CordyBridgeVaultRecord, CordyBridgeVaultStore } from "../client/bridgeVaultTypes";

export type CreateCordyServerOptions = {
  signingSecret?: string;
  jwtKey?: string | Uint8Array;
  allowedDomains?: string[];
  /** Server-side RPC endpoints keyed by EVM chain ID, used to verify EIP-1271 contract-wallet signatures. */
  evmRpcUrls?: Record<number, string>;
  /** Public Google OAuth web client ID accepted as the audience of Google ID tokens. */
  googleClientId?: string;
  /** Set true only when a trusted ingress overwrites x-forwarded-host/proto. */
  trustedProxyHeaders?: boolean;
  /** Atomic, shared one-time challenge store for serverless or multi-instance deployments. */
  challengeNonceStore?: CordyChallengeNonceStore;
  /** Durable storage for signed-in users' pending Stellar/Solana CCTP transfers. */
  bridgeVaultStore?: CordyBridgeVaultStore;
};

export type CordyChallengeNonceStore = {
  /** Atomically reserve a challenge ID until expiresAt (Unix milliseconds); false means it was already used. */
  consume(challengeId: string, expiresAt: number): Promise<boolean>;
};

export type ConsResult =
  | { success: true; address?: string; chain?: "evm" | "stellar" | "solana"; provider?: "google"; subject?: string; email?: string; name?: string; network?: string; nonce?: string; transaction?: string; network_passphrase?: string; server_account?: string; home_domain?: string; web_auth_domain?: string; signInInput?: SolanaSignInInput; _setCookies?: string[] }
  | { success: false; message?: string; address?: undefined; chain?: undefined; _setCookies?: string[] };

const SESSION_COOKIE = "cordy_auth_session";
const CHALLENGE_COOKIE = "cordy_auth_challenge";
const CHALLENGE_TTL_SECONDS = 5 * 60;
const STELLAR_CHALLENGE_TTL_SECONDS = 15 * 60;
const SESSION_TTL_SECONDS = 24 * 60 * 60;
const MAX_AUTH_REQUEST_BYTES = 64 * 1024;
const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

const fail = (message: string, cookies: string[] = []): ConsResult => ({
  success: false,
  message,
  ...(cookies.length ? { _setCookies: cookies } : {}),
});

function normalizeHost(value: string): string | undefined {
  const host = value.trim().toLowerCase();
  if (!host || /[\s,@/\\]/.test(host)) return undefined;
  try {
    const parsed = new URL(`http://${host}`);
    if (parsed.host !== host || parsed.username || parsed.password || parsed.pathname !== "/") return undefined;
    return parsed.host;
  } catch {
    return undefined;
  }
}

function requestHost(request: Request, trustForwardedHeaders: boolean): string | undefined {
  const forwarded = trustForwardedHeaders ? request.headers.get("x-forwarded-host") : undefined;
  const raw = (forwarded || request.headers.get("host") || new URL(request.url).host).split(",")[0];
  return normalizeHost(raw);
}

function isLocalhost(host: string): boolean {
  return host === "localhost" || host.startsWith("localhost:") || host === "127.0.0.1" || host.startsWith("127.0.0.1:") || host === "[::1]" || host.startsWith("[::1]:");
}

function isSecureRequest(request: Request, trustForwardedHeaders: boolean): boolean {
  const forwardedProtocol = trustForwardedHeaders ? request.headers.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase() : undefined;
  if (forwardedProtocol) return forwardedProtocol === "https";
  try { return new URL(request.url).protocol === "https:"; } catch { return false; }
}

function cookieValue(request: Request, name: string): string | undefined {
  const cookie = request.headers.get("cookie");
  if (!cookie) return undefined;
  for (const part of cookie.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    try { return decodeURIComponent(part.slice(separator + 1).trim()); } catch { return undefined; }
  }
  return undefined;
}

function serializeCookie(name: string, value: string, maxAge: number, secure: boolean): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}

function clearCookie(name: string, secure: boolean): string {
  return `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}

async function readJson(request: Request): Promise<Record<string, unknown> | undefined> {
  try {
    const declaredLength = Number(request.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > MAX_AUTH_REQUEST_BYTES) return undefined;
    if (!request.body) return undefined;
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalLength = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalLength += value.byteLength;
      if (totalLength > MAX_AUTH_REQUEST_BYTES) {
        await reader.cancel();
        return undefined;
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(totalLength);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return typeof value === "object" && value !== null ? value as Record<string, unknown> : undefined;
  } catch {
    return undefined;
  }
}

export function createCordyServer(options: CreateCordyServerOptions) {
  const configuredSigningSecret = typeof options.signingSecret === "string" ? options.signingSecret.trim() : "";
  const configuredJwtKey = options.jwtKey;
  const configuredDomains = options.allowedDomains ? [...options.allowedDomains] : undefined;
  const evmRpcUrls = options.evmRpcUrls ?? {};
  const googleClientId = options.googleClientId?.trim();
  const evmProviders = new Map<number, JsonRpcProvider>();
  const evmViemClients = new Map<number, ReturnType<typeof createPublicClient>>();
  const trustForwardedHeaders = options.trustedProxyHeaders === true;
  const challengeNonceStore = options.challengeNonceStore;
  const bridgeVaultStore = options.bridgeVaultStore;

  let jwtKeyChecked = false;
  let jwtKey: Uint8Array | undefined;
  let jwtKeyError: string | undefined;
  let signingKeypairChecked = false;
  let signingKeypair: Keypair | undefined;
  let signingKeypairError: string | undefined;
  let domainsChecked = false;
  let normalizedDomains: Set<string> | undefined;
  let domainsError: string | undefined;
  let warnedAboutRequestHost = false;
  let warnedAboutChallengeStore = false;
  const consumedChallenges = new Map<string, number>();

  function getJwtKey(): { success: true; key: Uint8Array } | { success: false; message: string } {
    if (!jwtKeyChecked) {
      jwtKeyChecked = true;
      if (typeof configuredJwtKey === "string") {
        const value = configuredJwtKey.trim();
        if (!value) jwtKeyError = "[cordy] jwtKey is missing";
        else jwtKey = new TextEncoder().encode(value);
      } else if (configuredJwtKey instanceof Uint8Array && configuredJwtKey.length > 0) {
        jwtKey = new Uint8Array(configuredJwtKey);
      } else {
        jwtKeyError = "[cordy] jwtKey is missing";
      }
      if (jwtKey && jwtKey.length < 32) {
        jwtKey = undefined;
        jwtKeyError = "[cordy] jwtKey must be at least 32 bytes";
      }
    }
    return jwtKey ? { success: true, key: jwtKey } : { success: false, message: jwtKeyError ?? "[cordy] jwtKey is missing" };
  }

  function getSigningKeypair(): { success: true; keypair: Keypair } | { success: false; message: string } {
    if (!signingKeypairChecked) {
      signingKeypairChecked = true;
      if (!configuredSigningSecret) signingKeypairError = "[cordy] signingSecret is missing";
      else {
        try { signingKeypair = Keypair.fromSecret(configuredSigningSecret); }
        catch { signingKeypairError = "[cordy] signingSecret is invalid"; }
      }
    }
    return signingKeypair ? { success: true, keypair: signingKeypair } : { success: false, message: signingKeypairError ?? "[cordy] signingSecret is missing" };
  }

  function resolveDomain(request: Request): { success: true; domain: string } | { success: false; message: string } {
    const host = requestHost(request, trustForwardedHeaders);
    if (!host) return { success: false, message: "A valid request host is required." };
    if (!domainsChecked) {
      domainsChecked = true;
      if (configuredDomains) {
        if (configuredDomains.length === 0) domainsError = "allowedDomains must contain at least one host.";
        else {
          const values = configuredDomains.map(normalizeHost);
          if (values.some((value) => !value)) domainsError = "Every allowedDomains entry must be a valid host.";
          else normalizedDomains = new Set(values as string[]);
        }
      }
    }
    if (domainsError) return { success: false, message: domainsError };
    if (normalizedDomains && !normalizedDomains.has(host) && !isLocalhost(host)) {
      return { success: false, message: "This request host is not in the configured allowed domains." };
    }
    if (!configuredDomains && !warnedAboutRequestHost) {
      warnedAboutRequestHost = true;
      console.warn("[cordy] No allowedDomains configured; authentication domain is derived from the request host.");
    }
    return { success: true, domain: host };
  }

  async function signedToken(payload: JWTPayload, ttlSeconds: number, audience: string): Promise<{ success: true; token: string } | { success: false; message: string }> {
    const key = getJwtKey();
    if (!key.success) return key;
    try {
      const address = typeof payload.address === "string" ? payload.address : undefined;
      let jwt = new SignJWT(payload)
        .setProtectedHeader({ alg: "HS256", typ: "JWT" })
        .setIssuer("cordy-minikit")
        .setAudience(audience)
        .setIssuedAt()
        .setExpirationTime(`${ttlSeconds}s`);
      const subject = address ?? (typeof payload.subject === "string" ? payload.subject : undefined);
      if (subject) jwt = jwt.setSubject(subject);
      return { success: true, token: await jwt.sign(key.key) };
    } catch {
      return { success: false, message: "[cordy] Unable to sign authentication token" };
    }
  }

  async function verifiedToken(token: string | undefined, audience: string): Promise<{ success: true; payload?: JWTPayload } | { success: false; message: string }> {
    const key = getJwtKey();
    if (!key.success) return key;
    if (!token) return { success: true };
    try {
      const { payload } = await jwtVerify(token, key.key, { algorithms: ["HS256"], issuer: "cordy-minikit", audience });
      return { success: true, payload };
    } catch {
      return { success: true };
    }
  }

  async function consumeChallenge(payload: JWTPayload): Promise<boolean> {
    const chain = payload.chain;
    const nonce = chain === "stellar" ? payload.challengeHash : payload.nonce;
    const expiresAt = typeof payload.exp === "number" ? payload.exp * 1000 : 0;
    if ((chain !== "evm" && chain !== "stellar" && chain !== "solana" && chain !== "google") || typeof nonce !== "string" || !nonce || expiresAt <= Date.now()) return false;
    const challengeId = `${String(payload.domain)}:${chain}:${nonce}`;
    if (challengeNonceStore) return challengeNonceStore.consume(challengeId, expiresAt);
    if (!warnedAboutChallengeStore) {
      warnedAboutChallengeStore = true;
      console.warn("[cordy] Challenge replay protection is process-local; configure challengeNonceStore for serverless or multi-instance deployments.");
    }
    for (const [key, expiry] of consumedChallenges) if (expiry <= Date.now()) consumedChallenges.delete(key);
    if (consumedChallenges.has(challengeId)) return false;
    consumedChallenges.set(challengeId, expiresAt);
    return true;
  }

  async function challenge(request: Request): Promise<ConsResult> {
    try {
      const resolved = resolveDomain(request);
      if (!resolved.success) return fail(resolved.message);
      const body = await readJson(request);
      if (!body) return fail("Request body must be a JSON object.");
      const secure = isSecureRequest(request, trustForwardedHeaders);
      if (body.provider === "google") {
        if (!googleClientId) return fail("Google sign-in is not configured on the server.");
        if (body.network !== undefined && (typeof body.network !== "string" || !/^(evm:\d{1,10}|stellar:(testnet|public)|solana:(mainnet|devnet|testnet))$/.test(body.network))) return fail("The selected Google sign-in network is invalid.");
        const nonce = generateSiweNonce();
        const token = await signedToken({ purpose: "challenge", chain: "google", provider: "google", nonce, ...(typeof body.network === "string" ? { network: body.network } : {}), domain: resolved.domain }, CHALLENGE_TTL_SECONDS, "cordy-challenge");
        if (!token.success) return token;
        return { success: true, provider: "google", ...(typeof body.network === "string" ? { network: body.network } : {}), nonce, _setCookies: [serializeCookie(CHALLENGE_COOKIE, token.token, CHALLENGE_TTL_SECONDS, secure)] };
      }
      if (typeof body.account !== "string") return fail("A wallet account is required.");
      const jwt = getJwtKey();
      if (!jwt.success) return jwt;

      if (body.chain === "solana") {
        if (typeof body.account !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(body.account)) return fail("A valid Solana account is required.");
        if (body.network !== "mainnet" && body.network !== "devnet" && body.network !== "testnet") return fail("Solana network must be mainnet, devnet, or testnet.");
        const issuedAt = new Date();
        const expiresAt = new Date(issuedAt.getTime() + CHALLENGE_TTL_SECONDS * 1000);
        const nonce = generateSiweNonce();
        const signInInput: SolanaSignInInput = {
          domain: resolved.domain,
          address: body.account,
          statement: "Sign in to Cordy Minikit. This signature is free and does not submit a transaction.",
          uri: `${secure ? "https" : "http"}://${resolved.domain}`,
          version: "1",
          chainId: `solana:${body.network}`,
          nonce,
          issuedAt: issuedAt.toISOString(),
          expirationTime: expiresAt.toISOString(),
        };
        const token = await signedToken({ purpose: "challenge", chain: "solana", address: body.account, nonce, domain: resolved.domain, network: body.network, signInInput }, CHALLENGE_TTL_SECONDS, "cordy-challenge");
        if (!token.success) return token;
        return { success: true, chain: "solana", signInInput, _setCookies: [serializeCookie(CHALLENGE_COOKIE, token.token, CHALLENGE_TTL_SECONDS, secure)] };
      }

      if (body.network !== "testnet" && body.network !== "public") return fail("Network must be testnet or public.");

      if (body.chain === "evm") {
        if (!/^0x[0-9a-fA-F]{40}$/.test(body.account)) return fail("A valid EVM account is required.");
        const nonce = generateSiweNonce();
        const token = await signedToken({ purpose: "challenge", chain: "evm", address: body.account, nonce, domain: resolved.domain, network: body.network }, CHALLENGE_TTL_SECONDS, "cordy-challenge");
        if (!token.success) return token;
        return { success: true, chain: "evm", nonce, _setCookies: [serializeCookie(CHALLENGE_COOKIE, token.token, CHALLENGE_TTL_SECONDS, secure)] };
      }

      if (body.chain !== "stellar") return fail("Unsupported wallet chain.");
      if (!StrKey.isValidEd25519PublicKey(body.account)) return fail("A valid Stellar account is required.");
      const server = getSigningKeypair();
      if (!server.success) return server;
      const passphrase = body.network === "testnet" ? Networks.TESTNET : Networks.PUBLIC;
      const transaction = WebAuth.buildChallengeTx(server.keypair, body.account, resolved.domain, STELLAR_CHALLENGE_TTL_SECONDS, passphrase, resolved.domain);
      const parsed = WebAuth.readChallengeTx(transaction, server.keypair.publicKey(), passphrase, resolved.domain, resolved.domain);
      const challengeHash = Buffer.from(parsed.tx.hash()).toString("hex");
      const token = await signedToken({ purpose: "challenge", chain: "stellar", address: body.account, challengeHash, domain: resolved.domain, network: body.network }, STELLAR_CHALLENGE_TTL_SECONDS, "cordy-challenge");
      if (!token.success) return token;
      return {
        success: true,
        chain: "stellar",
        transaction,
        network_passphrase: passphrase,
        server_account: server.keypair.publicKey(),
        home_domain: resolved.domain,
        web_auth_domain: resolved.domain,
        _setCookies: [serializeCookie(CHALLENGE_COOKIE, token.token, STELLAR_CHALLENGE_TTL_SECONDS, secure)],
      };
    } catch {
      return fail("Failed to create authentication challenge.");
    }
  }

  async function verify(request: Request): Promise<ConsResult> {
    const clearChallenge = [clearCookie(CHALLENGE_COOKIE, isSecureRequest(request, trustForwardedHeaders))];
    try {
      const resolved = resolveDomain(request);
      if (!resolved.success) return fail(resolved.message, clearChallenge);
      const body = await readJson(request);
      if (!body) return fail("Request body must be a JSON object.", clearChallenge);
      const challengeToken = await verifiedToken(cookieValue(request, CHALLENGE_COOKIE), "cordy-challenge");
      if (!challengeToken.success) return fail(challengeToken.message, clearChallenge);
      const challenge = challengeToken.payload;
      if (!challenge || challenge.purpose !== "challenge" || challenge.domain !== resolved.domain) return fail("The authentication challenge is missing, expired, or invalid.", clearChallenge);

      let address: string | undefined;
      let chain: "evm" | "stellar" | "solana" | undefined;
      let googleIdentity: { subject: string; email?: string; name?: string; network?: string } | undefined;
      if (body.provider === "google" && challenge.provider === "google") {
        if (!googleClientId || typeof body.credential !== "string" || typeof challenge.nonce !== "string" || (typeof challenge.network === "string" ? body.network !== challenge.network : body.network !== undefined)) return fail("The Google sign-in payload is incomplete, or its selected network does not match the challenge.", clearChallenge);
        try {
          const { payload } = await jwtVerify(body.credential, GOOGLE_JWKS, {
            issuer: ["https://accounts.google.com", "accounts.google.com"],
            audience: googleClientId,
          });
          if (payload.nonce !== challenge.nonce || typeof payload.sub !== "string" || !payload.sub || (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now())) {
            return fail("The Google identity token does not match the active sign-in challenge.", clearChallenge);
          }
          googleIdentity = {
            subject: payload.sub,
            ...(typeof challenge.network === "string" ? { network: challenge.network } : {}),
            ...(typeof payload.email === "string" ? { email: payload.email } : {}),
            ...(typeof payload.name === "string" ? { name: payload.name } : {}),
          };
        } catch {
          return fail("Google could not verify this sign-in. Please try again.", clearChallenge);
        }
      } else if (body.chain === "solana" && challenge.chain === "solana") {
        if (typeof body.address !== "string" || typeof body.network !== "string" || typeof body.signedMessage !== "string" || typeof body.signature !== "string" || (body.signedMessageFormat !== undefined && typeof body.signedMessageFormat !== "object")) return fail("The Solana signature payload is incomplete.", clearChallenge);
        const signInInput = challenge.signInInput as SolanaSignInInput | undefined;
        if (challenge.address !== body.address || challenge.network !== body.network || !signInInput || signInInput.address !== body.address) return fail("The Solana account does not match its challenge.", clearChallenge);
        const expiresAt = Date.parse(String(signInInput.expirationTime));
        if (!Number.isFinite(expiresAt) || expiresAt <= Date.now() || Date.parse(String(signInInput.issuedAt)) > Date.now()) return fail("The Solana sign-in challenge is expired or not yet valid.", clearChallenge);
        const signedMessage = Uint8Array.from(Buffer.from(body.signedMessage, "base64"));
        const signature = signatureBytes(Uint8Array.from(Buffer.from(body.signature, "base64")));
        const expectedMessage = createSignInMessageText(signInInput as SolanaSignInInput & { domain: string; address: string });
        if ((body.signedMessageFormat as { kind?: string; messageVersion?: number } | undefined)?.kind === "offchainMessage") {
          const decoded = getOffchainMessageDecoder().decode(signedMessage);
          if (decoded.version !== 1) return fail("The Solana offchain message version is unsupported.", clearChallenge);
          const canonical = getOffchainMessageV1Encoder().encode(decoded);
          if (canonical.length !== signedMessage.length || canonical.some((byte, index) => byte !== signedMessage[index])) return fail("The Solana offchain message is not canonically encoded.", clearChallenge);
          assertOffchainMessageV1Equal(decoded, { version: 1, requiredSignatories: [{ address: toSolanaAddress(body.address) }], content: expectedMessage });
          await verifyOffchainMessageEnvelope({ content: signedMessage as unknown as OffchainMessageBytes, signatures: { [body.address]: signature } });
        } else {
          const publicKeyBytes = getAddressEncoder().encode(toSolanaAddress(body.address));
          const publicKey = await crypto.subtle.importKey("raw", publicKeyBytes, { name: "Ed25519" }, true, ["verify"]);
          if (!(await verifySignature(publicKey, signature, getUtf8Encoder().encode(expectedMessage)))) return fail("The Solana sign-in signature is invalid.", clearChallenge);
        }
        address = body.address;
        chain = "solana";
      } else if (body.chain === "evm" && challenge.chain === "evm") {
        if (body.network !== "testnet" && body.network !== "public") return fail("Network must be testnet or public.", clearChallenge);
        if (typeof body.address !== "string" || typeof body.message !== "string" || typeof body.signature !== "string" || body.network !== challenge.network) return fail("The EVM signature payload is incomplete or does not match its challenge.", clearChallenge);
        if (challenge.address !== body.address || !/^0x[0-9a-fA-F]{40}$/.test(body.address)) return fail("The EVM account does not match its challenge.", clearChallenge);
        const message = new SiweMessage(body.message);
        if (message.address.toLowerCase() !== body.address.toLowerCase() || message.domain !== resolved.domain || message.nonce !== challenge.nonce) return fail("The SIWE message does not match the challenge.", clearChallenge);
        const chainId = Number(message.chainId);
        const rpcUrl = evmRpcUrls[chainId];
        let provider: JsonRpcProvider | undefined;
        if (rpcUrl) {
          provider = evmProviders.get(chainId);
          if (!provider) {
            provider = new JsonRpcProvider(rpcUrl, chainId);
            evmProviders.set(chainId, provider);
          }
        }
        const verified = await message.verify(
          { signature: body.signature, domain: resolved.domain, nonce: String(challenge.nonce), time: new Date().toISOString() },
          { ...(provider ? { provider } : {}), suppressExceptions: true },
        );
        let validSignature = verified.success;
        // Coinbase Smart Wallet may return an ERC-6492 counterfactual signature
        // before its account is deployed. SIWE's EIP-1271 provider path cannot
        // validate that envelope, while viem's verifyMessage supports ERC-6492.
        if (!validSignature && rpcUrl && /^0x[0-9a-fA-F]{130,}$/.test(body.signature)) {
          try {
            let client = evmViemClients.get(chainId);
            if (!client) {
              client = createPublicClient({ transport: http(rpcUrl) });
              evmViemClients.set(chainId, client);
            }
            validSignature = await client.verifyMessage({
              address: body.address as Address,
              message: body.message,
              signature: body.signature as `0x${string}`,
            });
          } catch (error) {
            console.warn("[cordy] ERC-6492 SIWE verification failed", error);
          }
        }
        if (!validSignature) return fail("The SIWE signature is invalid or expired.", clearChallenge);
        address = body.address;
        chain = "evm";
      } else if (body.chain === "stellar" && challenge.chain === "stellar") {
        if (body.network !== "testnet" && body.network !== "public") return fail("Network must be testnet or public.", clearChallenge);
        if (typeof body.address !== "string" || typeof body.signedXdr !== "string" || body.network !== challenge.network) return fail("The Stellar signature payload is incomplete or does not match its challenge.", clearChallenge);
        if (challenge.address !== body.address || !StrKey.isValidEd25519PublicKey(body.address)) return fail("The Stellar account does not match its challenge.", clearChallenge);
        const server = getSigningKeypair();
        if (!server.success) return fail(server.message, clearChallenge);
        const passphrase = body.network === "testnet" ? Networks.TESTNET : body.network === "public" ? Networks.PUBLIC : undefined;
        if (!passphrase) return fail("Network must be testnet or public.", clearChallenge);
        const serverAccount = server.keypair.publicKey();
        const parsed = WebAuth.readChallengeTx(body.signedXdr, serverAccount, passphrase, resolved.domain, resolved.domain);
        if (parsed.clientAccountID !== body.address || parsed.matchedHomeDomain !== resolved.domain) return fail("The SEP-10 challenge account or domain does not match.", clearChallenge);
        if (Buffer.from(parsed.tx.hash()).toString("hex") !== challenge.challengeHash) return fail("The SEP-10 response does not match the issued challenge.", clearChallenge);
        const timeBounds = parsed.tx.timeBounds;
        const now = Math.floor(Date.now() / 1000);
        if (!timeBounds || Number(timeBounds.minTime) > now || Number(timeBounds.maxTime) <= now || Number(timeBounds.maxTime) - Number(timeBounds.minTime) > STELLAR_CHALLENGE_TTL_SECONDS) return fail("The SEP-10 challenge is expired or has invalid time bounds.", clearChallenge);
        const verifiedSigners = WebAuth.verifyChallengeTxSigners(body.signedXdr, serverAccount, passphrase, [body.address], resolved.domain, resolved.domain);
        if (!verifiedSigners.includes(body.address)) return fail("The Stellar wallet signature is invalid.", clearChallenge);
        address = body.address;
        chain = "stellar";
      } else {
        return fail("The submitted wallet type does not match its challenge.", clearChallenge);
      }

      const sessionPayload: JWTPayload = googleIdentity
        ? { provider: "google", subject: googleIdentity.subject, email: googleIdentity.email, name: googleIdentity.name, network: googleIdentity.network }
        : { chain, address };
      const session = await signedToken(sessionPayload, SESSION_TTL_SECONDS, "cordy-session");
      if (!session.success) return fail(session.message, clearChallenge);
      if (!await consumeChallenge(challenge)) return fail("The authentication challenge has already been used or expired.", clearChallenge);
      return {
        success: true,
        ...(address ? { address } : {}),
        ...(chain ? { chain } : {}),
        ...(googleIdentity ? { provider: "google" as const, ...googleIdentity } : {}),
        _setCookies: [serializeCookie(SESSION_COOKIE, session.token, SESSION_TTL_SECONDS, isSecureRequest(request, trustForwardedHeaders)), ...clearChallenge],
      };
    } catch {
      return fail("Wallet authentication could not be verified.", clearChallenge);
    }
  }

  async function disconnect(request: Request): Promise<ConsResult> {
    const secure = isSecureRequest(request, trustForwardedHeaders);
    return { success: true, _setCookies: [clearCookie(SESSION_COOKIE, secure), clearCookie(CHALLENGE_COOKIE, secure)] };
  }

  async function session(request: Request): Promise<ConsResult> {
    const verified = await verifiedToken(cookieValue(request, SESSION_COOKIE), "cordy-session");
    if (!verified.success) return fail(verified.message);
    const payload = verified.payload;
    if (!payload || typeof payload.sub !== "string") return { success: false };
    if (payload.provider === "google") return { success: true, provider: "google", subject: payload.sub, ...(typeof payload.network === "string" ? { network: payload.network } : {}), ...(typeof payload.email === "string" ? { email: payload.email } : {}), ...(typeof payload.name === "string" ? { name: payload.name } : {}) };
    if (payload.chain !== "evm" && payload.chain !== "stellar" && payload.chain !== "solana") return { success: false };
    return { success: true, address: payload.sub, chain: payload.chain };
  }

  async function authenticatedVaultOwner(request: Request): Promise<CordyBridgeVaultOwner | undefined> {
    const verified = await verifiedToken(cookieValue(request, SESSION_COOKIE), "cordy-session");
    if (!verified.success) return undefined;
    const payload = verified.payload;
    if (!payload || typeof payload.sub !== "string" || (payload.chain !== "evm" && payload.chain !== "stellar" && payload.chain !== "solana")) return undefined;
    return { address: payload.sub, chain: payload.chain };
  }

  function isSameOriginRequest(request: Request): boolean {
    const host = requestHost(request, trustForwardedHeaders);
    const origin = request.headers.get("origin");
    if (!host || !origin) return false;
    try { return normalizeHost(new URL(origin).host) === host; } catch { return false; }
  }

  function isVaultRecord(value: unknown): value is Omit<CordyBridgeVaultRecord, "createdAt"> {
    if (typeof value !== "object" || value === null) return false;
    const record = value as Record<string, unknown>;
    const validSide = (side: unknown) => side === "internal" || side === "external";
    const validNetwork = (network: unknown) => network === "evm" || network === "stellar" || network === "solana";
    const hasNonEvmNetwork = record.fromNetworkType === "stellar" || record.fromNetworkType === "solana" || record.toNetworkType === "stellar" || record.toNetworkType === "solana";
    const hashValid = typeof record.burnTransactionHash === "string" && /^(0x[\da-f]{64}|[1-9A-HJ-NP-Za-km-z]{32,90})$/i.test(record.burnTransactionHash);
    return hashValid && validSide(record.from) && validSide(record.to) && typeof record.routeId === "string" && record.routeId.length > 0 &&
      typeof record.amount === "string" && /^\d+(\.\d+)?$/.test(record.amount) && typeof record.recipient === "string" && record.recipient.length > 0 &&
      typeof record.asset === "string" && typeof record.fromNetwork === "string" && typeof record.toNetwork === "string" &&
      validNetwork(record.fromNetworkType) && validNetwork(record.toNetworkType) && hasNonEvmNetwork && record.status === "pending";
  }

  function response(result: ConsResult, status: number): Response {
    const { _setCookies, ...body } = result;
    const headers = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    for (const cookie of _setCookies ?? []) headers.append("set-cookie", cookie);
    return Response.json(body, { status, headers });
  }

  function routeFailure(message: string, status: number): Response {
    return response(fail(message), status);
  }

  type RouteContext = { params: Promise<{ action: string }> };
  type RouteHandler = (request: Request, context: RouteContext) => Promise<Response>;
  function handler() {
    const GET: RouteHandler = async (request, context) => {
      const { action } = await context.params;
      if (!["session", "challenge", "verify", "disconnect", "vault"].includes(action)) return routeFailure("Unknown authentication action.", 404);
      if (action === "vault") {
        if (!bridgeVaultStore) return routeFailure("Bridge vault storage is not configured on the server.", 503);
        const owner = await authenticatedVaultOwner(request);
        if (!owner) return routeFailure("Sign in to view your bridge vault.", 401);
        try {
          const records = await bridgeVaultStore.list(owner);
          return Response.json(records, { headers: { "cache-control": "no-store" } });
        } catch {
          return routeFailure("Could not read the bridge vault.", 500);
        }
      }
      if (action !== "session") return routeFailure("Method not allowed.", 405);
      const result = await session(request);
      return response(result, result.success ? 200 : 401);
    };
    const POST: RouteHandler = async (request, context) => {
      const { action } = await context.params;
      if (!["session", "challenge", "verify", "disconnect", "vault"].includes(action)) return routeFailure("Unknown authentication action.", 404);
      if (action === "session") return routeFailure("Method not allowed.", 405);
      if (action === "vault") {
        if (!bridgeVaultStore) return routeFailure("Bridge vault storage is not configured on the server.", 503);
        if (!isSameOriginRequest(request)) return routeFailure("Bridge vault requests must come from this site.", 403);
        const owner = await authenticatedVaultOwner(request);
        if (!owner) return routeFailure("Sign in to save a bridge transaction.", 401);
        const body = await readJson(request);
        if (!isVaultRecord(body)) return routeFailure("Invalid pending bridge transaction record.", 400);
        const { createdAt: _untrustedCreatedAt, ...record } = body as typeof body & { createdAt?: unknown };
        try {
          await bridgeVaultStore.put(owner, { ...record, createdAt: new Date().toISOString() });
          return Response.json({ success: true }, { headers: { "cache-control": "no-store" } });
        } catch {
          return routeFailure("Could not save the bridge transaction to your vault.", 500);
        }
      }
      if (action === "challenge") {
        const result = await challenge(request);
        return response(result, result.success ? 200 : 400);
      }
      if (action === "verify") {
        const result = await verify(request);
        return response(result, result.success ? 200 : 401);
      }
      return response(await disconnect(request), 200);
    };
    const DELETE: RouteHandler = async (request, context) => {
      const { action } = await context.params;
      if (action !== "vault") return routeFailure("Method not allowed.", 405);
      if (!bridgeVaultStore) return routeFailure("Bridge vault storage is not configured on the server.", 503);
      if (!isSameOriginRequest(request)) return routeFailure("Bridge vault requests must come from this site.", 403);
      const owner = await authenticatedVaultOwner(request);
      if (!owner) return routeFailure("Sign in to update your bridge vault.", 401);
      const body = await readJson(request);
      const burnTransactionHash = body?.burnTransactionHash;
      if (typeof burnTransactionHash !== "string" || !/^(0x[\da-f]{64}|[1-9A-HJ-NP-Za-km-z]{32,90})$/i.test(burnTransactionHash)) {
        return routeFailure("Provide a valid burn transaction hash.", 400);
      }
      try {
        await bridgeVaultStore.remove(owner, burnTransactionHash);
        return Response.json({ success: true }, { headers: { "cache-control": "no-store" } });
      } catch {
        return routeFailure("Could not update the bridge vault.", 500);
      }
    };
    const METHOD_NOT_ALLOWED: RouteHandler = async (_request, context) => {
      const { action } = await context.params;
      if (!["session", "challenge", "verify", "disconnect", "vault"].includes(action)) return routeFailure("Unknown authentication action.", 404);
      return routeFailure("Method not allowed.", 405);
    };
    return { GET, POST, PUT: METHOD_NOT_ALLOWED, PATCH: METHOD_NOT_ALLOWED, DELETE, OPTIONS: METHOD_NOT_ALLOWED, HEAD: METHOD_NOT_ALLOWED };
  }

  return { handler, session, challenge, verify, disconnect };
}
