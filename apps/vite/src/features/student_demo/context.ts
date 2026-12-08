import { createContext, useContext } from "react";
import type { useAssignmentEditor } from "./hooks/use-assignment-editor";

export const StudentDemoContext = createContext<ReturnType<typeof useAssignmentEditor> | null>(null);

export function useStudentDemo() {
  const state = useContext(StudentDemoContext);
  if (!state) throw new Error("StudentDemoProvider is required");
  return state;
}
