import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { test } from "node:test";
import { memoryAdapter } from "@better-auth/memory-adapter";
import { MongoClient } from "mongodb";
import { authDatabaseName, createMongoPasswordAuth, createPasswordAuth, requiredAuthIndexes, resolvePasswordStudent } from "../auth";

const baseURL = "https://forestask.example.test";
const dummyPassword = "Fixture passphrase 123456";
const newPassword = "Fixture replacement 987654";

// Only the test generates TOTP from synthetic enrollment material. The
// application delegates password hashing and authenticator verification to
// Better Auth, and does not implement its own authenticator cryptography.
function currentTotp(uri: string) {
  const secret = new URL(uri).searchParams.get("secret");
  assert.ok(secret);
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret].map((character) => alphabet.indexOf(character).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((chunk) => parseInt(chunk, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hash = createHmac("sha1", key).update(counter).digest();
  return String((hash.readUInt32BE(hash[hash.length - 1] & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

type Auth = ReturnType<typeof createPasswordAuth>;
async function journey(auth: Auth, verificationMail: string[], resetMail: string[]) {
  let sequence = 0;
  const browser = () => {
    const cookies = new Map<string, string>();
    const address = `192.0.2.${++sequence}`;
    const headers = () => new Headers({
      origin: baseURL, cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join("; "),
      "content-type": "application/json", "x-forestask-verified-client-ip": address,
    });
    async function request(path: string, body?: object) {
      const response = await auth.handler(new Request(`${baseURL}/api/auth${path}`, {
        method: body === undefined ? "GET" : "POST", headers: headers(),
        body: body === undefined ? undefined : JSON.stringify(body),
      }));
      for (const cookie of response.headers.getSetCookie()) {
        const [pair] = cookie.split(";"), index = pair.indexOf("=");
        const key = pair.slice(0, index), value = pair.slice(index + 1);
        if (value) cookies.set(key, value); else cookies.delete(key);
      }
      const data = await response.json().catch(() => null);
      return { status: response.status, data, redirect: response.headers.get("location") };
    }
    return { request, student: () => resolvePasswordStudent(auth, headers()) };
  };
  const first = browser(), sibling = browser();
  const identity = { name: "Synthetic Student", email: "student@example.test", password: dummyPassword };
  const login = { email: identity.email, password: identity.password };
  const signUp = await first.request("/sign-up/email", { ...identity, role: "admin", membershipActive: false });
  assert.equal(signUp.status, 200);
  assert.equal(signUp.data.user.role, "student");
  assert.equal(signUp.data.user.membershipActive, true);
  assert.equal(verificationMail.length, 1);
  assert.equal((await first.request("/sign-in/email", login)).status, 403);
  assert.equal(await first.student(), null);

  const verification = new URL(verificationMail[0]);
  assert.equal(verification.origin, baseURL);
  assert.equal((await first.request(verification.pathname.slice("/api/auth".length) + verification.search)).status, 302);
  assert.equal((await first.request("/sign-in/email", login)).status, 200);
  assert.equal((await sibling.request("/sign-in/email", login)).status, 200);
  assert.equal(await first.student(), null);
  assert.equal(await sibling.student(), null);

  const enrollment = await first.request("/two-factor/enable", { password: dummyPassword });
  assert.equal(enrollment.status, 200);
  const uri = enrollment.data.totpURI as string;
  const backup = enrollment.data.backupCodes[0] as string;
  assert.equal(typeof uri, "string");
  assert.equal(typeof backup, "string");
  assert.equal(await first.student(), null);
  assert.equal((await first.request("/two-factor/verify-totp", { code: currentTotp(uri), trustDevice: true })).status, 400);
  assert.equal(await first.student(), null);
  assert.equal((await first.request("/two-factor/verify-totp", { code: currentTotp(uri) })).status, 200);
  const owner = await first.student();
  assert.ok(owner);
  assert.equal(owner.role, "student");
  assert.equal(await sibling.student(), null, "pre-enrollment session must not inherit MFA");
  for (const path of ["/two-factor/get-totp-uri", "/two-factor/generate-backup-codes", "/two-factor/disable"]) {
    assert.equal((await sibling.request(path, { password: dummyPassword })).status, 403);
    assert.equal(await sibling.student(), null);
  }

  const secondDevice = browser();
  const challenge = await secondDevice.request("/sign-in/email", login);
  assert.equal(challenge.status, 200);
  assert.equal(challenge.data.twoFactorRedirect, true);
  assert.equal(await secondDevice.student(), null);
  const invalid = String((Number(currentTotp(uri)) + 1) % 1_000_000).padStart(6, "0");
  assert.notEqual((await secondDevice.request("/two-factor/verify-totp", { code: invalid })).status, 200);
  assert.equal(await secondDevice.student(), null);
  assert.equal((await secondDevice.request("/two-factor/verify-totp", { code: currentTotp(uri) })).status, 200);
  assert.deepEqual(await secondDevice.student(), owner);

  const recoveryDevice = browser();
  assert.equal((await recoveryDevice.request("/sign-in/email", login)).data.twoFactorRedirect, true);
  assert.equal((await recoveryDevice.request("/two-factor/verify-backup-code", { code: backup })).status, 200);
  assert.deepEqual(await recoveryDevice.student(), owner);
  const replay = browser();
  assert.equal((await replay.request("/sign-in/email", login)).data.twoFactorRedirect, true);
  assert.notEqual((await replay.request("/two-factor/verify-backup-code", { code: backup })).status, 200);
  assert.equal(await replay.student(), null);

  const reset = browser();
  assert.equal((await reset.request("/request-password-reset", { email: identity.email, redirectTo: `${baseURL}/reset` })).status, 200);
  assert.equal(resetMail.length, 1);
  const resetLink = new URL(resetMail[0]);
  assert.equal(resetLink.origin, baseURL);
  const redirect = await reset.request(resetLink.pathname.slice("/api/auth".length) + resetLink.search);
  assert.equal(redirect.status, 302);
  const token = new URL(redirect.redirect!, baseURL).searchParams.get("token");
  assert.ok(token);
  assert.equal((await reset.request("/reset-password", { token, newPassword })).status, 200);
  for (const agent of [first, sibling, secondDevice, recoveryDevice]) assert.equal(await agent.student(), null);
  const afterReset = browser();
  assert.notEqual((await afterReset.request("/sign-in/email", login)).status, 200);
  const newLogin = await afterReset.request("/sign-in/email", { ...login, password: newPassword });
  assert.equal(newLogin.data.twoFactorRedirect, true, "password reset must not bypass second factor");
  assert.equal(await afterReset.student(), null);
  assert.equal((await afterReset.request("/two-factor/verify-totp", { code: currentTotp(uri) })).status, 200);
  assert.deepEqual(await afterReset.student(), owner);

  const other = browser();
  const otherEmail = "other-student@example.test";
  assert.equal((await other.request("/sign-up/email", { name: "Other Student", email: otherEmail, password: dummyPassword })).status, 200);
  const otherLink = new URL(verificationMail[1]);
  assert.equal((await other.request(otherLink.pathname.slice("/api/auth".length) + otherLink.search)).status, 302);
  assert.equal((await other.request("/sign-in/email", { email: otherEmail, password: dummyPassword })).status, 200);
  const otherEnrollment = await other.request("/two-factor/enable", { password: dummyPassword });
  assert.equal(otherEnrollment.status, 200);
  assert.equal((await other.request("/two-factor/verify-totp", { code: currentTotp(otherEnrollment.data.totpURI) })).status, 200);
  const otherOwner = await other.student();
  assert.ok(otherOwner);
  assert.notEqual(otherOwner.accountId, owner.accountId);
  assert.deepEqual(await afterReset.student(), owner);
  assert.equal((await afterReset.request("/sign-out", {})).status, 200);
  assert.equal(await afterReset.student(), null);
}

function syntheticMail() {
  const verificationMail: string[] = [], resetMail: string[] = [];
  return {
    verificationMail, resetMail,
    options: {
      baseURL, secret: randomBytes(32).toString("hex"),
      sendVerification: async ({ url }: { url: string }) => { verificationMail.push(url); },
      sendReset: async ({ url }: { url: string }) => { resetMail.push(url); },
    },
  };
}

test("verified email and per-session MFA gate private student access", async () => {
  const database = { user: [], session: [], account: [], verification: [], twoFactor: [], rateLimit: [] };
  const mail = syntheticMail();
  const auth = createPasswordAuth({ ...mail.options, database: memoryAdapter(database) });
  await journey(auth, mail.verificationMail, mail.resetMail);
});

test("same journey on the disposable Mongo replica set", { skip: !process.env.MIGRATION_REHEARSAL_PORT }, async () => {
  const port = Number(process.env.MIGRATION_REHEARSAL_PORT);
  assert.ok(Number.isSafeInteger(port) && port >= 1024 && port <= 65535);
  // No configurable URI or external connection. Require the exact test replica
  // set and an untouched auth database; never drop an existing collection.
  const client = new MongoClient(`mongodb://127.0.0.1:${port}/?directConnection=true`, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const hello = await client.db("admin").command({ hello: 1 });
    assert.equal(hello.setName, "forestask-migration-ci");
    const db = client.db(authDatabaseName);
    assert.deepEqual(await db.listCollections({}, { nameOnly: true }).toArray(), []);
    const mail = syntheticMail();
    await assert.rejects(createMongoPasswordAuth(client, mail.options));
    for (const index of requiredAuthIndexes) {
      await db.collection(index.collection).createIndex(index.keys, { name: index.name, unique: true });
    }
    const auth = await createMongoPasswordAuth(client, mail.options);
    await journey(auth, mail.verificationMail, mail.resetMail);
    assert.equal(await db.collection("user").countDocuments({ email: "student@example.test" }), 1);
  } finally {
    await client.close();
  }
});
