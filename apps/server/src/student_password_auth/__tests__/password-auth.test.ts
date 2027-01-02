import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { test } from "node:test";
import { createServer } from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { createCookieProgressFixture } from "../progress";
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
async function journey(auth: Auth, verificationMail: string[], resetMail: string[], progressURL?: string) {
  let sequence = 0;
  const browser = (initial?: ReadonlyMap<string, string>) => {
    const cookies = new Map<string, string>(initial);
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
    async function progress(path = "", method = "GET", body?: object, override?: Record<string, string>) {
      assert.ok(progressURL);
      const current = await request("/get-session");
      const expected = current.data?.session?.id;
      const response = await fetch(progressURL + "/student/progress/assignments" + path, {
        method, headers: { ...Object.fromEntries(headers()), "sec-fetch-site": "same-origin", ...(typeof expected === "string" ? { "x-forestask-session": expected } : {}), ...override },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "error",
      });
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.equal(response.headers.get("www-authenticate"), null);
      return { status: response.status, data: await response.json() };
    }
    return { request, progress, fork: () => browser(cookies), student: () => resolvePasswordStudent(auth, headers()) };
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
  if (progressURL) {
    const input = { id: "shared", title: "Synthetic homework", subject: "", due: null };
    assert.equal((await sibling.progress("", "POST", input)).status, 401);
    assert.deepEqual(await first.progress(), { status: 200, data: { assignments: [], xp: 0, trees: 0 } });
    assert.equal((await first.progress("", "GET", undefined, { "x-forestask-session": "" })).status, 401);
    assert.equal((await first.progress("", "POST", input, { "x-forestask-session": "different-session" })).status, 401);
    assert.equal((await first.progress("", "POST", input, { origin: "https://untrusted.example.test" })).status, 403);
    assert.equal((await first.progress("", "POST", input, { origin: "null" })).status, 403);
    assert.equal((await first.progress("", "GET", undefined, { "sec-fetch-site": "cross-site" })).status, 403);
    assert.equal((await first.progress("", "POST", { ...input, ownerId: "forged" })).status, 400);
    assert.equal((await first.progress("", "POST", input, { authorization: "Bearer forged" })).status, 403);
    assert.equal((await first.progress("", "POST", input)).status, 201);
    assert.equal((await first.progress("/shared", "PATCH", { expectedVersion: 1, type: "setCompleted", completed: true })).status, 200);
    assert.equal((await first.progress()).data.xp, 100);
    assert.equal((await first.progress("/shared", "PATCH", { expectedVersion: 1, type: "delete" })).status, 409);
  }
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
  if (progressURL) assert.equal((await secondDevice.progress()).data.xp, 100);

  // Two independent clients replaying the same signed pending challenge do
  // not get two verified sessions from a single challenge token.
  const challengeAgent = browser();
  assert.equal((await challengeAgent.request("/sign-in/email", login)).data.twoFactorRedirect, true);
  const challengeCopies = [challengeAgent, challengeAgent.fork()];
  const code = currentTotp(uri);
  const factorResults = await Promise.all(challengeCopies.map((agent) =>
    agent.request("/two-factor/verify-totp", { code })));
  assert.equal(factorResults.filter(({ status }) => status === 200).length, 1);
  assert.equal((await Promise.all(challengeCopies.map((agent) => agent.student()))).filter(Boolean).length, 1);

  const recoveryDevice = browser();
  assert.equal((await recoveryDevice.request("/sign-in/email", login)).data.twoFactorRedirect, true);
  assert.equal((await recoveryDevice.request("/two-factor/verify-backup-code", { code: backup })).status, 200);
  assert.deepEqual(await recoveryDevice.student(), owner);
  const replay = browser();
  assert.equal((await replay.request("/sign-in/email", login)).data.twoFactorRedirect, true);
  assert.notEqual((await replay.request("/two-factor/verify-backup-code", { code: backup })).status, 200);
  assert.equal(await replay.student(), null);

  // Concurrent use of the same recovery code on separate password challenges
  // must never establish two private sessions.
  const simultaneousRecovery = [browser(), browser()];
  for (const agent of simultaneousRecovery) {
    assert.equal((await agent.request("/sign-in/email", login)).data.twoFactorRedirect, true);
  }
  const recoveryResults = await Promise.all(simultaneousRecovery.map((agent) =>
    agent.request("/two-factor/verify-backup-code", { code: enrollment.data.backupCodes[1] })));
  assert.equal(recoveryResults.filter(({ status }) => status === 200).length, 1);
  assert.equal((await Promise.all(simultaneousRecovery.map((agent) => agent.student()))).filter(Boolean).length, 1);

  const other = browser();
  const otherEmail = "other-student@example.test";
  assert.equal((await other.request("/sign-up/email", { name: "Other Student", email: otherEmail, password: dummyPassword })).status, 200);
  const otherLink = new URL(verificationMail[1]);
  assert.equal((await other.request(otherLink.pathname.slice("/api/auth".length) + otherLink.search)).status, 302);
  const otherLogin = { email: otherEmail, password: dummyPassword };
  assert.equal((await other.request("/sign-in/email", otherLogin)).status, 200);
  const otherSibling = browser();
  assert.equal((await otherSibling.request("/sign-in/email", otherLogin)).status, 200);
  // Mongo's unique factor-owner index prevents duplicate durable factor rows
  // during simultaneous first enrolment. Before confirmation a later begin
  // may replace the pending seed; only the currently stored seed can verify.
  const enrollments = progressURL
    ? await Promise.all([other, otherSibling].map((agent) => agent.request("/two-factor/enable", { password: dummyPassword })))
    : [await other.request("/two-factor/enable", { password: dummyPassword })];
  const enrollmentCandidates = enrollments.filter((result) => result.status === 200);
  assert.ok(enrollmentCandidates.length >= 1);
  let otherUri = "";
  for (const candidate of enrollmentCandidates) {
    const check = await other.request("/two-factor/verify-totp", { code: currentTotp(candidate.data.totpURI) });
    if (check.status === 200) { otherUri = candidate.data.totpURI; break; }
  }
  assert.ok(otherUri);
  const otherOwner = await other.student();
  assert.ok(otherOwner);
  assert.notEqual(otherOwner.accountId, owner.accountId);
  assert.equal(await otherSibling.student(), null);
  const otherChallenge = browser();
  assert.equal((await otherChallenge.request("/sign-in/email", otherLogin)).data.twoFactorRedirect, true);

  // A password reset is expected to invalidate unfinished password challenges
  // as well as authenticated sessions.
  const pendingChallenge = browser();
  assert.equal((await pendingChallenge.request("/sign-in/email", login)).data.twoFactorRedirect, true);
  const reset = browser();
  assert.equal((await reset.request("/request-password-reset", { email: identity.email, redirectTo: `${baseURL}/reset` })).status, 200);
  assert.equal(resetMail.length, 1);
  const resetLink = new URL(resetMail[0]);
  assert.equal(resetLink.origin, baseURL);
  const redirect = await reset.request(resetLink.pathname.slice("/api/auth".length) + resetLink.search);
  assert.equal(redirect.status, 302);
  const token = new URL(redirect.redirect!, baseURL).searchParams.get("token");
  assert.ok(token);
  // Deterministically hold session creation after the library has accepted
  // and consumed a synthetically signed factor challenge.
  const inflight = browser();
  assert.equal((await inflight.request("/sign-in/email", login)).data.twoFactorRedirect, true);
  const context = await auth.$context;
  const adapter = context.internalAdapter;
  const revision = async (userId: string) => {
    const found = await context.adapter.findOne<{ credentialRevision?: string }>({
      model: "account",
      where: [{ field: "userId", value: userId }, { field: "accountId", value: userId },
        { field: "providerId", value: "credential" }],
    });
    assert.ok(found?.credentialRevision);
    return found.credentialRevision;
  };
  const previousRevision = await revision(owner.accountId);
  assert.ok(otherOwner);
  const otherRevision = await revision(otherOwner.accountId);
  const createSession = adapter.createSession;
  let entered!: () => void;
  const atCreate = new Promise<void>((resolve) => { entered = resolve; });
  let release!: () => void;
  const continueCreate = new Promise<void>((resolve) => { release = resolve; });
  let hold = true;
  adapter.createSession = async (...args: Parameters<typeof createSession>) => {
    if (hold && args[0] === owner.accountId) {
      hold = false;
      entered();
      await continueCreate;
    }
    return createSession(...args);
  };
  const inflightVerification = inflight.request("/two-factor/verify-totp", { code: currentTotp(uri) });
  let verificationSettled = false;
  void inflightVerification.then(() => { verificationSettled = true; }, () => { verificationSettled = true; });
  try {
    const reached = await Promise.race([atCreate.then(() => true), inflightVerification.then(() => false)]);
    assert.equal(reached, true, "fixture must reach accepted challenge before session creation");
    assert.equal(verificationSettled, false);
    const resetResults = await Promise.all([reset, browser()].map((agent) =>
      agent.request("/reset-password", { token, newPassword })));
    assert.equal(resetResults.filter(({ status }) => status === 200).length, 1, "reset token is single-use");
  } finally {
    release();
    adapter.createSession = createSession;
  }
  const inflightResult = await inflightVerification;
  assert.notEqual(await revision(owner.accountId), previousRevision);
  assert.equal(await revision(otherOwner.accountId), otherRevision);
  // The credential revision is durable and scoped to the reset owner.
  // No usable private session may survive the reset.
  assert.equal(inflightResult.status, 401, "in-flight factor is rejected after credential revision changes");
  assert.equal(await inflight.student(), null);
  if (progressURL) assert.equal((await inflight.progress()).status, 401);

  for (const agent of [first, sibling, secondDevice, recoveryDevice, ...challengeCopies, ...simultaneousRecovery]) {
    assert.equal(await agent.student(), null);
    if (progressURL) assert.equal((await agent.progress()).status, 401);
  }
  const staleFactor = await pendingChallenge.request("/two-factor/verify-totp", { code: currentTotp(uri) });
  assert.notEqual(staleFactor.status, 200, "a pre-reset password challenge must be rejected");
  assert.equal(await pendingChallenge.student(), null);
  assert.deepEqual(await other.student(), otherOwner, "another owner's active session survives");
  assert.equal((await otherChallenge.request("/two-factor/verify-totp", { code: currentTotp(otherUri) })).status, 200);
  assert.deepEqual(await otherChallenge.student(), otherOwner, "another owner's pending challenge survives");
  const afterReset = browser();
  assert.notEqual((await afterReset.request("/sign-in/email", login)).status, 200);
  const newLogin = await afterReset.request("/sign-in/email", { ...login, password: newPassword });
  assert.equal(newLogin.data.twoFactorRedirect, true, "password reset must not bypass second factor");
  assert.equal(await afterReset.student(), null);
  assert.equal((await afterReset.request("/two-factor/verify-totp", { code: currentTotp(uri) })).status, 200);
  assert.deepEqual(await afterReset.student(), owner);

  if (progressURL) {
    assert.deepEqual(await other.progress(), { status: 200, data: { assignments: [], xp: 0, trees: 0 } });
    assert.equal((await other.progress("/shared", "PATCH", { expectedVersion: 2, type: "delete" })).status, 404);
    assert.equal((await other.progress("", "POST", { id: "shared", title: "Other private homework" })).status, 201);
    assert.equal((await other.progress()).data.assignments[0].title, "Other private homework");
    assert.equal((await afterReset.progress()).data.assignments[0].title, "Synthetic homework");
    assert.equal((await afterReset.progress()).data.xp, 100);
  }
  assert.deepEqual(await afterReset.student(), owner);
  assert.equal((await afterReset.request("/sign-out", {})).status, 200);
  assert.equal(await afterReset.student(), null);
  if (progressURL) assert.equal((await afterReset.progress()).status, 401);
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
    for (const index of requiredAuthIndexes.filter(({ collection }) => collection !== "twoFactor")) {
      await db.collection(index.collection).createIndex(index.keys, { name: index.name, unique: true });
    }
    await assert.rejects(createMongoPasswordAuth(client, mail.options), "factor owner index is mandatory");
    const factorIndex = requiredAuthIndexes.find(({ collection }) => collection === "twoFactor");
    assert.ok(factorIndex);
    await db.collection(factorIndex.collection).createIndex(factorIndex.keys, { name: factorIndex.name, unique: true });
    const auth = await createMongoPasswordAuth(client, mail.options);
    const progressClient = new mongoose.mongo.MongoClient(
      `mongodb://127.0.0.1:${port}/?directConnection=true`, { serverSelectionTimeoutMS: 5000 },
    );
    try {
      await progressClient.connect();
      const progressDb = progressClient.db("forestask_progress_fixture_" + randomUUID().replaceAll("-", ""));
      const handler = await createCookieProgressFixture(progressDb, auth, baseURL);
      const server = createServer((req, res) => void handler(req, res));
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const address = server.address();
      assert.ok(address && typeof address === "object");
      try {
        await journey(auth, mail.verificationMail, mail.resetMail, `http://127.0.0.1:${address.port}`);
        assert.equal(await progressDb.collection("assignments_v1").countDocuments({}), 2);
      } finally {
        server.closeAllConnections();
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    } finally {
      await progressClient.close();
    }
    assert.equal(await db.collection("user").countDocuments({ email: "student@example.test" }), 1);
    assert.equal(await db.collection("twoFactor").countDocuments({}), 2, "one factor record per synthetic owner");
  } finally {
    await client.close();
  }
});
