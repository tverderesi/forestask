import assert from "node:assert/strict";
import test from "node:test";
import type { mongo } from "mongoose";
import { createStudentIdentityBoundary, type StudentPrincipal } from "../student-identity/principal";
import { AssignmentError, type Assignment } from "../student-progress/assignments";
import { createMongoStudentProgress } from "./mongo-assignments";

const alice = "Alice";
const bob = "alice"; // The database must treat these distinct opaque IDs as different owners.
const details = { title: "Read the chapter", subject: "", due: null };
const completed = { type: "setCompleted", completed: true } as const;
const fixedTime = new Date("2026-01-20T12:00:00Z");
const nextTime = new Date("2026-01-20T12:00:01Z");

const withCode = (code: AssignmentError["code"]) => (error: unknown) =>
  error instanceof AssignmentError && error.code === code;

function fakeMongo(name = "forestask_student_progress") {
  type Key = Readonly<{ ownerId: string; id: string; version?: number }>;
  const rows = new Map<string, Assignment>();
  const key = ({ ownerId, id }: Key) => JSON.stringify([ownerId, id]);
  const accesses: unknown[] = [];
  let comparisonHook: (() => Promise<void>) | undefined;
  const collection = {
    async createIndex(fields: unknown, options: unknown) {
      accesses.push(["index", fields, options]);
    },
    find(filter: { ownerId: string; deletedAt: null }, opts: unknown) {
      accesses.push(["find", filter, opts]);
      return {
        sort(sort: { id: 1 }) {
          assert.deepEqual(sort, { id: 1 });
          return {
            async toArray() {
              return [...rows.values()].filter(
                (row) => row.ownerId === filter.ownerId && row.deletedAt === filter.deletedAt,
              ).map((row) => structuredClone(row));
            },
          };
        },
      };
    },
    async findOne(filter: Key, opts: unknown) {
      accesses.push(["findOne", filter, opts]);
      return structuredClone(rows.get(key(filter)) ?? null);
    },
    async insertOne(row: Assignment, opts: unknown) {
      accesses.push(["insert", row.ownerId, row.id, opts]);
      if (rows.has(key(row))) throw Object.assign(new Error("synthetic duplicate"), { code: 11000 });
      rows.set(key(row), structuredClone(row));
      return { acknowledged: true };
    },
    async replaceOne(filter: Key, replacement: Assignment, opts: unknown) {
      accesses.push(["cas", filter, opts]);
      const hook = comparisonHook;
      comparisonHook = undefined;
      if (hook) await hook();
      assert.equal(replacement.ownerId, filter.ownerId);
      assert.equal(replacement.id, filter.id);
      const current = rows.get(key(filter));
      if (!current || current.version !== filter.version) return { acknowledged: true, matchedCount: 0 };
      rows.set(key(filter), structuredClone(replacement));
      return { acknowledged: true, matchedCount: 1 };
    },
  };
  const db = {
    databaseName: name,
    collection(name: string, options: unknown) {
      accesses.push(["collection", name, options]);
      return collection;
    },
  } as unknown as mongo.Db;
  const options = {
    resolveStudent: createStudentIdentityBoundary({
      issuer: "https://identity.example.test",
      audience: "forestask-student",
      nowMs: () => fixedTime.getTime(),
      verifySignedAccessToken: async (token) => token === alice || token === bob ? {
        iss: "https://identity.example.test", aud: "forestask-student", sub: token,
        sid: "synthetic-session", iat: fixedTime.getTime() / 1000 - 30,
        exp: fixedTime.getTime() / 1000 + 120,
      } : null,
      readSessionMembership: async ({ subject }) => ({
        accountId: subject, role: "student", sessionActive: true, membershipActive: true,
      }),
    }),
    now: () => fixedTime,
  };
  return { db, options, accesses, hook: (fn: () => Promise<void>) => { comparisonHook = fn; } };
}

test("starts only in the dedicated database and requires a binary-collation unique owner/id index", async () => {
  const other = fakeMongo("legacy_accounts");
  await assert.rejects(createMongoStudentProgress(other.db, other.options), /dedicated student progress database/);
  assert.deepEqual(other.accesses, []);
  const f = fakeMongo();
  await createMongoStudentProgress(f.db, f.options);
  assert.deepEqual(f.accesses, [
    ["collection", "assignments_v1", { writeConcern: { w: "majority" }, readConcern: { level: "majority" } }],
    ["index", { ownerId: 1, id: 1 }, {
      name: "one_assignment_per_owner_v1", unique: true, collation: { locale: "simple" },
    }],
  ]);
});

