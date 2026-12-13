import type { mongo } from "mongoose";
import { assertStoredGrove, groveView, moveEarnedTree, validateGroveMove, type GroveMove } from "./grove-layout";
import { isStudentPrincipal, type StudentPrincipal } from "../student_identity/principal";
import {
  AssignmentError,
  changeAssignment,
  createAssignment,
  viewProgress,
  type Assignment,
  type AssignmentChange,
  type AssignmentDetails,
  type StudentActor,
} from "../student-progress/assignments";

const fixtureDatabaseName = /^forestask_progress_fixture_[a-z0-9]{1,32}$/;
const collectionName = "assignments_v1";
const collation = { locale: "simple" } as const;
const writeConcern = { w: "majority" } as const;
const readOptions = { collation, readPreference: "primary" } as const;

type StoredGrove = { _id: string; version: number; plots: readonly number[] };

type StudentProgressOptions = Readonly<{
  // Server wiring supplies the verified, request-scoped identity boundary.
  // This adapter must never be constructed with a request-provided resolver.
  resolveStudent: (accessToken: unknown) => Promise<StudentPrincipal | null>;
  now?: () => Date;
}>;

function validateId(id: unknown): asserts id is string {
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    throw new AssignmentError("INVALID_INPUT");
  }
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

function receipt(assignment: Assignment) {
  return { id: assignment.id, version: assignment.version };
}

function serialize(record: Assignment): Assignment {
  // Do not write back Mongo-only metadata or fields from untrusted inputs.
  return {
    id: record.id, ownerId: record.ownerId, version: record.version,
    title: record.title, subject: record.subject, due: record.due,
    deletedAt: record.deletedAt,
    completion: record.completion && { at: record.completion.at, awardedXp: record.completion.awardedXp },
  };
}

export async function createFixtureMongoStore(db: mongo.Db, options: StudentProgressOptions) {
  if (!fixtureDatabaseName.test(db.databaseName)) throw new Error("A dedicated disposable student progress database is required.");

  const { resolveStudent, now = () => new Date() } = options;
  const records = db.collection<Assignment>(collectionName, { writeConcern, readConcern: { level: "majority" } });
  // Duplicate data or a conflicting index must prevent the adapter from starting.
  await records.createIndex({ ownerId: 1, id: 1 }, {
    name: "one_assignment_per_owner_v1", unique: true, collation,
  });

  async function student(accessToken: unknown): Promise<StudentActor> {
    const actor = await resolveStudent(accessToken);
    if (!isStudentPrincipal(actor)) throw new AssignmentError("FORBIDDEN");
    // Keep the owner immutable for the lifetime of this operation.
    return { accountId: actor.accountId, role: "student" };
  }

  async function progress(actor: StudentActor) {
    const rows = await records.find({ ownerId: actor.accountId, deletedAt: null }, readOptions)
      .sort({ id: 1 }).toArray();
    return viewProgress(actor, rows);
  }

  const groveCollection = () => db.collection<StoredGrove>("grove_layouts_v1", {
    writeConcern, readConcern: { level: "majority" },
  });

  return {
    async list(accessToken: unknown) {
      return progress(await student(accessToken));
    },

    grove: {
      async read(accessToken: unknown) {
        const actor = await student(accessToken);
        const current = await groveCollection().findOne({ _id: actor.accountId }, readOptions);
        if (current) assertStoredGrove(current.version, current.plots);
        const { trees } = await progress(actor);
        return { version: current?.version ?? 0, plots: groveView(trees, current?.plots ?? []) };
      },

      async move(accessToken: unknown, move: GroveMove) {
        const actor = await student(accessToken);
        validateGroveMove(move);
        const layouts = groveCollection();
        const key = { _id: actor.accountId };
        const current = await layouts.findOne(key, readOptions);
        if (current) assertStoredGrove(current.version, current.plots);
        const version = current?.version ?? 0;
        if (version !== move.expectedVersion) throw new AssignmentError("CONFLICT");

        const { trees } = await progress(actor);
        const previous = current?.plots ?? [];
        const plots = moveEarnedTree(trees, previous, move);
        const next = { ...key, version: plots === previous ? version : version + 1, plots };
        if (current) {
          const result = await layouts.replaceOne({ ...key, version }, next, { collation, writeConcern, upsert: false });
          if (!result.acknowledged) throw new Error("Fixture grove write was not acknowledged");
          if (result.matchedCount !== 1) throw new AssignmentError("CONFLICT");
        } else if (next.version !== 0) {
          try {
            const result = await layouts.insertOne(next, { writeConcern });
            if (!result.acknowledged) throw new Error("Fixture grove write was not acknowledged");
          } catch (error) {
            if (isDuplicateKey(error)) throw new AssignmentError("CONFLICT");
            throw error;
          }
        }
        return { version: next.version, plots: groveView(trees, next.plots) };
      },
    },

    async create(accessToken: unknown, id: string, details: AssignmentDetails) {
      const actor = await student(accessToken);
      const assignment = createAssignment(actor, id, details);
      try {
        const result = await records.insertOne(assignment, { writeConcern });
        if (!result.acknowledged) throw new Error("Student progress write was not acknowledged.");
      } catch (error) {
        if (isDuplicateKey(error)) throw new AssignmentError("CONFLICT");
        throw error;
      }
      return receipt(assignment);
    },

    async change(accessToken: unknown, id: string, expectedVersion: number, change: AssignmentChange) {
      const actor = await student(accessToken);
      validateId(id);
      if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1 ||
          expectedVersion >= Number.MAX_SAFE_INTEGER) throw new AssignmentError("INVALID_INPUT");
      const key = { ownerId: actor.accountId, id };
      const current = await records.findOne(key, readOptions);
      const next = changeAssignment(actor, current, expectedVersion, change, now());
      if (!next) throw new AssignmentError("INVALID_INPUT");

      // A no-op still has to win the same atomic comparison; matching the
      // version at the preceding read is insufficient after a concurrent write.
      const result = await records.replaceOne({ ...key, version: expectedVersion }, serialize(next), {
        collation, writeConcern, upsert: false,
      });
      if (!result.acknowledged) throw new Error("Student progress write was not acknowledged.");
      if (result.matchedCount !== 1) throw new AssignmentError("CONFLICT");
      return receipt(next);
    },
  };
}
