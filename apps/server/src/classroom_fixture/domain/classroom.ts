export type Assignment = Readonly<{
  id: string;
  title: string;
  state: "draft" | "published";
  completedBy: readonly string[];
}>;

export type AuditEntry = Readonly<{
  actor: string;
  assignmentId: string;
  action: "created" | "published" | "completed";
}>;

export type Classroom = Readonly<{
  memberships: readonly { accountId: string; role: "teacher" | "student" }[];
  assignments: readonly Assignment[];
  audit: readonly AuditEntry[];
}>;

export type AssignmentCommand =
  | { action: "create"; assignmentId: string; title: string }
  | { action: "publish" | "complete"; assignmentId: string };

type TransitionResult =
  | { result: AuditEntry["action"]; assignment: Assignment }
  | { result: "unchanged" | "conflict" | "unavailable" | "invalid" };

export function transitionAssignment(
  current: Assignment | undefined,
  command: AssignmentCommand,
  actorId: string,
): TransitionResult {
  if (command.action === "create") {
    const title = command.title.trim();
    if (title.length < 1 || title.length > 120) return { result: "invalid" };
    if (current) return { result: current.title === title ? "unchanged" : "conflict" };
    return {
      result: "created",
      assignment: { id: command.assignmentId, title, state: "draft", completedBy: [] },
    };
  }
  if (!current) return { result: "unavailable" };
  if (command.action === "publish") {
    return current.state === "published"
      ? { result: "unchanged" }
      : { result: "published", assignment: { ...current, state: "published" } };
  }
  if (current.state !== "published") return { result: "unavailable" };
  if (current.completedBy.includes(actorId)) return { result: "unchanged" };
  return { result: "completed", assignment: { ...current, completedBy: [...current.completedBy, actorId] } };
}
