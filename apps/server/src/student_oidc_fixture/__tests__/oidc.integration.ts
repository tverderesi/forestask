import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:https";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { createStudentIdentityBoundary } from "../../student_identity/principal";
import { createAssignment, changeAssignment } from "../../student-progress/assignments";
import { createFixtureMongoStore } from "../../student_progress_write_fixture/mongo-store";
import { createReadStudentProgress } from "../../student_progress_read/use-case";
import { createLoopbackLogin } from "../loopback-login";

const clientId = "forestask-oidc-browser";
const audience = "forestask-student-api";
const people = { alex: { accountId: "fixture-alex", role: "student" as const },
  sam: { accountId: "fixture-sam", role: "student" as const } };
const alexCard = createAssignment(people.alex, "profile", { title: "Alex fixture assignment", subject: "", due: null });
const samCard = createAssignment(people.sam, "profile", { title: "Sam fixture assignment", subject: "", due: null });

async function fixture(t: TestContext, wrongNonce = false) {
  const tlsDir = process.env.FORESTASK_OIDC_TLS_FIXTURE;
  assert.ok(tlsDir, "Start with a disposable local certificate");
  const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...keys.publicKey.export({ format: "jwk" }), kid: "fixture-rsa", alg: "RS256", use: "sig" };
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  let issuer = "";
  let issued = Math.floor(Date.now() / 1000);
  const callbacks = new Map<string, { subject: keyof typeof people; nonce: string; challenge: string }>();
  const active = new Map<string, keyof typeof people>();
  let account: keyof typeof people = "alex";
  let exchanges = 0;
  let unsafeDiscovery = false;
  let invalidSignature = false;
  const signToken = (claims: object, typ: "JWT" | "at+jwt") => {
    const prefix = encode({ alg: "RS256", typ, kid: jwk.kid }) + "." + encode(claims);
    const signature = sign("RSA-SHA256", Buffer.from(prefix), keys.privateKey);
    if (invalidSignature) signature[0] ^= 1;
    return prefix + "." + signature.toString("base64url");
  };
  const errors: unknown[] = [];
  const server = createServer({
    key: readFileSync(join(tlsDir, "key.pem")),
    cert: readFileSync(join(tlsDir, "cert.pem")),
  }, async (req, res) => {
    const respond = (status: number, value: object) => res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(value));
    try {
      const url = new URL(req.url ?? "/", issuer);
      const callback = issuer + "/callback";
      if (req.method === "GET" && url.pathname === "/.well-known/openid-configuration") {
        respond(200, {
          issuer, authorization_endpoint: issuer + "/authorize", token_endpoint: issuer + "/token",
          jwks_uri: unsafeDiscovery ? "https://outside.example.test/jwks" : issuer + "/jwks",
          code_challenge_methods_supported: ["S256"],
        });
      } else if (req.method === "GET" && url.pathname === "/jwks") {
        respond(200, { keys: [jwk] });
      } else if (req.method === "GET" && url.pathname === "/authorize") {
        const { client_id, redirect_uri, code_challenge_method, code_challenge, response_type, nonce, state } = Object.fromEntries(url.searchParams);
        assert.equal(client_id, clientId);
        assert.equal(redirect_uri, callback);
        assert.equal(response_type, "code");
        assert.equal(code_challenge_method, "S256");
        assert.ok(state && nonce && code_challenge);
        const code = randomBytes(24).toString("base64url");
        callbacks.set(code, { subject: account, nonce, challenge: code_challenge });
        const to = new URL(callback);
        to.search = new URLSearchParams({ code, state }).toString();
        res.writeHead(302, { Location: to.href }).end();
      } else if (req.method === "POST" && url.pathname === "/token") {
        exchanges++;
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 8192) throw new Error("Fixture request too large");
        }
        const input = new URLSearchParams(body);
        const code = input.get("code") ?? "";
        const grant = callbacks.get(code);
        callbacks.delete(code);
        const actual = createHash("sha256").update(input.get("code_verifier") ?? "").digest("base64url");
        if (!grant || input.get("grant_type") !== "authorization_code" || input.get("client_id") !== clientId ||
            input.get("redirect_uri") !== callback || actual !== grant.challenge) {
          respond(400, { error: "invalid_grant" });
          return;
        }
        const sid = randomBytes(16).toString("base64url");
        active.set(sid, grant.subject);
        const shared = { iss: issuer, sub: grant.subject, sid, iat: issued, exp: issued + 60 };
        respond(200, { token_type: "Bearer",
          id_token: signToken({ ...shared, aud: clientId, nonce: wrongNonce ? "other-attempt" : grant.nonce }, "JWT"),
          access_token: signToken({ ...shared, aud: audience, role: "admin" }, "at+jwt"),
        });
      } else {
        respond(404, {});
      }
    } catch (error) {
      errors.push(error);
      respond(500, {});
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    });
    assert.deepEqual(errors, []);
  });
  const address = server.address();
  assert.ok(address && typeof address === "object");
  issuer = "https://127.0.0.1:" + address.port;
  const options = { issuer, callback: issuer + "/callback", clientId, audience, now: () => issued * 1000 };
  const describe = (send?: typeof fetch) => createLoopbackLogin({ ...options, send });
  const authorize = async (from: URL) => {
    const redirect = await fetch(from, { redirect: "manual" });
    assert.equal(redirect.status, 302);
    return new URL(redirect.headers.get("location") ?? "");
  };
  return {
    describe, authorize, options,
    select: (next: keyof typeof people) => { account = next; },
    revoke: (sid: string) => active.delete(sid),
    expire: () => { issued += 60; },
    injectUnsafeDiscovery: () => { unsafeDiscovery = true; },
    corruptSignatures: () => { invalidSignature = true; },
    exchanges: () => exchanges,
    active,
  };
}

