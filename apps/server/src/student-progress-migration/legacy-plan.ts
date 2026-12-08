import { createHash } from "node:crypto";
import {
  AssignmentError,
  changeAssignment,
  createAssignment,
  type Assignment,
  type StudentActor,
} from "../student-progress/assignments";

export type Ownership = Readonly<{ legacyOwnerId: string; accountId: string }>;
export type LegacySnapshot = Readonly<{
  source: string;
  snapshotId: string;
  observedAt: string;
  records: readonly unknown[];
  // Both transformations are operator-approved; false is the safe default.
  utcDateConfirmed?: boolean;
  observedCompletionConfirmed?: boolean;
}>;
export type Candidate = Readonly<{ assignment: Assignment; fingerprint: string }>;
export type Receipt = Readonly<{ assignmentId: string; ownerId: string; fingerprint: string; batchId: string }>;
export type TargetState = Readonly<{ assignments: readonly Assignment[]; receipts: readonly Receipt[] }>;

const reasons = [
  "invalid", "duplicate", "owner-unmatched", "owner-ambiguous", "deadline-unverified",
  "completion-unverified", "xp-mismatch", "target-conflict",
] as const;
type Reason = typeof reasons[number];
const opaque = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9._:-]{1,128}$/.test(value);
const object = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
const sha = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

function asCardId(value: unknown) {
  return opaque(value) ? value : Number.isSafeInteger(value) && Number(value) >= 0 ? String(value) : null;
}

function isoInstant(value: string): boolean {
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) &&
    (parsed.toISOString() === value || parsed.toISOString().replace(".000Z", "Z") === value);
}

export function planMigration(snapshot: LegacySnapshot, mappings: readonly Ownership[], target: TargetState) {
  if (!opaque(snapshot.source) || !opaque(snapshot.snapshotId) || !isoInstant(snapshot.observedAt) ||
      snapshot.records.length > 500 || mappings.length > 500) {
    throw new Error("INVALID_SNAPSHOT");
  }

  const byLegacy = new Map<string, Set<string>>();
  const byTarget = new Map<string, Set<string>>();
  const add = (map: Map<string, Set<string>>, from: string, to: string) => {
    const set = map.get(from) ?? new Set<string>();
    set.add(to);
    map.set(from, set);
  };
  for (const { legacyOwnerId, accountId } of mappings) {
    if (!opaque(legacyOwnerId) || !opaque(accountId)) throw new Error("INVALID_OWNER_MAPPING");
    add(byLegacy, legacyOwnerId, accountId);
    add(byTarget, accountId, legacyOwnerId);
  }

  const records = snapshot.records.map(object);
  const idCounts = new Map<string, number>();
  for (const record of records) {
    const id = asCardId(record.id);
    if (id !== null) idCounts.set(id, (idCounts.get(id) ?? 0) + 1);
  }

  function group<T>(rows: readonly T[], key: (row: T) => string) {
    const result = new Map<string, T[]>();
    for (const row of rows) {
      const id = key(row);
      const group = result.get(id) ?? [];
      group.push(row);
      result.set(id, group);
    }
    return result;
  }
  const assignments = group(target.assignments, item => item.id);
  const receipts = group(target.receipts, receipt => receipt.assignmentId);
  const candidates: Candidate[] = [];
  const quarantined = Object.fromEntries(reasons.map(reason => [reason, 0])) as Record<Reason, number>;
  let alreadyImported = 0;
  let complete = 0;
  let awardedXp = 0;
  const classification: string[] = [];
  const quarantine = (reason: Reason) => { quarantined[reason]++; classification.push(reason); };

  for (const { id: rawId, legacyOwnerId, title, subject, deadline, checked, xp } of records) {
    const sourceId = asCardId(rawId);
    if (sourceId === null || typeof title !== "string" || typeof subject !== "string" ||
        typeof checked !== "boolean" || (deadline != null && typeof deadline !== "string")) {
      quarantine("invalid"); continue;
    }
    if (idCounts.get(sourceId) !== 1) { quarantine("duplicate"); continue; }
    const owners = opaque(legacyOwnerId) ? byLegacy.get(legacyOwnerId) : undefined;
    if (!owners?.size) { quarantine("owner-unmatched"); continue; }
    const owner = [...owners][0]!;
    if (owners.size !== 1 || byTarget.get(owner)?.size !== 1) {
      quarantine("owner-ambiguous"); continue;
    }
    const actor: StudentActor = { role: "student", accountId: owner };

    let due = deadline ?? null;
    if (due !== null && due.length > 10) {
      if (!snapshot.utcDateConfirmed || !isoInstant(due)) { quarantine("deadline-unverified"); continue; }
      due = due.slice(0, 10);
    }
    if (checked && !snapshot.observedCompletionConfirmed) { quarantine("completion-unverified"); continue; }

    // Stable across repeated exports. Never include the destination account in
    // the generated ID: changing a disputed mapping must not duplicate XP.
    const id = "lgcy_" + sha([snapshot.source, sourceId]).slice(0, 48);
    let assignment: Assignment;
    try {
      assignment = createAssignment(actor, id, { title, subject, due });
      if (checked) {
        assignment = changeAssignment(actor, assignment, assignment.version,
          { type: "setCompleted", completed: true }, new Date(snapshot.observedAt));
        if (!(typeof xp === "number" || (typeof xp === "string" && /^\d+$/.test(xp))) ||
            Number(xp) !== assignment.completion?.awardedXp) {
          quarantine("xp-mismatch"); continue;
        }
      }
    } catch (error) {
      if (!(error instanceof AssignmentError)) throw error;
      quarantine("invalid"); continue;
    }

    // Ignore observation instant in this fingerprint. Timestamp is a disclosed
    // observation, not a source event; a new export should not overwrite it.
    const fingerprint = sha([owner, assignment.title, assignment.subject, assignment.due, checked,
      assignment.completion?.awardedXp ?? null]);
    const former = assignments.get(id);
    const receipt = receipts.get(id);
    if (former || receipt) {
      if (former?.length === 1 && receipt?.length === 1 && former[0]!.ownerId === owner &&
          receipt[0]!.ownerId === owner && receipt[0]!.fingerprint === fingerprint) {
        alreadyImported++;
        classification.push("already-imported");
      } else quarantine("target-conflict");
      continue;
    }
    candidates.push({ assignment, fingerprint });
    classification.push("candidate");
    if (assignment.completion) {
      complete++;
      awardedXp += assignment.completion.awardedXp;
    }
  }
  const primitive = (value: unknown) => typeof value === "string" ? sha(value) :
    typeof value === "number" || typeof value === "boolean" ? value : null;
  const fingerprintInputs = records.map(({ id, legacyOwnerId, title, subject, deadline, checked, xp }) =>
    [id, legacyOwnerId, title, subject, deadline, checked, xp].map(primitive));
  const planId = sha([snapshot.source, snapshot.snapshotId, snapshot.observedAt, !!snapshot.utcDateConfirmed,
    !!snapshot.observedCompletionConfirmed, fingerprintInputs, classification, candidates]);
  return { planId, candidates, report: {
    received: records.length, wouldImport: candidates.length, wouldImportComplete: complete,
    wouldAwardXp: awardedXp, alreadyImported, quarantined,
  } };
}

export function dryRunMigration(snapshot: LegacySnapshot, mappings: readonly Ownership[], target: TargetState) {
  const { report, planId } = planMigration(snapshot, mappings, target);
  return { planId, ...report };
}
