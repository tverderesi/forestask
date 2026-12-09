import { transitionAssignment, type AssignmentCommand, type Classroom } from "../domain/classroom";

type VerifiedAccount = Readonly<{ accountId: string }>;
type WriteResult = "created" | "published" | "completed" | "unchanged" | "conflict" | "unavailable" | "invalid";
type Transition = (state: Classroom) => { result: WriteResult; next?: Classroom };

export type ClassroomStore = {
  read(classId: string): Classroom | undefined;
  // The membership check and transition run against the same scoped snapshot.
  transact(classId: string, transition: Transition): WriteResult;
};

const identifier = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function classroomUseCases(store: ClassroomStore) {
  return {
    read(account: VerifiedAccount, classId: string) {
      if (!identifier.test(classId)) return null;
      const state = store.read(classId);
      const role = state?.memberships.find(({ accountId }) => accountId === account.accountId)?.role;
      if (!state || !role) return null;
      const enrolled = state.memberships.filter(({ role }) => role === "student");
      if (role === "teacher") {
        return {
          role,
          assignments: state.assignments.map(({ id, title, state, completedBy }) => ({
            id, title, state, enrolledCount: enrolled.length,
            completedCount: enrolled.filter(({ accountId }) => completedBy.includes(accountId)).length,
          })),
          audit: state.audit.map(({ assignmentId, action }) => ({ assignmentId, action })),
        } as const;
      }

      return {
        role,
        assignments: state.assignments.filter(({ state }) => state === "published")
          .map(({ id, title, completedBy }) => ({ id, title, completed: completedBy.includes(account.accountId) })),
      } as const;
    },

    write(account: VerifiedAccount, classId: string, command: AssignmentCommand): WriteResult {
      if (!identifier.test(classId) || !identifier.test(command.assignmentId)) return "invalid";
      return store.transact(classId, (state) => {
        const role = state.memberships.find(({ accountId }) => accountId === account.accountId)?.role;
        if (role !== (command.action === "complete" ? "student" : "teacher")) return { result: "unavailable" };
        const assignment = state.assignments.find(({ id }) => id === command.assignmentId);

        const transition = transitionAssignment(assignment, command, account.accountId);
        if (!("assignment" in transition)) return transition;
        const { result, assignment: next } = transition;
        return {
          result,
          next: {
            ...state,
            assignments: assignment
              ? state.assignments.map((item) => item.id === next.id ? next : item)
              : [...state.assignments, next],
            audit: [...state.audit, { actor: account.accountId, assignmentId: next.id, action: result }],
          },
        };
      });
    },
  };
}
