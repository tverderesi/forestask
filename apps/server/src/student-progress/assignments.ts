const personalAssignmentXp = 100;
const groveThresholds = [100, 250, 500, 950, 1000, 1500, 2200, 2700, 3200, 3700, 4500];

export type StudentActor = Readonly<{ accountId: string; role: "student" }>;
export type AssignmentDetails = Readonly<{ title: string; subject: string; due: string | null }>;
type Completion = Readonly<{ at: string; awardedXp: number }>;

export type Assignment = AssignmentDetails & Readonly<{
  id: string;
  ownerId: string;
  version: number;
  completion: Completion | null;
  deletedAt: string | null;
}>;

export type AssignmentChange =
  | { type: "edit"; details: AssignmentDetails }
  | { type: "setCompleted"; completed: boolean }
  | { type: "delete" }
  | { type: "restore" };

export class AssignmentError extends Error {
  constructor(readonly code: "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "INVALID_INPUT") {
    super(code);
  }
}

// Callers must construct this actor from a verified server-side session, not request input.
function requireStudent(actor: StudentActor | null | undefined): StudentActor {
  if (!actor || actor.role !== "student" || typeof actor.accountId !== "string" || !actor.accountId.trim()) {
    throw new AssignmentError("FORBIDDEN");
  }
  return actor;
}

function normalizeDetails({ title, subject, due }: AssignmentDetails): AssignmentDetails {
  if (typeof title !== "string" || typeof subject !== "string" ||
      (due !== null && typeof due !== "string")) throw new AssignmentError("INVALID_INPUT");
  const name = title.trim();
  const topic = subject.trim();
  if (!name || name.length > 120 || topic.length > 60) {
    throw new AssignmentError("INVALID_INPUT");
  }
  if (due !== null) {
    const parsed = new Date(due + "T00:00:00.000Z");
    if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(due) ||
        !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== due) {
      throw new AssignmentError("INVALID_INPUT");
    }
  }
  return { title: name, subject: topic, due };
}

export function createAssignment(actor: StudentActor, id: string, details: AssignmentDetails): Assignment {
  const { accountId } = requireStudent(actor);
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) throw new AssignmentError("INVALID_INPUT");
  return {
    ...normalizeDetails(details), id, ownerId: accountId, version: 1,
    completion: null, deletedAt: null,
  };
}

// Pure transition. Persist with an atomic owner/id/version comparison; never retry on
// a newer version automatically. The clock comes from the server, not the client.
export function changeAssignment(
  actor: StudentActor,
  current: Assignment | null,
  expectedVersion: number,
  change: AssignmentChange,
  now: Date,
): Assignment {
  const { accountId } = requireStudent(actor);
  if (!current || current.ownerId !== accountId) throw new AssignmentError("NOT_FOUND");
  if (current.deletedAt !== null && change.type !== "restore") throw new AssignmentError("NOT_FOUND");
  if (current.version !== expectedVersion) throw new AssignmentError("CONFLICT");

  const updated = { ...current, version: current.version + 1 };
  switch (change.type) {
    case "edit":
      return { ...updated, ...normalizeDetails(change.details) };
    case "setCompleted":
      if (typeof change.completed !== "boolean") throw new AssignmentError("INVALID_INPUT");
      if (change.completed === (current.completion !== null)) return current;
      return {
        ...updated,
        completion: change.completed ? { at: now.toISOString(), awardedXp: personalAssignmentXp } : null,
      };
    case "delete":
      return { ...updated, deletedAt: now.toISOString() };
    case "restore":
      return current.deletedAt === null ? current : { ...updated, deletedAt: null };
  }
}

export function viewProgress(actor: StudentActor, records: readonly Assignment[]) {
  const { accountId } = requireStudent(actor);
  let xp = 0;
  const assignments = records.filter((record) => record.ownerId === accountId && record.deletedAt === null)
    .map(({ id, title, subject, due, version, completion }) => {
      xp += completion?.awardedXp ?? 0;
      return { id, title, subject, due, version, completedAt: completion?.at ?? null };
    });
  return { assignments, xp, trees: groveThresholds.filter((threshold) => xp >= threshold).length };
}
