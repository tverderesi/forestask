import { createHash, createPublicKey, randomBytes, verify, type JsonWebKey } from "node:crypto";

const ttlMs = 5 * 60 * 1000;
const opaque = (text: unknown): text is string => typeof text === "string" && /^[A-Za-z0-9._~-]{1,4096}$/.test(text);
const random = () => randomBytes(32).toString("base64url");

type Attempt = { state: string; nonce: string; verifier: string; expires: number };
type Fields = Record<string, unknown>;

function object(value: unknown): Fields {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid OIDC response");
  return value as Fields;
}

function loopbackHttps(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.hostname !== "127.0.0.1" || url.username || url.password || url.search || url.hash) {
    throw new Error("The fixture requires a plain HTTPS loopback URL");
  }
  return url;
}

function providerEndpoint(value: unknown, issuer: URL) {
  if (typeof value !== "string") throw new Error("Missing OIDC endpoint");
  const url = loopbackHttps(value);
  if (url.origin !== issuer.origin) throw new Error("OIDC endpoint left the fixture issuer");
  return url;
}

async function json(response: Response) {
  if (!response.ok) throw new Error("OIDC fixture request failed");
  return object(await response.json());
}

function signedPayload(token: unknown, keys: unknown[], issuer: string, audience: string, type: "JWT" | "at+jwt", nowMs: number) {
  if (typeof token !== "string" || token.length > 8192) throw new Error("Invalid OIDC token");
  const parts = token.split(".");
  if (parts.length !== 3 || !parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part))) throw new Error("Invalid OIDC token");
  const [rawHeader, rawBody, signature] = parts;
  const parse = (part: string) => object(JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as unknown);
  const header = parse(rawHeader);
  if (header.alg !== "RS256" || header.typ !== type || !opaque(header.kid)) throw new Error("Unexpected fixture token type");
  const matches = keys.map(object).filter((key) => key.kid === header.kid && key.kty === "RSA" && key.use === "sig" && key.alg === "RS256");
  if (matches.length !== 1) throw new Error("Fixture signing key was not uniquely trusted");
  const key = createPublicKey({ key: matches[0] as JsonWebKey, format: "jwk" });
  if (!verify("RSA-SHA256", Buffer.from(rawHeader + "." + rawBody), key, Buffer.from(signature, "base64url"))) {
    throw new Error("Invalid fixture signature");
  }
  const claims = parse(rawBody);
  const seconds = Math.floor(nowMs / 1000);
  if (claims.iss !== issuer ||
      !(claims.aud === audience || (Array.isArray(claims.aud) && claims.aud.length === 1 && claims.aud[0] === audience)) ||
      !opaque(claims.sub) || !Number.isSafeInteger(claims.iat) || !Number.isSafeInteger(claims.exp) ||
      Number(claims.iat) > seconds || Number(claims.exp) <= seconds || Number(claims.exp) <= Number(claims.iat) ||
      Number(claims.exp) - Number(claims.iat) > 900 ||
      (claims.nbf !== undefined && (!Number.isSafeInteger(claims.nbf) || Number(claims.nbf) > seconds))) {
    throw new Error("Fixture claims rejected");
  }
  return claims;
}

// Test-only RP: does not accept public issuers, authenticate real users, or persist any token.
export async function createLoopbackLogin(options: {
  issuer: string; callback: string; clientId: string; audience: string;
  send?: typeof fetch; now?: () => number;
}) {
  const { send = fetch, now = Date.now, clientId, audience } = options;
  const issuer = loopbackHttps(options.issuer);
  const callback = loopbackHttps(options.callback);
  if (!opaque(clientId) || !opaque(audience) || clientId === audience) throw new Error("Invalid fixture registration");
  const discovery = await json(await send(issuer.href.replace(/\/$/, "") + "/.well-known/openid-configuration", { redirect: "error" }));
  if (discovery.issuer !== options.issuer || !Array.isArray(discovery.code_challenge_methods_supported) ||
      !discovery.code_challenge_methods_supported.includes("S256")) throw new Error("Unexpected OIDC discovery");
  const authorization = providerEndpoint(discovery.authorization_endpoint, issuer);
  const exchange = providerEndpoint(discovery.token_endpoint, issuer);
  const keys = providerEndpoint(discovery.jwks_uri, issuer);
  const jwks = await json(await send(keys, { redirect: "error" }));
  if (!Array.isArray(jwks.keys) || !jwks.keys.length) throw new Error("Missing fixture signing keys");
  const trustedKeys: unknown[] = jwks.keys;

  function verifySignedAccessToken(token: string) {
    try { return signedPayload(token, trustedKeys, options.issuer, audience, "at+jwt", now()); }
    catch { return null; }
  }

  function newSession() {
    let attempt: Attempt | undefined;
    return {
      begin() {
        attempt = { state: random(), nonce: random(), verifier: random(), expires: now() + ttlMs };
        const url = new URL(authorization);
        url.search = new URLSearchParams({
          client_id: clientId, redirect_uri: options.callback, response_type: "code", scope: "openid",
          state: attempt.state, nonce: attempt.nonce, code_challenge_method: "S256",
          code_challenge: createHash("sha256").update(attempt.verifier).digest("base64url"),
        }).toString();
        return url;
      },

      async finish(redirect: URL) {
        const active = attempt;
        attempt = undefined;
        if (!active || active.expires <= now() || redirect.origin !== callback.origin || redirect.pathname !== callback.pathname ||
            redirect.username || redirect.password || redirect.hash || redirect.searchParams.has("error")) throw new Error("Invalid fixture callback");
        const states = redirect.searchParams.getAll("state");
        const codes = redirect.searchParams.getAll("code");
        if (states.length !== 1 || states[0] !== active.state || codes.length !== 1 || !opaque(codes[0])) {
          throw new Error("Invalid fixture callback");
        }

        const result = await json(await send(exchange, {
          method: "POST", redirect: "error",
          body: new URLSearchParams({
            grant_type: "authorization_code", client_id: clientId, redirect_uri: options.callback,
            code: codes[0], code_verifier: active.verifier,
          }),
        }));
        if (result.token_type !== "Bearer") throw new Error("Unexpected fixture token response");
        const id = signedPayload(result.id_token, trustedKeys, options.issuer, clientId, "JWT", now());
        const accessToken = result.access_token;
        if (typeof accessToken !== "string") throw new Error("Missing fixture access token");
        const access = verifySignedAccessToken(accessToken);
        if (active.expires <= now() || id.nonce !== active.nonce || !access || access.sub !== id.sub ||
            !opaque(access.sid) || access.sid !== id.sid) throw new Error("Fixture session claims do not match");
        return { accessToken, subject: access.sub, sessionId: access.sid };
      },
    };
  }

  return { newSession, verifySignedAccessToken };
}
