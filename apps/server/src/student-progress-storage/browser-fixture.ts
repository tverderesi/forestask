import assert from "node:assert/strict";
import { generateKeyPairSync, type KeyObject } from "node:crypto";
import { createRequire } from "node:module";
import mongoose from "mongoose";
import { createStudentIdentityBoundary } from "../student-identity/principal";
import { createStudentProgressHttpHandler } from "../student-progress-http/handler";
import { createMongoStudentProgress } from "./mongo-assignments";

const jwt = createRequire(import.meta.url)("jsonwebtoken") as {
  sign(payload: object, key: KeyObject, options: { algorithm: "RS256"; header: { alg: "RS256"; typ: "at+jwt" } }): string;
  verify(token: string, key: KeyObject, options: { algorithms: ["RS256"]; complete: true }): {
    header: { typ?: string }; payload: unknown;
  };
};

// Used only by the opt-in local browser harness. No external hosts, configured
// credentials, production server imports, or reads from an existing collection.
export async function startProgressFixture(port: string | undefined) {
  assert.ok(port && /^\d{1,5}$/.test(port) && Number(port) >= 1024 && Number(port) <= 65535);
  const client = new mongoose.mongo.MongoClient(`mongodb://127.0.0.1:${port}/?directConnection=true`, {
    serverSelectionTimeoutMS: 5000,
  });
  try {
    await client.connect();
    const db = client.db("forestask_student_progress");
    assert.deepEqual(await db.listCollections().toArray(), [], "Fixture requires a brand-new database.");
    const issuer = "https://identity.forestask.test";
    const audience = "forestask-student-api";
    const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const accountIds = new Map([
      ["fixture-alice:mobile", "account-1"],
      ["fixture-alice:desktop", "account-1"],
      ["fixture-bob:desktop", "account-2"],
    ]);
    const resolveStudent = createStudentIdentityBoundary({
      issuer, audience,
      async verifySignedAccessToken(token) {
        try {
          const result = jwt.verify(token, publicKey, { algorithms: ["RS256"], complete: true });
          return result.header.typ === "at+jwt" ? result.payload : null;
        } catch { return null; }
      },
      async readSessionMembership({ issuer: sessionIssuer, subject, sessionId }) {
        const accountId = sessionIssuer === issuer ? accountIds.get(subject + ":" + sessionId) : undefined;
        return accountId ? { accountId, role: "student", sessionActive: true, membershipActive: true } : null;
      },
    });
    const now = Math.floor(Date.now() / 1000);
    const issue = (sub: string, sid: string, exp = now + 300) => jwt.sign(
      { iss: issuer, aud: audience, sub, sid, iat: Math.min(exp - 1, now), exp },
      privateKey, { algorithm: "RS256", header: { alg: "RS256", typ: "at+jwt" } },
    );
    const tokens = {
      alice: issue("fixture-alice", "mobile"),
      otherAlice: issue("fixture-alice", "desktop"),
      bob: issue("fixture-bob", "desktop"),
      expired: issue("fixture-alice", "mobile", now - 1),
    };
    const progress = await createMongoStudentProgress(db, { resolveStudent });
    await Promise.all([
      progress.create(tokens.alice, "same-id", { title: "Alice’s chapter", subject: "", due: null }),
      progress.create(tokens.bob, "same-id", { title: "Bob’s practice", subject: "", due: null }),
    ]);
    return {
      handler: createStudentProgressHttpHandler(progress), tokens,
      revokeAliceMobile: () => accountIds.delete("fixture-alice:mobile"),
      close: () => client.close(),
    };
  } catch (error) {
    await client.close();
    throw error;
  }
}