test("denial does not touch assignments, and every operation is account scoped", async () => {
  const f = fakeMongo();
  const store = await createMongoStudentProgress(f.db, f.options);
  f.accesses.length = 0;
  await assert.rejects(store.list({ accountId: alice, role: "student" }), withCode("FORBIDDEN"));
  await assert.rejects(store.change(null, "shared", 1, completed), withCode("FORBIDDEN"));
  assert.deepEqual(f.accesses, []);

  const maliciouslyShapedDetails = { ...details, ownerId: bob, completion: { at: "", awardedXp: 500 } };
  assert.deepEqual(await store.create(alice, "shared", maliciouslyShapedDetails), { id: "shared", version: 1 });
  await assert.rejects(store.change(bob, "shared", 1, completed), withCode("NOT_FOUND"));
  await assert.rejects(store.create(alice, "shared", details), withCode("CONFLICT"));
  assert.deepEqual(await store.list(bob), { assignments: [], xp: 0, trees: 0 });

  await store.create(bob, "shared", { ...details, title: "Other account's task" });
  await store.change(alice, "shared", 1, completed);
  assert.deepEqual(await store.list(alice), {
    assignments: [{ id: "shared", title: details.title, subject: "", due: null, version: 2, completedAt: fixedTime.toISOString() }],
    xp: 100, trees: 1,
  });
  assert.deepEqual(await store.list(bob), {
    assignments: [{ id: "shared", title: "Other account's task", subject: "", due: null, version: 1, completedAt: null }],
    xp: 0, trees: 0,
  });
  assert.ok(f.accesses.some(x => JSON.stringify(x) === JSON.stringify(["cas",
    { ownerId: alice, id: "shared", version: 1 },
    { collation: { locale: "simple" }, writeConcern: { w: "majority" }, upsert: false },
  ])));
});

test("concurrent completion is committed once, and reopening/restarting does not duplicate XP", async () => {
  const f = fakeMongo();
  const firstDevice = await createMongoStudentProgress(f.db, f.options);
  const otherDevice = await createMongoStudentProgress(f.db, { ...f.options, now: () => nextTime });
  await firstDevice.create(alice, "homework", details);
  const results = await Promise.allSettled([
    firstDevice.change(alice, "homework", 1, completed),
    otherDevice.change(alice, "homework", 1, completed),
  ]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  const rejected = results.find(r => r.status === "rejected") as PromiseRejectedResult;
  assert.ok(withCode("CONFLICT")(rejected.reason));
  assert.deepEqual(await otherDevice.change(alice, "homework", 2, completed), { id: "homework", version: 2 });
  assert.equal((await otherDevice.list(alice)).xp, 100);
  await otherDevice.change(alice, "homework", 2, { type: "setCompleted", completed: false });
  assert.equal((await firstDevice.list(alice)).xp, 0);
  await assert.rejects(firstDevice.change(alice, "homework", 2, completed), withCode("CONFLICT"));
});

test("a racing write also invalidates a no-op comparison", async () => {
  const f = fakeMongo();
  const store = await createMongoStudentProgress(f.db, f.options);
  await store.create(alice, "homework", details);
  await store.change(alice, "homework", 1, completed);
  f.hook(async () => {
    await store.change(alice, "homework", 2, { type: "setCompleted", completed: false });
  });
  await assert.rejects(store.change(alice, "homework", 2, completed), withCode("CONFLICT"));
  assert.equal((await store.list(alice)).xp, 0);
});

test("deleted assignments are private and do not contribute XP until their owner restores them", async () => {
  const f = fakeMongo();
  const store = await createMongoStudentProgress(f.db, f.options);
  await store.create(alice, "homework", details);
  await store.change(alice, "homework", 1, completed);
  await store.change(alice, "homework", 2, { type: "delete" });
  assert.deepEqual(await store.list(alice), { assignments: [], xp: 0, trees: 0 });
  await assert.rejects(store.change(bob, "homework", 3, { type: "restore" }), withCode("NOT_FOUND"));
  await assert.rejects(store.change(alice, "homework", 2, { type: "restore" }), withCode("CONFLICT"));
  await store.change(alice, "homework", 3, { type: "restore" });
  assert.equal((await store.list(alice)).xp, 100);
});

test("malformed assignment identifiers and revisions never reach Mongo filters", async () => {
  const f = fakeMongo();
  const store = await createMongoStudentProgress(f.db, f.options);
  f.accesses.length = 0;
  await assert.rejects(store.change(alice, { unexpected: "" } as unknown as string, 1, completed), withCode("INVALID_INPUT"));
  await assert.rejects(store.change(alice, "good", "1" as unknown as number, completed), withCode("INVALID_INPUT"));
  await assert.rejects(store.change(alice, "good", Number.MAX_SAFE_INTEGER, completed), withCode("INVALID_INPUT"));
  assert.deepEqual(f.accesses, []);
});

test("each request resolves current membership before touching stored records", async () => {
  const f = fakeMongo();
  let member = true;
  const store = await createMongoStudentProgress(f.db, {
    ...f.options,
    resolveStudent: async token => member ? f.options.resolveStudent(token) : null,
  });
  await store.create(alice, "homework", details);
  member = false;
  const seen = f.accesses.length;
  await assert.rejects(store.list(alice), withCode("FORBIDDEN"));
  await assert.rejects(store.change(alice, "homework", 1, completed), withCode("FORBIDDEN"));
  assert.equal(f.accesses.length, seen);
});

test("an internal resolver cannot pass a plain object off as a verified principal", async () => {
  const f = fakeMongo();
  const store = await createMongoStudentProgress(f.db, {
    ...f.options,
    resolveStudent: async () => Object.freeze({ accountId: alice, role: "student" }) as unknown as StudentPrincipal,
  });
  f.accesses.length = 0;
  await assert.rejects(store.list("synthetic"), withCode("FORBIDDEN"));
  assert.deepEqual(f.accesses, []);
});
