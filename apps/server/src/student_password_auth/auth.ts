import { randomUUID } from "node:crypto";
import { betterAuth, type BetterAuthOptions, type DBAdapter } from "better-auth";
import { APIError, createAuthMiddleware, getAuthoritativeSessionFromCtx } from "better-auth/api";
import { twoFactor } from "better-auth/plugins";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import type { Db, MongoClient } from "mongodb";

export const authDatabaseName = "forestask_auth_v1";
export type AccountMail = (message: { user: { email: string }; url: string }) => Promise<void>;

type PasswordAuthOptions = Readonly<{
  database: NonNullable<BetterAuthOptions["database"]>;
  baseURL: string;
  secret: string;
  sendVerification: AccountMail;
  sendReset: AccountMail;
}>;

// Expose only this deliberately small credential/enrollment surface. In
// particular a password-only session cannot retrieve a TOTP secret, regenerate
// recovery codes, or disable a previously enrolled authenticator.
const supportedPaths = new Set([
  "/sign-up/email", "/sign-in/email", "/sign-out", "/get-session",
  "/verify-email", "/send-verification-email", "/request-password-reset",
  "/reset-password", "/reset-password/:token", "/two-factor/enable",
  "/two-factor/verify-totp", "/two-factor/verify-backup-code",
]);
const factorPaths = new Set(["/two-factor/verify-totp", "/two-factor/verify-backup-code"]);

// The revision changes in the same database update as the credential password.
// It is a non-secret equality marker, never a credential or owner lookup key.
async function credentialRevision<T extends BetterAuthOptions>(adapter: DBAdapter<T>, userId: string) {
  const row = await adapter.findOne<{ credentialRevision?: unknown }>({
    model: "account",
    where: [
      { field: "userId", value: userId },
      { field: "accountId", value: userId },
      { field: "providerId", value: "credential" },
    ],
  });
  return typeof row?.credentialRevision === "string" && row.credentialRevision
    ? row.credentialRevision : null;
}

/** Unmounted account candidate; caller supplies a dedicated datastore/mail transport. */
export function createPasswordAuth(options: PasswordAuthOptions) {
  const origin = new URL(options.baseURL);
  if (origin.protocol !== "https:" || origin.username || origin.password ||
      origin.pathname !== "/" || origin.search || origin.hash || options.secret.length < 32) {
    throw new Error("Forestask account auth requires a configured HTTPS origin and secret.");
  }

  const factorProof = new WeakMap<Request, { owner: string; revision: string }>();
  const auth = betterAuth({
    appName: "Forestask",
    baseURL: origin.origin,
    secret: options.secret,
    database: options.database,
    trustedOrigins: [origin.origin],
    telemetry: { enabled: false },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: options.sendReset,
      // The library revokes sessions on reset, but an unfinished password
      // challenge is a verification record rather than a session. Invalidate
      // only this verified reset owner's outstanding factor challenges.
      onPasswordReset: async ({ user }): Promise<void> => {
        const context = await auth.$context;
        await context.adapter.deleteMany({
          model: "verification",
          where: [
            { field: "value", value: user.id },
            { field: "identifier", operator: "starts_with", value: "2fa-" },
          ],
        });
      },
    },
    emailVerification: {
      sendVerificationEmail: options.sendVerification,
      sendOnSignUp: true,
      autoSignInAfterVerification: false,
      expiresIn: 1800,
    },
    user: {
      additionalFields: {
        role: { type: "string", input: false, defaultValue: "student" },
        membershipActive: { type: "boolean", input: false, defaultValue: true },
      },
    },
    account: {
      additionalFields: {
        credentialRevision: { type: "string", required: false, input: false, returned: false },
      },
    },
    databaseHooks: {
      account: {
        create: { before: async (account) => {
          if (account.providerId === "credential") return { data: { credentialRevision: randomUUID() } };
        } },
        update: { before: async (account) => {
          if (typeof account.password === "string") return { data: { credentialRevision: randomUUID() } };
        } },
      },
    },
    session: {
      expiresIn: 8 * 3600,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
      additionalFields: {
        mfaVerified: { type: "boolean", input: false, defaultValue: false },
        mfaCredentialRevision: { type: "string", input: false, required: false },
      },
    },
    // The future HTTP host MUST strip untrusted copies of this header and set
    // it from verified ingress metadata. No public route is mounted here.
    advanced: { useSecureCookies: true, ipAddress: { ipAddressHeaders: ["x-forestask-verified-client-ip"] } },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 100 },
    plugins: [twoFactor({ issuer: "Forestask", skipVerificationOnEnable: false })],
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (!supportedPaths.has(ctx.path) && !/^\/reset-password\/[A-Za-z0-9_-]{1,128}$/.test(ctx.path)) {
          throw new APIError("FORBIDDEN", { message: "This account operation is not available." });
        }
        if (factorPaths.has(ctx.path) && ctx.body?.trustDevice === true) {
          throw new APIError("BAD_REQUEST", { message: "Trusted-device bypass is disabled." });
        }
        if (factorPaths.has(ctx.path)) {
          // Read the trusted current session or library-signed pending
          // challenge only to snapshot the credential generation. The
          // library must still authorize and consume the factor itself.
          const existing = await getAuthoritativeSessionFromCtx(ctx);
          const signed = !existing && await ctx.getSignedCookie(
            ctx.context.createAuthCookie("two_factor").name, ctx.context.secret);
          const pending = signed ? await ctx.context.internalAdapter.findVerificationValue(signed) : null;
          const owner = existing?.user.id ?? pending?.value;
          const revision = owner ? await credentialRevision(ctx.context.adapter, owner) : null;
          if (!ctx.request || !owner || !revision) {
            throw new APIError("UNAUTHORIZED", { message: "Sign in again to verify this account." });
          }
          factorProof.set(ctx.request, { owner, revision });
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (!factorPaths.has(ctx.path)) return;
        // A successful library challenge or first enrolment creates a new
        // session. Do not elevate any sibling password-only session. If the
        // database write fails the default false gate still rejects access.
        const verified = ctx.context.newSession;
        if (verified?.user.twoFactorEnabled === true && verified.session) {
          const proof = ctx.request && factorProof.get(ctx.request);
          if (!proof || proof.owner !== verified.user.id ||
              await credentialRevision(ctx.context.adapter, proof.owner) !== proof.revision) {
            await ctx.context.internalAdapter.deleteSession(verified.session.token);
            throw new APIError("UNAUTHORIZED", { message: "Sign in again to verify this account." });
          }
          // A reset may race even this write. The private principal resolver
          // independently checks the durable revision on every access.
          await ctx.context.internalAdapter.updateSession(verified.session.token, {
            mfaVerified: true, mfaCredentialRevision: proof.revision,
          });
        }
      }),
    },
  });
  return auth;
}

