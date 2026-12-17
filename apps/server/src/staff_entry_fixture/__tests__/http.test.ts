import assert from "node:assert/strict";
import { generateKeyPairSync, type KeyObject } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { createStaffEntryFixture } from "../delivery/http";

const jwt = createRequire(import.meta.url)("jsonwebtoken") as {
  sign(payload: object, key: KeyObject, options: { algorithm: "RS256"; header: { alg: "RS256"; typ: string } }): string;
  verify(token: string, key: KeyObject, options: { algorithms: ["RS256"]; complete: true; clockTimestamp: number }): {
    header: { typ?: string }; payload: unknown;
  };
};

test("direct staff entry trusts current exact-role membership, not a signed claim or URL choice", async (t) => {
  const issuer = "https://identity.forestask.test";
  const audience = "forestask-staff-fixture";
  const now = 1_900_000_000;
  const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const membership = new Map<string, { role: string; membershipActive: boolean }>([
    ["teacher", { role: "teacher", membershipActive: true }],
    ["admin", { role: "admin", membershipActive: true }],
    ["student", { role: "student", membershipActive: true }],
  ]);
  let lookups = 0;
  let serviceUnavailable = false;
  const handler = createStaffEntryFixture({
    issuer, audience, nowMs: () => now * 1000,
    async verifySignedAccessToken(token) {
      try {
        const verified = jwt.verify(token, keys.publicKey, {
          algorithms: ["RS256"], complete: true, clockTimestamp: now,
        });
        return verified.header.typ === "at+jwt" ? verified.payload : null;
      } catch { return null; }
    },
    async readSessionMembership(key) {
      lookups++;
      if (serviceUnavailable) throw new Error("fictional backend unavailable");
      const record = key.issuer === issuer && key.sessionId === "fixture-session"
        ? membership.get(key.subject) : undefined;
      return record ? { accountId: key.subject + "-id", sessionActive: true, ...record } : null;
    },
  });
  const issue = (subject: string, iat = now - 10, exp = now + 120) => jwt.sign({
    iss: issuer, aud: audience, sub: subject, sid: "fixture-session", iat, exp, role: "admin",
  }, keys.privateKey, { algorithm: "RS256", header: { alg: "RS256", typ: "at+jwt" } });

  const server = createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise<void>((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve())));
  const address = server.address();
  assert.ok(address && typeof address === "object");

  const origin = `http://127.0.0.1:${address.port}`;
  async function request(path: string, token?: string, method = "GET") {
    const response = await fetch(origin + path, {
      method, redirect: "manual", headers: token ? { Authorization: "Bearer " + token } : {},
    });
    return [response.status, await response.text(), response.headers.get("cache-control"), response.headers.get("location")];
  }
  const denied = [404, "Not found.\n", "no-store", null];
  const teacher = issue("teacher");
  const admin = issue("admin");
  const student = issue("student");

  assert.deepEqual(await request("/missing", admin), denied);
  assert.deepEqual(await request("/teacher"), denied);
  assert.deepEqual(await request("/admin"), denied);
  assert.deepEqual(await request("/admin", issue("admin", now - 60, now - 1)), denied);
  assert.deepEqual(await request("/admin", "not-a-token"), denied);
  assert.equal(lookups, 0, "unknown paths and invalid sessions never query membership");

  assert.deepEqual(await request("/teacher", teacher), [200, "Teacher workspace (fixture)\n", "no-store", null]);
  assert.deepEqual(await request("/admin", admin), [200, "Admin workspace (fixture)\n", "no-store", null]);
  for (const [path, token] of [["/teacher", student], ["/teacher", admin], ["/admin", teacher], ["/admin", student]]) {
    assert.deepEqual(await request(path, token), denied);
  }
  assert.deepEqual(await request("/admin", admin, "POST"), denied);
  membership.set("teacher", { role: "student", membershipActive: true });
  membership.set("admin", { role: "admin", membershipActive: false });
  assert.deepEqual(await request("/teacher", teacher), denied);
  assert.deepEqual(await request("/admin", admin), denied);
  membership.set("admin", { role: "admin", membershipActive: true });
  serviceUnavailable = true;
  assert.deepEqual(await request("/admin", admin), denied);
});
