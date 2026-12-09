import { createHash } from "node:crypto";
import type { Assignment } from "../student-progress/assignments";
import { planMigration, type LegacySnapshot, type Ownership, type Receipt, type TargetState } from "./legacy-plan";

type BatchRow = Readonly<{ id: string; ownerId: string; assignmentDigest: string; sourceFingerprint: string }>;
type Batch = Readonly<{
  id: string;
  status: "applied" | "rolled-back";
  appliedRows: readonly BatchRow[];
}>;
export type MigrationState = TargetState & Readonly<{ batches: readonly Batch[] }>;

/** Infrastructure must read and compare-and-swap the state in ONE transaction.
 * No HTTP route, implicit DB, or production write command is registered. */
export type AtomicMigrationStore = {
  transaction<T>(step: (current: MigrationState) => { next: MigrationState; result: T }): Promise<T>;
};

type ApplyResult = Readonly<{ status: "applied" | "already-applied"; imported: number }>;
type RollbackResult = Readonly<{ status: "rolled-back" | "already-rolled-back"; removed: number }>;

export function applyMigration(
  store: AtomicMigrationStore, snapshot: LegacySnapshot, mappings: readonly Ownership[], reviewedPlanId: string,
): Promise<ApplyResult> {
  return store.transaction<ApplyResult>((current) => {
    const previous = current.batches.find(batch => batch.id === reviewedPlanId);
    if (previous?.status === "applied") return { next: current, result: { status: "already-applied", imported: 0 } };
    if (previous) throw new Error("BATCH_ROLLED_BACK");
    const { planId, candidates, report } = planMigration(snapshot, mappings, current);
    if (reviewedPlanId !== planId) throw new Error("STALE_PLAN");
    if (Object.values(report.quarantined).some(Boolean)) throw new Error("UNRECONCILED_RECORDS");
    if (!candidates.length) throw new Error("EMPTY_BATCH");

    const appliedRows = candidates.map(candidate => candidate.assignment);
    const receipts: Receipt[] = candidates.map(({ assignment, fingerprint }) => ({
      assignmentId: assignment.id, ownerId: assignment.ownerId, fingerprint, batchId: planId,
    }));
    return {
      next: {
        assignments: [...current.assignments, ...appliedRows],
        receipts: [...current.receipts, ...receipts],
        batches: [...current.batches, {
          id: planId, status: "applied", appliedRows: candidates.map(({ assignment, fingerprint }) => ({
            id: assignment.id,
            ownerId: assignment.ownerId,
            assignmentDigest: digest(assignment),
            sourceFingerprint: fingerprint,
          })),
        }],
      },
      result: { status: "applied", imported: appliedRows.length },
    };
  });
}

function digest(row: Assignment): string {
  return createHash("sha256").update(JSON.stringify([
    row.id, row.ownerId, row.version, row.title, row.subject, row.due, row.deletedAt,
    row.completion?.at ?? null, row.completion?.awardedXp ?? null,
  ])).digest("hex");
}

export function rollbackMigration(store: AtomicMigrationStore, reviewedBatchId: string): Promise<RollbackResult> {
  return store.transaction<RollbackResult>((current) => {
    const batch = current.batches.find(row => row.id === reviewedBatchId);
    if (!batch) throw new Error("BATCH_NOT_FOUND");
    if (batch.status === "rolled-back") return { next: current, result: { status: "already-rolled-back", removed: 0 } };
    const assignments = new Map(current.assignments.map(assignment => [JSON.stringify([assignment.ownerId, assignment.id]), assignment]));
    const receipts = new Map(current.receipts.map(receipt => [receipt.assignmentId, receipt]));
    const importedIds = new Set(batch.appliedRows.map(row => row.id));
    const importedKeys = new Set(batch.appliedRows.map(row => JSON.stringify([row.ownerId, row.id])));
    for (const row of batch.appliedRows) {
      const latest = assignments.get(JSON.stringify([row.ownerId, row.id]));
      const receipt = receipts.get(row.id);
      const rowCount = current.assignments.filter((item) => item.id === row.id && item.ownerId === row.ownerId).length;
      const receiptCount = current.receipts.filter((item) => item.assignmentId === row.id).length;
      if (rowCount !== 1 || receiptCount !== 1 || !latest || digest(latest) !== row.assignmentDigest ||
          receipt?.batchId !== batch.id || receipt.ownerId !== row.ownerId || receipt.fingerprint !== row.sourceFingerprint) {
        throw new Error("BATCH_CHANGED");
      }
    }
    return {
      next: {
        assignments: current.assignments.filter(row => !importedKeys.has(JSON.stringify([row.ownerId, row.id]))),
        receipts: current.receipts.filter(receipt => !importedIds.has(receipt.assignmentId)),
        batches: current.batches.map(row => row.id === batch.id ? { ...row, status: "rolled-back" } : row),
      },
      result: { status: "rolled-back", removed: importedIds.size },
    };
  });
}
