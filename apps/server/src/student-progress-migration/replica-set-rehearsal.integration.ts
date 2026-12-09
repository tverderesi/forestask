import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { mongo } from "mongoose";
import { changeAssignment, viewProgress, type Assignment, type StudentActor } from "../student-progress/assignments";
import { applyMigration, rollbackMigration, type AtomicMigrationStore, type MigrationState } from "./migration-batch";
import { dryRunMigration, type LegacySnapshot, type Ownership } from "./legacy-plan";

const setName = "forestask-migration-ci";
function connectFixture(port: number) {
  if (!Number.isSafeInteger(port) || port < 1024 || port > 65_535) throw new Error("INVALID_FIXTURE_PORT");
  // Never accepts a DSN, credentials, database name, or a remote host.
  return new mongo.MongoClient(`mongodb://127.0.0.1:${port}/?replicaSet=${setName}&directConnection=true`,
    { serverSelectionTimeoutMS: 15_000 });
}

type Batch = MigrationState["batches"][number];
type Receipt = MigrationState["receipts"][number];
const assignmentKey = (row: Assignment) => JSON.stringify([row.ownerId, row.id]);

/** Disposable rehearsal adapter. Its unscoped reads are appropriate only for a
 * fresh database containing fixtures; production code must use scoped reads. */
function testStore(client: mongo.MongoClient, databaseName: string) {
  if (!/^forestask_migration_fixture_[a-z0-9]+$/.test(databaseName)) throw new Error("NOT_A_FIXTURE");
  const db = client.db(databaseName);
  const assignments = db.collection<Assignment>("assignments_v1");
  const receipts = db.collection<Receipt>("receipts");
  const batches = db.collection<Batch>("batches");
  const store: AtomicMigrationStore = {
    transaction: (step) => client.withSession(async (session) => session.withTransaction(async () => {
      const previous = {
        assignments: await assignments.find({}, { session }).toArray(),
        receipts: await receipts.find({}, { session }).toArray(),
        batches: await batches.find({}, { session }).toArray(),
      };
      const { next, result } = step(previous);
      if (next === previous) return result;
      const before = new Set(previous.assignments.map(assignmentKey));
      const after = new Set(next.assignments.map(assignmentKey));
      for (const row of next.assignments) {
        if (!before.has(assignmentKey(row))) await assignments.insertOne(row, { session });
      }
      for (const row of previous.assignments) {
        if (after.has(assignmentKey(row))) continue;
        const deletion = await assignments.deleteOne({ ownerId: row.ownerId, id: row.id, version: row.version }, { session });
        if (deletion.deletedCount !== 1) throw new Error("STALE_FIXTURE_ASSIGNMENT");
      }
      const existingReceipts = new Set(previous.receipts.map(row => row.assignmentId));
      const nextReceipts = new Set(next.receipts.map(row => row.assignmentId));
      for (const row of next.receipts) {
        if (!existingReceipts.has(row.assignmentId)) await receipts.insertOne(row, { session });
      }
      for (const row of previous.receipts) {
        if (nextReceipts.has(row.assignmentId)) continue;
        const deletion = await receipts.deleteOne({ assignmentId: row.assignmentId, batchId: row.batchId }, { session });
        if (deletion.deletedCount !== 1) throw new Error("STALE_FIXTURE_RECEIPT");
      }
      const priorBatches = new Map(previous.batches.map(row => [row.id, row.status]));
      for (const row of next.batches) {
        const status = priorBatches.get(row.id);
        if (!status) await batches.insertOne(row, { session });
        else if (status !== row.status) {
          const update = await batches.updateOne({ id: row.id, status }, { $set: { status: row.status } }, { session });
          if (update.matchedCount !== 1) throw new Error("STALE_FIXTURE_BATCH");
        }
      }
      return result;
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } })),
  };
  return { db, store, assignments, receipts, batches };
}

