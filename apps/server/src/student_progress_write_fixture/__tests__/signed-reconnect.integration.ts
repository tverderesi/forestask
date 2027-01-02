import "../../student_password_auth/__tests__/browser-rehearsal.integration";
import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID, type KeyObject } from "node:crypto";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { once } from "node:events";
import { createFixtureWriteHandler } from "../http";
import { createFixtureProgressService } from "../../../../vite/src/features/private_progress_fixture/service";
import { test } from "node:test";
import mongoose from "mongoose";
import { createStudentIdentityBoundary } from "../../student_identity/principal";
import { createFixtureMongoStore } from "../mongo-store";
import { browserFixtureConfig, verifyBrowserProgress } from "./fixture-browser-proof";

const jwt = createRequire(import.meta.url)("jsonwebtoken") as {
  sign(payload: object, key: KeyObject, options: { algorithm: "RS256"; header: { alg: "RS256"; typ: string } }): string;
  verify(token: string, key: KeyObject, options: { algorithms: ["RS256"]; complete: true }): {
    header: { typ?: string }; payload: unknown;
  };
};

test("signed student sessions isolate progress across Mongo clients and survive reconnects", async (context) => {
  // This test accepts only a port on localhost, never a deployment URI.
  const port = process.env.MIGRATION_REHEARSAL_PORT;
  assert.ok(port && /^[0-9]{1,5}$/.test(port) && +port >= 1024 && +port <= 65535);
  const uri = `mongodb://127.0.0.1:${port}/?replicaSet=forestask-migration-ci&directConnection=true`;
  const databaseName = "forestask_progress_fixture_" + randomUUID().replaceAll("-", "");
  const client = () => new mongoose.mongo.MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  const first = client();
  const second = client();
  const reopened = client();
  try {
    await Promise.all([first.connect(), second.connect()]);
    const hello = await first.db("admin").command({ hello: 1 });
    assert.equal(hello.setName, "forestask-migration-ci", "expected our disposable replica set");
    const db = first.db(databaseName);
    assert.deepEqual(await db.listCollections().toArray(), [], "requires a new, dedicated test database");

    const issuer = "https://identity.forestask.test";
    const audience = "forestask-student-api";
    const signing = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const foreign = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const accounts = new Map([
      ["alice/laptop", "mock-account-alice"],
      ["alice/phone", "mock-account-alice"],
      ["bob/phone", "mock-account-bob"],
    ]);
    const issue = (sub: string, sid: string, key = signing.privateKey, typ = "at+jwt", ttl = 300) => {
      const iat = Math.floor(Date.now() / 1000);
      return jwt.sign({ iss: issuer, aud: audience, sub, sid, iat, exp: iat + ttl, role: "admin" },
        key, { algorithm: "RS256", header: { alg: "RS256", typ } });
    };
    let identityDown = false;
    let aliceAccess = { role: "student", membershipActive: true };
    const resolveStudent = createStudentIdentityBoundary({
      issuer, audience,
      // Test fixture only: verify generated signatures with the installed
      // verifier. Production provider and its token contract are not wired.
      async verifySignedAccessToken(token) {
        try {
          const verified = jwt.verify(token, signing.publicKey, { algorithms: ["RS256"], complete: true });
          return verified.header.typ === "at+jwt" ? verified.payload : null;
        } catch {
          return null;
        }
      },
      async readSessionMembership({ issuer: sessionIssuer, subject, sessionId }) {
        if (identityDown) throw new Error("fixture service outage");
        const accountId = sessionIssuer === issuer ? accounts.get(`${subject}/${sessionId}`) : undefined;
        if (!accountId) return null;
        const access = subject === "alice" ? aliceAccess : { role: "student", membershipActive: true };
        return { accountId, sessionActive: true, ...access };
      },
    });
    const laptop = await createFixtureMongoStore(db, { resolveStudent });
    const phone = await createFixtureMongoStore(second.db(databaseName), { resolveStudent });
    const aliceLaptop = issue("alice", "laptop");
    const alicePhone = issue("alice", "phone");
    const bobPhone = issue("bob", "phone");
    await assert.rejects(laptop.list(issue("alice", "laptop", foreign.privateKey)), { code: "FORBIDDEN" });
    await assert.rejects(laptop.list(issue("alice", "laptop", signing.privateKey, "JWT")), { code: "FORBIDDEN" });

    const info = { subject: "Math", due: null };
    await laptop.create(aliceLaptop, "alice-only", { ...info, title: "Alice's private assignment" });
    await assert.rejects(phone.change(bobPhone, "alice-only", 1, { type: "setCompleted", completed: true }), { code: "NOT_FOUND" });
    await Promise.all([
      laptop.create(aliceLaptop, "same-id", { ...info, title: "Alice's copy" }),
      phone.create(bobPhone, "same-id", { ...info, title: "Bob's copy" }),
    ]);
    await assert.rejects(phone.create(alicePhone, "same-id", { ...info, title: "Duplicate" }), { code: "CONFLICT" });

    const complete = { type: "setCompleted", completed: true } as const;
    const changes = await Promise.allSettled([
      laptop.change(aliceLaptop, "same-id", 1, complete),
      phone.change(alicePhone, "same-id", 1, complete),
    ]);
    assert.equal(changes.filter(({ status }) => status === "fulfilled").length, 1);
    const loser = changes.find((result) => result.status === "rejected");
    assert.equal(loser?.reason?.code, "CONFLICT");
    assert.deepEqual(await phone.change(alicePhone, "same-id", 2, complete), { id: "same-id", version: 2 });
    const bob = await phone.list(bobPhone);
    assert.deepEqual(bob.assignments.map(({ title }) => title), ["Bob's copy"]);
    assert.equal(bob.xp, 0);
    assert.equal(bob.trees, 0);

    await Promise.all([first.close(), second.close()]);
    await reopened.connect();
    const afterReconnect = await createFixtureMongoStore(reopened.db(databaseName), { resolveStudent });
    const alice = await afterReconnect.list(alicePhone);
    assert.equal(alice.assignments.length, 2);
    assert.equal(alice.assignments.find(({ id }) => id === "same-id")?.version, 2);
    assert.equal(alice.xp, 100);
    assert.equal(alice.trees, 1);
    accounts.delete("alice/phone");
    await assert.rejects(afterReconnect.change(alicePhone, "same-id", 2, { type: "delete" }), { code: "FORBIDDEN" });
    assert.deepEqual(await afterReconnect.list(aliceLaptop), alice);

    const server = createServer({ requestTimeout: 5000 }, createFixtureWriteHandler(afterReconnect));
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const address = server.address();
      assert.ok(address && typeof address !== "string");
      const endpoint = `http://127.0.0.1:${address.port}/student/progress/assignments`;
      const request = async (status: number, token?: string, method = "GET", path = "", body?: unknown) => {
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        if (body !== undefined) headers["Content-Type"] = "application/json";
        const url = path === "/student/progress/grove" ? new URL(path, endpoint) : endpoint + path;
        const response = await fetch(url, {
          method, headers, body: body === undefined ? undefined : JSON.stringify(body),
        });
        assert.equal(response.status, status);
        assert.equal(response.headers.get("cache-control"), "no-store");
        return response.json();
      };

      assert.deepEqual(await request(401), { code: "UNAUTHENTICATED" });
      assert.deepEqual(await request(401, alicePhone), { code: "UNAUTHENTICATED" });
      accounts.set("alice/phone", "mock-account-alice");
      assert.deepEqual(await request(400, alicePhone, "POST", "", {
        id: "http-test", title: "Attempt to set owner", ownerId: "mock-account-bob",
      }), { code: "INVALID_INPUT" });
      assert.deepEqual(await request(413, alicePhone, "POST", "", {
        id: "http-test", title: "z".repeat(5000),
      }), { code: "BODY_TOO_LARGE" });
      assert.deepEqual(await request(201, alicePhone, "POST", "", {
        id: "http-test", title: "HTTP-only assignment",
      }), { id: "http-test", version: 1 });
      const mutation = { expectedVersion: 1, ...complete };
      const absent = await request(404, bobPhone, "PATCH", "/missing", mutation);
      assert.deepEqual(await request(404, bobPhone, "PATCH", "/http-test", mutation), absent);
      assert.deepEqual(await request(200, aliceLaptop, "PATCH", "/http-test", mutation),
        { id: "http-test", version: 2 });
      assert.deepEqual(await request(409, alicePhone, "PATCH", "/http-test", mutation), { code: "CONFLICT" });
      const synced = await request(200, alicePhone);
      assert.equal(synced.xp, alice.xp + 100);
      assert.equal(synced.assignments.find(({ id }: { id: string }) => id === "http-test")?.version, 2);
      assert.deepEqual(await request(200, bobPhone), bob);

      const deletion = await request(200, aliceLaptop, "PATCH", "/http-test", { type: "delete", expectedVersion: 2 });
      assert.equal((await request(200, alicePhone)).xp, alice.xp);
      await request(200, alicePhone, "PATCH", "/http-test", { type: "restore", expectedVersion: deletion.version });
      assert.equal((await request(200, aliceLaptop)).xp, alice.xp + 100);
      // Exercise the same service the future fixture UI will call. Node fetch
      // has no document origin; this test adapts only our actual loopback host.
      const send: typeof fetch = (url, init) => fetch(new URL(String(url), endpoint), init);
      const aliceClient = createFixtureProgressService(aliceLaptop, send);
      const bobClient = createFixtureProgressService(bobPhone, send);
      const expiredClient = createFixtureProgressService(issue("alice", "phone", foreign.privateKey), send);
      const signal = new AbortController().signal;
      const initial = await aliceClient.read(signal);
      const row = initial.assignments.find(({ id }) => id === "http-test");
      assert.ok(row?.completedAt);
      const completion = { id: row.id, expectedVersion: row.version, completed: false };
      await assert.rejects(bobClient.setCompleted(completion, signal), { reason: "stale" });
      await assert.rejects(expiredClient.read(signal), { reason: "expired" });
      const reopenedReceipt = await aliceClient.setCompleted(completion, signal);
      const freshClient = createFixtureProgressService(alicePhone, send);
      assert.equal((await freshClient.read(signal)).xp, alice.xp);
      await assert.rejects(freshClient.setCompleted(completion, signal), { reason: "stale" });
      const done = { ...completion, expectedVersion: reopenedReceipt.version, completed: true };
      const completed = await freshClient.setCompleted(done, signal);
      assert.equal((await aliceClient.read(signal)).xp, alice.xp + 100);
      await assert.rejects(aliceClient.setCompleted(done, signal), { reason: "stale" });
      assert.deepEqual(await aliceClient.setCompleted({ ...done, expectedVersion: completed.version }, signal), completed);
      assert.equal((await freshClient.read(signal)).xp, alice.xp + 100);
      assert.deepEqual(await bobClient.read(signal), bob);
      await context.test("signed grove edits survive another session without granting XP", async () => {
        const grove = "/student/progress/grove";
        const patch = (token: string, expectedVersion: number, slot: number, plot: number) =>
          request(200, token, "PATCH", grove, { expectedVersion, slot, plot });
        await request(401, issue("alice", "phone", signing.privateKey, "at+jwt", -1), "GET", grove);
        await request(400, alicePhone, "PATCH", grove, { expectedVersion: 0, slot: 0, plot: 3, ownerId: "mock-account-bob", xp: 999 });
        await request(400, bobPhone, "PATCH", grove, { expectedVersion: 0, slot: 0, plot: 3 });
        await request(400, alicePhone, "PATCH", grove, { expectedVersion: 0, slot: 1, plot: 7 });
        assert.deepEqual(await request(200, aliceLaptop, "GET", grove), { version: 0, plots: [0] });

        await request(201, aliceLaptop, "POST", "", { id: "third-for-grove", title: "Third task" });
        await request(200, aliceLaptop, "PATCH", "/third-for-grove", { expectedVersion: 1, ...complete });

        const secondDevice = client();
        const firstMoves = await (async () => {
          try {
            await secondDevice.connect();
            const independent = await createFixtureMongoStore(secondDevice.db(databaseName), { resolveStudent });
            return await Promise.allSettled([
              afterReconnect.grove.move(aliceLaptop, { expectedVersion: 0, slot: 1, plot: 7 }),
              independent.grove.move(alicePhone, { expectedVersion: 0, slot: 1, plot: 8 }),
            ]);
          } finally {
            await secondDevice.close();
          }
        })();
        assert.equal(firstMoves.filter((move) => move.status === "fulfilled").length, 1);
        for (const rejected of firstMoves.filter((move) => move.status === "rejected")) {
          assert.equal(rejected.reason.code, "CONFLICT");
        }
        const fromPhone = await request(200, issue("alice", "phone"), "GET", grove);
        assert.equal(fromPhone.version, 1);
        assert.equal(fromPhone.plots[0], 0);
        assert.ok(fromPhone.plots[1] === 7 || fromPhone.plots[1] === 8);
        const aliceBefore = await request(200, alicePhone);
        const bobBefore = await request(200, bobPhone);
        const bobGroveBefore = await request(200, bobPhone, "GET", grove);
        const signedClaims = jwt.verify(alicePhone, signing.publicKey, { algorithms: ["RS256"], complete: true });
        assert.equal(signedClaims.header.typ, "at+jwt");
        for (const access of [
          { role: "teacher", membershipActive: true },
          { role: "admin", membershipActive: true },
          { role: "student", membershipActive: false },
        ]) {
          aliceAccess = access;
          assert.deepEqual(await request(401, alicePhone, "PATCH", grove, {
            expectedVersion: fromPhone.version, slot: 1, plot: 6,
          }), { code: "UNAUTHENTICATED" });
          assert.deepEqual(await request(401, alicePhone, "PATCH", "/third-for-grove", {
            expectedVersion: 2, type: "setCompleted", completed: false,
          }), { code: "UNAUTHENTICATED" });
          assert.deepEqual(await request(200, bobPhone), bobBefore);
          assert.deepEqual(await request(200, bobPhone, "GET", grove), bobGroveBefore);
        }
        aliceAccess = { role: "student", membershipActive: true };
        assert.deepEqual(await request(200, alicePhone), aliceBefore);
        assert.deepEqual(await request(200, alicePhone, "GET", grove), fromPhone);
        const savedPlot = fromPhone.plots[1];
        assert.deepEqual(await patch(aliceLaptop, 1, 1, savedPlot), fromPhone);
        assert.deepEqual(await request(409, alicePhone, "PATCH", grove, { expectedVersion: 0, slot: 1, plot: 6 }),
          { code: "CONFLICT" });
        assert.deepEqual(await request(200, bobPhone, "GET", grove), { version: 0, plots: [] });
        assert.equal((await request(200, alicePhone)).xp, 300);

        await request(200, aliceLaptop, "PATCH", "/third-for-grove", { expectedVersion: 2, type: "setCompleted", completed: false });
        assert.deepEqual(await request(200, alicePhone, "GET", grove), { version: 1, plots: [0] });
        await request(200, aliceLaptop, "PATCH", "/third-for-grove", { expectedVersion: 3, ...complete });
        assert.deepEqual(await request(200, alicePhone, "GET", grove), fromPhone);
        await request(200, aliceLaptop, "PATCH", "/third-for-grove", { expectedVersion: 4, type: "setCompleted", completed: false });
        assert.deepEqual(await patch(aliceLaptop, 1, 0, savedPlot), { version: 2, plots: [savedPlot] });
        await request(200, aliceLaptop, "PATCH", "/third-for-grove", { expectedVersion: 5, ...complete });
        assert.deepEqual(await request(200, alicePhone, "GET", grove), { version: 2, plots: [savedPlot, 0] });
        assert.equal((await request(200, alicePhone)).xp, 300);
      });

      const browserConfig = browserFixtureConfig(process.env);
      if (browserConfig) {
        await context.test("two 390px browsers verify signed grove placement through disposable MongoDB", async () => {
          for (const sid of ["first", "reconnected", "refreshed", "alternate"]) {
            accounts.set(`browser-alice/${sid}`, "mock-browser-account-a");
          }
          accounts.set("browser-bob/first", "mock-browser-account-b");
          const a = ["first", "reconnected", "refreshed"].map((sid) => issue("browser-alice", sid));
          const b = issue("browser-bob", "first");
          await afterReconnect.create(a[0], "same-browser-id", { ...info, title: "Alice's signed assignment" });
          await afterReconnect.create(b, "same-browser-id", { ...info, title: "Bob's signed assignment" });
          await verifyBrowserProgress(browserConfig, new URL(endpoint), {
            a, b: [b], alternate: issue("browser-alice", "alternate"), expired: issue("browser-alice", "reconnected", signing.privateKey, "at+jwt", -1),
          });
          const [aliceBrowser, bobBrowser] = await Promise.all([
            afterReconnect.list(a[2]), afterReconnect.list(b),
          ]);
          assert.equal(aliceBrowser.assignments[0].version, 4);
          assert.equal(aliceBrowser.xp, 100);
          assert.equal(bobBrowser.assignments[0].version, 2);
          assert.equal(bobBrowser.xp, 100);
          assert.deepEqual(await afterReconnect.grove.read(a[2]), { version: 2, plots: [8] });
          assert.deepEqual(await afterReconnect.grove.read(b), { version: 0, plots: [0] });
        });
      }
      identityDown = true;
      assert.deepEqual(await request(503, alicePhone), { code: "UNAVAILABLE" });
    } finally {
      const closed = once(server, "close");
      server.close();
      await closed;
    }
  } finally {
    await Promise.all([first.close(), second.close(), reopened.close()]);
  }
});
