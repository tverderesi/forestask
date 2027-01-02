const studentPrincipal = Symbol("verified-student-principal");
const issuedPrincipals = new WeakSet<object>();
const maximumLifetimeSeconds = 15 * 60;
const maximumTokenLength = 8192;

/** Produced only after verifying a credential and its live enrollment. */
export type StudentPrincipal = Readonly<{
  accountId: string;
  role: "student";
  [studentPrincipal]: true;
}>;

export type VerifiedSessionKey = Readonly<{
  issuer: string;
  subject: string;
  sessionId: string;
}>;

type SessionMembership = Readonly<{
  accountId: string;
  role: string;
  sessionActive: boolean;
  membershipActive: boolean;
}>;

type IdentityDependencies = Readonly<{
  issuer: string;
  audience: string;
  /**
   * Implement with a maintained access-token verifier and configured issuer keys,
   * algorithm allowlist and explicit token type. Never merely decode the token.
   * Return null for rejected tokens; throw only for an unavailable verifier.
   */
  verifySignedAccessToken: (token: string) => Promise<unknown>;
  /**
   * Server-side lookup of the exact issuer/subject/session tuple. Return it only
   * when linked to the same stable internal account; check revocation and
   * enrollment on every call. Never read roles from the token or request.
   */
  readSessionMembership: (key: VerifiedSessionKey) => Promise<SessionMembership | null>;
  nowMs?: () => number;
}>;

export class StudentIdentityUnavailableError extends Error {
  constructor() {
    super("Student identity service is unavailable.");
    this.name = "StudentIdentityUnavailableError";
  }
}

function isIdentifier(value: unknown): value is string {
  return typeof value === "string" && value.length >= 1 && value.length <= 255 &&
    !/\s|[\x00-\x1f\x7f]/u.test(value);
}

/** True only for an actual principal issued by this boundary in this process. */
export function isStudentPrincipal(value: unknown): value is StudentPrincipal {
  return typeof value === "object" && value !== null && issuedPrincipals.has(value);
}

function isIssuer(value: string): boolean {
  try {
    const uri = new URL(value);
    return uri.protocol === "https:" && !uri.username && !uri.password &&
      !value.includes("?") && !value.includes("#") && !/\s/u.test(value);
  } catch {
    return false;
  }
}

function isTimestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isExactAudience(value: unknown, expected: string): boolean {
  return value === expected || (Array.isArray(value) && value.length === 1 && value[0] === expected);
}

function readClaims(
  payload: unknown,
  issuer: string,
  audience: string,
  now: number,
): { key: VerifiedSessionKey; expiresAt: number } | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const { iss, aud, sub, sid, iat, exp, nbf } = payload as Record<string, unknown>;

  if (iss !== issuer || !isExactAudience(aud, audience) || !isIdentifier(sub) || !isIdentifier(sid) ||
      !isTimestamp(iat) || !isTimestamp(exp) || exp <= now || iat > now || exp <= iat ||
      exp - iat > maximumLifetimeSeconds ||
      (nbf !== undefined && (!isTimestamp(nbf) || nbf > now || nbf >= exp))) {
    return null;
  }

  return { key: Object.freeze({ issuer, subject: sub, sessionId: sid }), expiresAt: exp };
}

type SessionRole = "student" | "teacher" | "admin";

/** Resolve a fresh server-owned membership for one exact permitted role. */
export function createVerifiedRoleMembershipBoundary(dependencies: IdentityDependencies, role: SessionRole) {
  const { issuer, audience, verifySignedAccessToken, readSessionMembership, nowMs = Date.now } = dependencies;
  if ((role !== "student" && role !== "teacher" && role !== "admin") ||
      !isIssuer(issuer) || !isIdentifier(audience) ||
      typeof verifySignedAccessToken !== "function" || typeof readSessionMembership !== "function" ||
      typeof nowMs !== "function") {
    throw new TypeError("Invalid student identity configuration.");
  }

  function currentTimestamp(): number {
    const now = Math.floor(nowMs() / 1000);
    if (!isTimestamp(now)) throw new StudentIdentityUnavailableError();
    return now;
  }

  return async function resolveRoleMember(accessToken: unknown): Promise<{ readonly accountId: string } | null> {
    if (typeof accessToken !== "string" || !accessToken || accessToken.length > maximumTokenLength ||
        /\s|[\x00-\x1f\x7f]/u.test(accessToken)) {
      return null;
    }

    try {
      const claims = readClaims(await verifySignedAccessToken(accessToken), issuer, audience, currentTimestamp());
      if (!claims) return null;
      const membership = await readSessionMembership(claims.key);
      if (!membership || membership.role !== role || membership.sessionActive !== true ||
          membership.membershipActive !== true || !isIdentifier(membership.accountId) ||
          claims.expiresAt <= currentTimestamp()) {
        return null;
      }

      return Object.freeze({ accountId: membership.accountId });
    } catch {
      // Keep failures distinct for delivery policy without leaking adapter details.
      throw new StudentIdentityUnavailableError();
    }
  };
}

function issueStudentPrincipal(accountId: string): StudentPrincipal {
  const principal = Object.freeze({
    accountId, role: "student" as const, [studentPrincipal]: true as const,
  });
  issuedPrincipals.add(principal);
  return principal;
}

/** Trusted assembly supplies a verifier checking the current cookie session and membership.
 * Never accept a verifier or principal from HTTP input.
 */
export function createCookieStudentIdentityBoundary(
  verifySession: (headers: Headers) => Promise<{ readonly accountId: string } | null>,
) {
  return async (credential: unknown): Promise<StudentPrincipal | null> => {
    if (!(credential instanceof Headers) || !credential.has("cookie")) return null;
    const membership = await verifySession(credential);
    return membership && isIdentifier(membership.accountId)
      ? issueStudentPrincipal(membership.accountId) : null;
  };
}

export function createStudentIdentityBoundary(dependencies: IdentityDependencies) {
  const resolveMembership = createVerifiedRoleMembershipBoundary(dependencies, "student");
  return async (accessToken: unknown): Promise<StudentPrincipal | null> => {
    const membership = await resolveMembership(accessToken);
    if (!membership) return null;
    return issueStudentPrincipal(membership.accountId);
  };
}