const alice: StudentActor = { accountId: "fixture-owner-a", role: "student" };
const bob: StudentActor = { accountId: "fixture-owner-b", role: "student" };
const mapping: readonly Ownership[] = [
  { legacyOwnerId: "fixture-old-a", accountId: alice.accountId },
  { legacyOwnerId: "fixture-old-b", accountId: bob.accountId },
];
const observedAt = "2026-05-01T00:00:00.000Z";
const snapshot: LegacySnapshot = {
  source: "fixture-source",
  snapshotId: "fixture-snapshot",
  observedAt,
  observedCompletionConfirmed: true,
  records: mapping.map(({ legacyOwnerId }, index) => ({
    id: `fixture-card-${index}`, legacyOwnerId, title: `Fixture title ${index}`,
    subject: "", deadline: null, checked: true, xp: 100,
  })),
};

test("loopback replica set persists the reviewed batch and rejects a partially unsafe rollback", async () => {
  const port = Number(process.env.MIGRATION_REHEARSAL_PORT);
  const client = connectFixture(port);
  const name = "forestask_migration_fixture_" + randomUUID().replaceAll("-", "");
  let readyToClean = false;
  try {
    const hello = await client.db("admin").command({ hello: 1 });
    assert.equal(hello.setName, setName);
    const fixture = testStore(client, name);
    readyToClean = true;
    await fixture.assignments.createIndex({ ownerId: 1, id: 1 }, { unique: true });
    await fixture.receipts.createIndex({ assignmentId: 1 }, { unique: true });
    await fixture.batches.createIndex({ id: 1 }, { unique: true });
    const report = dryRunMigration(snapshot, mapping, { assignments: [], receipts: [] });

    // Force failure at the final manifest insert. Earlier assignment/receipt
    // writes must be rolled back by MongoDB, not by a cleanup step.
    await fixture.db.command({ collMod: "batches", validator: { status: "blocked-by-fixture" } });
    await assert.rejects(applyMigration(fixture.store, snapshot, mapping, report.planId), { code: 121 });
    assert.equal(await fixture.assignments.countDocuments(), 0);
    assert.equal(await fixture.receipts.countDocuments(), 0);
    assert.equal(await fixture.batches.countDocuments(), 0);
    await fixture.db.command({ collMod: "batches", validator: {} });
    assert.deepEqual(await applyMigration(fixture.store, snapshot, mapping, report.planId), { status: "applied", imported: 2 });

    // Reconnect instead of trusting a singleton or reused in-memory state.
    const other = connectFixture(port);
    try {
      const fresh = testStore(other, name);
      assert.deepEqual(await applyMigration(fresh.store, snapshot, mapping, report.planId),
        { status: "already-applied", imported: 0 });
      const all = await fresh.assignments.find().toArray();
      assert.equal(viewProgress(alice, all).xp, 100);
      assert.equal(viewProgress(bob, all).xp, 100);
      const original = all.find(row => row.ownerId === alice.accountId)!;
      const changed = changeAssignment(alice, original, original.version,
        { type: "edit", details: { title: "Edited fixture", due: null, subject: "" } }, new Date(observedAt));
      await fresh.assignments.replaceOne({ ownerId: original.ownerId, id: original.id, version: original.version }, changed);
      await assert.rejects(rollbackMigration(fresh.store, report.planId), /BATCH_CHANGED/);
      assert.equal(await fresh.assignments.countDocuments(), 2);
      assert.equal(await fresh.receipts.countDocuments(), 2);
      assert.equal((await fresh.batches.findOne({ id: report.planId }))?.status, "applied");

      // Fixture-only reset to rehearse a clean rollback from the accepted snapshot.
      await fresh.assignments.replaceOne({ ownerId: original.ownerId, id: original.id, version: changed.version }, original);
      assert.deepEqual(await rollbackMigration(fresh.store, report.planId), { status: "rolled-back", removed: 2 });
      assert.equal(await fresh.assignments.countDocuments(), 0);
      assert.equal(await fresh.receipts.countDocuments(), 0);
      assert.equal((await fresh.batches.findOne({ id: report.planId }))?.status, "rolled-back");
    } finally {
      await other.close();
    }
  } finally {
    // This database name comes from a random UUID generated above, never from the environment.
    if (readyToClean) await client.db(name).dropDatabase().catch(() => {});
    await client.close();
  }
});
