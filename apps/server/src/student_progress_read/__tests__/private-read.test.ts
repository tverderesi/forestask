import assert from "node:assert/strict";
import { generateKeyPairSync, sign, verify } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { test, type TestContext } from "node:test";
import { createStudentIdentityBoundary, type StudentPrincipal } from "../../student_identity/principal";
import { changeAssignment, createAssignment } from "../../student-progress/assignments";
import { createPrivateReadHandler, fixturePath } from "../http";
import { createReadStudentProgress } from "../use-case";

const issuer = "https://identity.example.test/forestask";
const audience = "forestask-student-test";
const issuedAt = 1_800_000_000;
const alex = { accountId: "fixture-alex", role: "student" as const };
const sam = { accountId: "fixture-sam", role: "student" as const };
const alexTask = createAssignment(alex, "task-a", { title: "Alex fixture assignment", subject: "", due: null });
const pending = createAssignment(sam, "task-b", { title: "Sam fixture assignment", subject: "", due: null });
const samTask = changeAssignment(sam, pending, pending.version, { type: "setCompleted", completed: true }, new Date(issuedAt * 1000));

async function fixture(t: TestContext) {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  let now = issuedAt;
  let revoked = false;
  let outage = false;
  const readOwners: string[] = [];

  // Deliberately a test-only signed format, not a JWT verifier or production provider.
  function token(subject: string, role: string, expires = issuedAt + 60) {
    const claims = { iss: issuer, aud: audience, sub: subject, sid: "fixture-session", iat: issuedAt, exp: expires, role };
    const data = Buffer.from(JSON.stringify(claims)).toString("base64url");
    return data + "." + sign(null, Buffer.from(data), privateKey).toString("base64url");
  }

  const resolveStudent = createStudentIdentityBoundary({
    issuer, audience, nowMs: () => now * 1000,
    async verifySignedAccessToken(raw) {
      const parts = raw.split(".");
      const [data, signature] = parts;
      if (parts.length !== 2 || !data || !signature) return null;
      if (!verify(null, Buffer.from(data), publicKey, Buffer.from(signature, "base64url"))) return null;
      return JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as unknown;
    },
    async readSessionMembership({ issuer: actualIssuer, subject, sessionId }) {
      if (outage) throw new Error("internal fixture diagnostic");
      if (actualIssuer !== issuer || sessionId !== "fixture-session") return null;
      const account = subject === "alex" ? alex : subject === "sam" ? sam : null;
      if (!account) return null;
      return { ...account, sessionActive: !revoked, membershipActive: true };
    },
  });
  const read = createReadStudentProgress({
    resolveStudent,
    async readAssignmentsByOwner(owner) {
      readOwners.push(owner);
      // Intentionally return a stray row to prove viewProgress still scopes output.
      return [alexTask, samTask];
    },
  });
  const server = createServer(createPrivateReadHandler(read));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    server.closeAllConnections();
  }));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const request = (credential?: string, suffix = "", method = "GET") =>
    fetch("http://127.0.0.1:" + address.port + fixturePath + suffix, {
      method, headers: credential ? { Authorization: "Bearer " + credential } : {},
    });

  return { token, request, readOwners, expire: () => { now = issuedAt + 60; },
    revoke: () => { revoked = true; }, setOutage: (value: boolean) => { outage = value; } };
}

test("signed fixture sessions only read their own cards and XP; asserted roles and owner query are ignored", async (t) => {
  const f = await fixture(t);
  for (const [subject, id, xp] of [["alex", "task-a", 0], ["sam", "task-b", 100]] as const) {
    const res = await f.request(f.token(subject, "admin"));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    const body = await res.json() as { assignments: Array<{ id: string; ownerId?: string }>; xp: number };
    assert.deepEqual(body.assignments.map(a => a.id), [id]);
    assert.equal(body.assignments[0]?.ownerId, undefined);
    assert.equal(body.xp, xp);
  }
  assert.equal((await f.request(f.token("alex", "student"), "?owner=fixture-sam")).status, 404);
  assert.equal((await f.request(f.token("alex", "student"), "", "PATCH")).status, 405);
  assert.deepEqual(f.readOwners, [alex.accountId, sam.accountId]);
});

test("denies missing, rejected, revoked and expired credentials and retries sanitized outages", async (t) => {
  const f = await fixture(t);
  const credential = f.token("alex", "student");
  assert.equal((await f.request()).status, 401);
  assert.equal((await f.request("not-a-signed-fixture")).status, 401);
  assert.equal((await f.request(f.token("unlinked-owner", "student"))).status, 401);
  f.setOutage(true);
  const unavailable = await f.request(credential);
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { code: "UNAVAILABLE" });
  assert.deepEqual(f.readOwners, []);
  f.setOutage(false);
  assert.equal((await f.request(credential)).status, 200);
  f.expire();
  assert.equal((await f.request(credential)).status, 401);
  f.revoke();
  assert.equal((await f.request(f.token("alex", "student", issuedAt + 90))).status, 401);
  assert.deepEqual(f.readOwners, [alex.accountId]);
});

test("rejects a lookalike principal without calling the assignment port", async () => {
  let reads = 0;
  const read = createReadStudentProgress({
    resolveStudent: async () => alex as StudentPrincipal,
    readAssignmentsByOwner: async () => { reads++; return [alexTask]; },
  });
  await assert.rejects(read("test"), (error: unknown) => error instanceof Error && error.message === "FORBIDDEN");
  assert.equal(reads, 0);
});
