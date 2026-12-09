import assert from "node:assert/strict";
import { test } from "node:test";
import { createStudentIdentityBoundary, StudentIdentityUnavailableError } from "../principal";

const now = 1_800_000_000;
const issuer = "https://identity.example.test/forestask";
const audience = "forestask-student-api";
const claims = { iss: issuer, aud: audience, sub: "subject-1", sid: "session-1", iat: now - 60, exp: now + 60 };
const enrolled = { accountId: "account-1", role: "student", sessionActive: true, membershipActive: true };

function setup(
  payload: unknown = claims,
  membership: typeof enrolled | null = enrolled,
) {
  let verificationCalls = 0;
  const checkedKeys: unknown[] = [];
  const resolve = createStudentIdentityBoundary({
    issuer, audience,
    nowMs: () => now * 1000,
    async verifySignedAccessToken(token) {
      verificationCalls++;
      return token === "accepted-test-token" ? payload : null;
    },
    async readSessionMembership(key) {
      checkedKeys.push(key);
      return membership;
    },
  });
  return { resolve, checkedKeys, verificationCalls: () => verificationCalls };
}

test("issues an immutable principal using the enrolled internal ID, not the token data", async () => {
  const { resolve, checkedKeys } = setup({ ...claims, accountId: "untrusted-account", role: "admin" });
  const principal = await resolve("accepted-test-token");
  assert.ok(principal);
  assert.equal(principal.accountId, "account-1");
  assert.equal(principal.role, "student");
  assert.deepEqual(Object.keys(principal).sort(), ["accountId", "role"]);
  assert.ok(Object.isFrozen(principal));
  assert.deepEqual(checkedKeys, [{ issuer, subject: "subject-1", sessionId: "session-1" }]);
});

test("rejects missing or malformed credentials without calling identity services", async () => {
  const { resolve, checkedKeys, verificationCalls } = setup();
  for (const value of [null, undefined, 4, {}, "", "token two", "token\n", "a".repeat(8193)]) {
    assert.equal(await resolve(value), null);
  }
  assert.equal(verificationCalls(), 0);
  assert.equal(checkedKeys.length, 0);
});

test("rejects signed-verifier failures without an enrollment lookup", async () => {
  const { resolve, checkedKeys, verificationCalls } = setup();
  assert.equal(await resolve("not-an-accepted-token"), null);
  assert.equal(verificationCalls(), 1);
  assert.equal(checkedKeys.length, 0);
});

test("requires the configured issuer, single audience, and bounded opaque subject and session ID", async () => {
  for (const patch of [
    { iss: issuer + "/" }, { aud: "different-api" }, { aud: [audience, "different-api"] },
    { aud: [] }, { sub: "" }, { sub: "leading whitespace" }, { sub: "x".repeat(256) },
    { sid: undefined }, { sid: "" }, { sid: "session\u0000data" },
  ]) {
    const { resolve, checkedKeys } = setup({ ...claims, ...patch });
    assert.equal(await resolve("accepted-test-token"), null);
    assert.equal(checkedKeys.length, 0);
  }
  const { resolve } = setup({ ...claims, aud: [audience] });
  assert.ok(await resolve("accepted-test-token"));
});

test("fails closed for expired, not-yet-valid, malformed or long-lived claims", async () => {
  for (const patch of [
    { iat: undefined }, { exp: undefined }, { exp: now }, { iat: now + 1 },
    { nbf: now + 1 }, { nbf: String(now) }, { exp: now + 0.5 },
    { exp: now + 901, iat: now }, { iat: now, exp: now - 1 }, { exp: Infinity },
  ]) {
    const { resolve, checkedKeys } = setup({ ...claims, ...patch });
    assert.equal(await resolve("accepted-test-token"), null);
    assert.equal(checkedKeys.length, 0);
  }
});

test("server-owned role, session and enrollment must all be active", async () => {
  assert.equal(await setup(claims, null).resolve("accepted-test-token"), null);
  for (const patch of [
    { role: "teacher" }, { role: "admin" }, { sessionActive: false },
    { membershipActive: false }, { accountId: "" },
  ]) {
    const { resolve } = setup({ ...claims, role: "student" }, { ...enrolled, ...patch });
    assert.equal(await resolve("accepted-test-token"), null);
  }
});

test("checks enrollment on every lookup and rejects a token that expires mid-lookup", async () => {
  let active = true;
  let current = now;
  let expireWhileReading = false;
  const resolve = createStudentIdentityBoundary({
    issuer, audience, nowMs: () => current * 1000,
    verifySignedAccessToken: async () => claims,
    readSessionMembership: async () => {
      if (expireWhileReading) current = claims.exp;
      return { ...enrolled, sessionActive: active };
    },
  });
  assert.ok(await resolve("accepted-test-token"));
  active = false;
  assert.equal(await resolve("accepted-test-token"), null);
  active = true;
  expireWhileReading = true;
  assert.equal(await resolve("accepted-test-token"), null);
});

test("denies access when services fail and does not expose adapter details", async () => {
  const fail = async () => { throw new Error("sensitive adapter diagnostic"); };
  const deps = {
    issuer, audience, nowMs: () => now * 1000,
    verifySignedAccessToken: async () => claims,
    readSessionMembership: async () => enrolled,
  };
  for (const overrides of [{ verifySignedAccessToken: fail }, { readSessionMembership: fail }]) {
    await assert.rejects(
      createStudentIdentityBoundary({ ...deps, ...overrides })("accepted-test-token"),
      (error: unknown) => error instanceof StudentIdentityUnavailableError &&
        !String(error).includes("sensitive") && !("cause" in error),
    );
  }
});

test("invalid configuration fails immediately", () => {
  const deps = { issuer, audience, verifySignedAccessToken: async () => null, readSessionMembership: async () => null };
  for (const patch of [{ issuer: "http://example.test" }, { issuer: issuer + "#fragment" }, { audience: "" }]) {
    assert.throws(() => createStudentIdentityBoundary({ ...deps, ...patch }), TypeError);
  }
});
