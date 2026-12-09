import { AssignmentError, viewProgress, type Assignment } from "../student-progress/assignments";
import { isStudentPrincipal, type StudentPrincipal } from "../student_identity/principal";

type Dependencies = {
  resolveStudent: (accessToken: string) => Promise<StudentPrincipal | null>;
  readAssignmentsByOwner: (ownerId: string) => Promise<readonly Assignment[]>;
};

export function createReadStudentProgress({
  resolveStudent, readAssignmentsByOwner,
}: Dependencies) {
  return async (token: string) => {
    const principal = await resolveStudent(token);
    if (!isStudentPrincipal(principal)) throw new AssignmentError("FORBIDDEN");
    return viewProgress(principal, await readAssignmentsByOwner(principal.accountId));
  };
}
