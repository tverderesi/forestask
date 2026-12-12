import type { mongo } from "mongoose";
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

const databaseName = "forestask_student_progress";
const collectionName = "assignments_v1";
const collation = { locale: "simple" } as const;
const writeConcern = { w: "majority" } as const;
const readOptions = { collation, readPreference: "primary" } as const;

type StudentProgressOptions = Readonly<{
  // Server wiring supplies the verified, request-scoped identity boundary.
  // This adapter must never be constructed with a request-provided resolver.
  resolveStudent: (accessToken: unknown) => Promise<StudentActor | null>;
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

export async function createMongoStudentProgress(db: mongo.Db, options: StudentProgressOptions) {
  if (db.databaseName !== databaseName) throw new Error("A dedicated student progress database is required.");

  const { resolveStudent, now = () => new Date() } = options;
  const records = db.collection<Assignment>(collectionName, { writeConcern, readConcern: { level: "majority" } });
  // Duplicate data or a conflicting index must prevent the adapter from starting.
  await records.createIndex({ ownerId: 1, id: 1 }, {
    name: "one_assignment_per_owner_v1", unique: true, collation,
  });

  async function student(accessToken: unknown): Promise<StudentActor> {
    const actor = await resolveStudent(accessToken);
    if (!actor || actor.role !== "student" || typeof actor.accountId !== "string" ||
        actor.accountId.length > 255 || !actor.accountId || /\s|[\x00-\x1f\x7f]/u.test(actor.accountId)) {
      throw new AssignmentError("FORBIDDEN");
    }
    // Keep the owner immutable for the lifetime of this operation.
    return { accountId: actor.accountId, role: "student" };
  }

  return {
    async list(accessToken: unknown) {
      const actor = await student(accessToken);
      const rows = await records.find({ ownerId: actor.accountId, deletedAt: null }, readOptions)
        .sort({ id: 1 }).toArray();
      return viewProgress(actor, rows);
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