// Better Auth can log an asynchronous Mongo field-index failure and continue.
// Refuse readiness without the unique identity/session/rate-limit/factor-owner indices.
export const requiredAuthIndexes = [
  { collection: "user", keys: { email: 1 }, name: "forestask_email_unique" },
  { collection: "session", keys: { token: 1 }, name: "forestask_session_unique" },
  { collection: "account", keys: { userId: 1, accountId: 1, providerId: 1 }, name: "forestask_credential_account_unique" },
  { collection: "rateLimit", keys: { key: 1 }, name: "forestask_rate_limit_unique" },
  { collection: "twoFactor", keys: { userId: 1 }, name: "forestask_factor_owner_unique" },
] as const;

export async function requireAuthIndexes(db: Db) {
  if (db.databaseName !== authDatabaseName) throw new Error("A dedicated Forestask authentication database is required.");
  for (const required of requiredAuthIndexes) {
    const indexes = await db.collection(required.collection).listIndexes().toArray();
    const ready = indexes.some((index) => index.unique === true && !index.sparse &&
      !index.partialFilterExpression && (!index.collation || index.collation.locale === "simple") &&
      JSON.stringify(index.key) === JSON.stringify(required.keys));
    if (!ready) throw new Error("Forestask authentication database is not ready.");
  }
}

export async function createMongoPasswordAuth(client: MongoClient, options: Omit<PasswordAuthOptions, "database">) {
  const db = client.db(authDatabaseName);
  await requireAuthIndexes(db);
  return createPasswordAuth({ ...options, database: mongodbAdapter(db, { client }) });
}

type PasswordAuth = ReturnType<typeof createPasswordAuth>;

/** For future private progress wiring only. Never derive identity from request bodies. */
async function verifiedPasswordSession(auth: PasswordAuth, headers: Headers) {
  const session = await auth.api.getSession({ headers });
  if (!session || session.user.emailVerified !== true || session.user.twoFactorEnabled !== true ||
      session.session.mfaVerified !== true || session.user.role !== "student" ||
      session.user.membershipActive !== true) return null;
  const revision = await credentialRevision((await auth.$context).adapter, session.user.id);
  if (!revision || session.session.mfaCredentialRevision !== revision) return null;
  return session;
}
export async function resolvePasswordStudent(auth: PasswordAuth, headers: Headers) {
  const session = await verifiedPasswordSession(auth, headers);
  return session ? Object.freeze({ role: "student" as const, accountId: session.user.id }) : null;
}

/** A non-secret session record ID is a consistency precondition, not a
 * credential. Derive the principal exclusively from the same request's
 * currently verified cookie. Never resolve an account by the supplied ID. */
export async function resolveBoundPasswordStudent(auth: PasswordAuth, headers: Headers) {
  const expected = headers.get("x-forestask-session");
  if (!expected || !/^[A-Za-z0-9_-]{1,128}$/.test(expected)) return null;
  const current = await verifiedPasswordSession(auth, headers);
  return current && current.session.id === expected
    ? Object.freeze({ role: "student" as const, accountId: current.user.id }) : null;
}