test("two OIDC fixture sessions sign in with PKCE, reach only their own progress, and revoke or expire", async (t) => {
  const f = await fixture(t);
  const login = await f.describe();
  const a = login.newSession();
  const b = login.newSession();
  const aSession = await a.finish(await f.authorize(a.begin()));
  f.select("sam");
  const bSession = await b.finish(await f.authorize(b.begin()));
  const resolveStudent = createStudentIdentityBoundary({
    issuer: f.options.issuer, audience, nowMs: f.options.now,
    verifySignedAccessToken: async (token) => login.verifySignedAccessToken(token),
    readSessionMembership: async ({ subject, sessionId }) => {
      const person = f.active.get(sessionId);
      return person && subject === person ? { ...people[person], sessionActive: true, membershipActive: true } : null;
    },
  });
  const read = createReadStudentProgress({ resolveStudent,
    readAssignmentsByOwner: async (id) => {
      const complete = changeAssignment(people.sam, samCard, samCard.version, { type: "setCompleted", completed: true }, new Date(f.options.now()));
      return [alexCard, complete].filter((card) => card.ownerId === id);
    },
  });
  assert.deepEqual((await read(aSession.accessToken)).assignments.map(({ title }) => title), ["Alex fixture assignment"]);
  assert.deepEqual((await read(bSession.accessToken)).assignments.map(({ title }) => title), ["Sam fixture assignment"]);
  assert.equal((await read(bSession.accessToken)).xp, 100);
  f.revoke(aSession.sessionId);
  await assert.rejects(read(aSession.accessToken), { code: "FORBIDDEN" });
  assert.ok(await resolveStudent(bSession.accessToken));
  f.expire();
  await assert.rejects(read(bSession.accessToken), { code: "FORBIDDEN" });
});

test("a still-valid OIDC token cannot read assignments after server-side student access is removed", async (t) => {
  const f = await fixture(t);
  const login = await f.describe();
  const alex = login.newSession();
  const a = await alex.finish(await f.authorize(alex.begin()));
  f.select("sam");
  const sam = login.newSession();
  const b = await sam.finish(await f.authorize(sam.begin()));

  let alexRole = "student";
  let alexMembershipActive = true;
  const ownerReads: string[] = [];
  const resolveStudent = createStudentIdentityBoundary({
    issuer: f.options.issuer, audience, nowMs: f.options.now,
    verifySignedAccessToken: async (token) => login.verifySignedAccessToken(token),
    readSessionMembership: async ({ subject, sessionId }) => {
      const person = f.active.get(sessionId);
      if (!person || subject !== person) return null;
      return {
        accountId: people[person].accountId,
        role: person === "alex" ? alexRole : "student",
        membershipActive: person !== "alex" || alexMembershipActive,
        sessionActive: true,
      };
    },
  });
  const read = createReadStudentProgress({
    resolveStudent,
    readAssignmentsByOwner: async (id) => {
      ownerReads.push(id);
      return [alexCard, samCard].filter((card) => card.ownerId === id);
    },
  });

  assert.equal((await read(a.accessToken)).assignments[0]?.title, "Alex fixture assignment");
  alexRole = "teacher";
  assert.ok(await login.verifySignedAccessToken(a.accessToken));
  await assert.rejects(read(a.accessToken), { code: "FORBIDDEN" });
  alexRole = "admin";
  await assert.rejects(read(a.accessToken), { code: "FORBIDDEN" });
  alexRole = "student";
  alexMembershipActive = false;
  await assert.rejects(read(a.accessToken), { code: "FORBIDDEN" });
  assert.equal((await read(b.accessToken)).assignments[0]?.title, "Sam fixture assignment");
  assert.deepEqual(ownerReads, ["fixture-alex", "fixture-sam"]);
});

