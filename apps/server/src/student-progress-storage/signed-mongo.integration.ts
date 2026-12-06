import assert from "node:assert/strict";
import { generateKeyPairSync, type KeyObject } from "node:crypto";
import { createRequire } from "node:module";
import { test } from "node:test";
import mongoose from "mongoose";
import { createStudentIdentityBoundary } from "../student-identity/principal";
import { createMongoStudentProgress } from "./mongo-assignments";

const jwt = createRequire(import.meta.url)("jsonwebtoken") as {
  sign(payload: object, key: KeyObject, options: { algorithm: "RS256"; header: { alg: "RS256"; typ: string } }): string;
  verify(token: string, key: KeyObject, options: { algorithms: ["RS256"]; complete: true }): {
    header: { typ?: string }; payload: unknown;
  };
};

test("signed student sessions isolate progress across Mongo clients and survive reconnects", async () => {
  // This test accepts only a port on localhost, never a deployment URI.
  const port = process.env.FORESTASK_TEST_MONGO_PORT;
  assert.ok(port && /^[0-9]{1,5}$/.test(port) && +port >= 1024 && +port <= 65535);
  const uri = `mongodb://127.0.0.1:${port}/?directConnection=true`;
  const databaseName = "forestask_student_progress";
  const client = () => new mongoose.mongo.MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  const first = client();
  const second = client();
  const reopened = client();
  try {
    await Promise.all([first.connect(), second.connect()]);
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
    const issue = (sub: string, sid: string, key = signing.privateKey, typ = "at+jwt") => {
      const iat = Math.floor(Date.now() / 1000);
      return jwt.sign({ iss: issuer, aud: audience, sub, sid, iat, exp: iat + 300, role: "admin" },
        key, { algorithm: "RS256", header: { alg: "RS256", typ } });
    };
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
        const accountId = sessionIssuer === issuer ? accounts.get(`${subject}/${sessionId}`) : undefined;
        return accountId ? { accountId, role: "student", sessionActive: true, membershipActive: true } : null;
      },
    });
    const laptop = await createMongoStudentProgress(db, { resolveStudent });
    const phone = await createMongoStudentProgress(second.db(databaseName), { resolveStudent });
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
    const afterReconnect = await createMongoStudentProgress(reopened.db(databaseName), { resolveStudent });
    const alice = await afterReconnect.list(alicePhone);
    assert.equal(alice.assignments.length, 2);
    assert.equal(alice.assignments.find(({ id }) => id === "same-id")?.version, 2);
    assert.equal(alice.xp, 100);
    assert.equal(alice.trees, 1);
    accounts.delete("alice/phone");
    await assert.rejects(afterReconnect.change(alicePhone, "same-id", 2, { type: "delete" }), { code: "FORBIDDEN" });
    assert.deepEqual(await afterReconnect.list(aliceLaptop), alice);
  } finally {
    await Promise.all([first.close(), second.close(), reopened.close()]);
  }
});
