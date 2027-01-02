import { z } from "zod";

export type AccountStatus = "anonymous" | "enroll" | "reconnect" | Readonly<{ kind: "verified"; sessionID: string }>;
const sessionSchema = z.object({
  user: z.object({ emailVerified: z.boolean(), twoFactorEnabled: z.boolean().optional(),
    role: z.string(), membershipActive: z.boolean() }),
  session: z.object({ mfaVerified: z.boolean().optional(), id: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/).optional() }),
});
const enrollmentSchema = z.object({ totpURI: z.string(), backupCodes: z.array(z.string().min(1)).min(1) });

/** Fixture only: the browser sends cookies, never a bearer token or client-owned identity. */
export function createAccountService(callbackURL: string, send: typeof fetch = fetch) {
  async function request(path: string, body?: object): Promise<unknown> {
    const response = await send("/api/auth" + path, {
      method: body === undefined ? "GET" : "POST",
      credentials: "same-origin", mode: "same-origin", redirect: "error", cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) throw new Error("ACCOUNT_REQUEST_FAILED");
    return response.json();
  }
  async function status(): Promise<AccountStatus> {
    const response = await request("/get-session");
    if (response === null) return "anonymous";
    const { user, session } = sessionSchema.parse(response);
    if (user.emailVerified !== true || user.role !== "student" || user.membershipActive !== true) return "reconnect";
    if (user.twoFactorEnabled !== true) return "enroll";
    return session.mfaVerified === true && session.id ? Object.freeze({ kind: "verified" as const, sessionID: session.id }) : "reconnect";
  }
  return {
    status,
    async signUp(name: string, email: string, password: string) {
      await request("/sign-up/email", { name, email, password, callbackURL });
    },
    async signIn(email: string, password: string) {
      const result = z.object({ twoFactorRedirect: z.boolean().optional() }).parse(
        await request("/sign-in/email", { email, password }),
      );
      return result.twoFactorRedirect === true ? "challenge" as const : status();
    },
    async resend(email: string) { await request("/send-verification-email", { email, callbackURL }); },
    async enroll(password: string) {
      const result = enrollmentSchema.parse(await request("/two-factor/enable", { password }));
      const uri = new URL(result.totpURI);
      const secret = uri.searchParams.get("secret");
      if (uri.protocol !== "otpauth:" || uri.hostname !== "totp" || !secret || !/^[A-Z2-7]{16,128}$/i.test(secret)) {
        throw new Error("INVALID_ENROLLMENT");
      }
      return { secret, totpURI: result.totpURI, backupCodes: result.backupCodes };
    },
    async verify(code: string, recovery: boolean) {
      await request(recovery ? "/two-factor/verify-backup-code" : "/two-factor/verify-totp", { code });
      return status();
    },
    async requestReset(email: string) { await request("/request-password-reset", { email, redirectTo: callbackURL }); },
    async reset(token: string, newPassword: string) { await request("/reset-password", { token, newPassword }); },
    async signOut() { await request("/sign-out", {}); },
  };
}
export type AccountService = ReturnType<typeof createAccountService>;