test("state is tied to its browser attempt and exchanged only once", async (t) => {
  const f = await fixture(t);
  const browser = (await f.describe()).newSession();
  const callback = await f.authorize(browser.begin());
  const wrongState = new URL(callback);
  wrongState.searchParams.set("state", "different-browser");
  await assert.rejects(browser.finish(wrongState), /Invalid fixture callback/);
  assert.equal(f.exchanges(), 0);
  const second = await f.authorize(browser.begin());
  await browser.finish(second);
  await assert.rejects(browser.finish(second), /Invalid fixture callback/);
  assert.equal(f.exchanges(), 1);
});

test("the loopback issuer rejects a wrong verifier, and the client rejects a mismatched signed nonce", async (t) => {
  const f = await fixture(t, true);
  const wrongPkce: typeof fetch = (url, init) => {
    if (init?.body instanceof URLSearchParams) init.body.set("code_verifier", "not-the-browser-verifier");
    return fetch(url, init);
  };
  const wrongBrowser = (await f.describe(wrongPkce)).newSession();
  await assert.rejects(wrongBrowser.finish(await f.authorize(wrongBrowser.begin())), /fixture request failed/);
  const browser = (await f.describe()).newSession();
  await assert.rejects(browser.finish(await f.authorize(browser.begin())), /session claims do not match/);
});

test("rejects invalid signatures and off-loopback discovery before making unsafe requests", async (t) => {
  const f = await fixture(t);
  const browser = (await f.describe()).newSession();
  f.corruptSignatures();
  await assert.rejects(browser.finish(await f.authorize(browser.begin())), /Invalid fixture signature/);
  f.injectUnsafeDiscovery();
  await assert.rejects(f.describe(), /HTTPS loopback/);
  await assert.rejects(createLoopbackLogin({ ...f.options, issuer: "https://outside.example.test" }), /HTTPS loopback/);
});

test("OIDC fixture tokens reach only the correct owner in disposable Mongo after reconnect", {
  skip: !process.env.MIGRATION_REHEARSAL_PORT && "Disposable replica-set integration runs in CI",
}, async (t) => {
  const port = Number(process.env.MIGRATION_REHEARSAL_PORT);
  assert.ok(Number.isSafeInteger(port) && port >= 1024 && port <= 65535);
  const { mongo } = await import("mongoose");
  const uri = "mongodb://127.0.0.1:" + port + "/?replicaSet=forestask-migration-ci&directConnection=true";
  const first = new mongo.MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  const reopened = new mongo.MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  t.after(() => Promise.all([first.close(), reopened.close()]));
  await first.connect();
  const hello = await first.db("admin").command({ hello: 1 });
  assert.equal(hello.setName, "forestask-migration-ci");
  const db = "forestask_progress_fixture_" + randomBytes(12).toString("hex");
  const f = await fixture(t);
  const login = await f.describe();
  const resolveStudent = createStudentIdentityBoundary({
    issuer: f.options.issuer, audience, nowMs: f.options.now,
    verifySignedAccessToken: async (token) => login.verifySignedAccessToken(token),
    readSessionMembership: async ({ subject, sessionId }) => {
      const person = f.active.get(sessionId);
      return person && subject === person ? { ...people[person], sessionActive: true, membershipActive: true } : null;
    },
  });
  const initial = await createFixtureMongoStore(first.db(db), { resolveStudent });
  const alex = login.newSession();
  const withAlex = await alex.finish(await f.authorize(alex.begin()));
  await initial.create(withAlex.accessToken, "written-by-alex", { title: "Alex local fixture task", subject: "", due: null });
  await initial.change(withAlex.accessToken, "written-by-alex", 1, { type: "setCompleted", completed: true });
  await first.close();
  await reopened.connect();
  const second = await createFixtureMongoStore(reopened.db(db), { resolveStudent });
  f.select("sam");
  const sam = login.newSession();
  const withSam = await sam.finish(await f.authorize(sam.begin()));
  assert.deepEqual(await second.list(withSam.accessToken), { assignments: [], xp: 0, trees: 0 });
  await assert.rejects(second.change(withSam.accessToken, "written-by-alex", 2, { type: "delete" }), { code: "NOT_FOUND" });
  f.revoke(withAlex.sessionId);
  await assert.rejects(second.list(withAlex.accessToken), { code: "FORBIDDEN" });
  f.select("alex");
  const alexAgain = await alex.finish(await f.authorize(alex.begin()));
  const owned = await second.list(alexAgain.accessToken);
  assert.equal(owned.assignments[0]?.title, "Alex local fixture task");
  assert.equal(owned.xp, 100);
  assert.equal(owned.trees, 1);
});
