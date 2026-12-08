import type { ReactNode } from "react";
import { StudentDemoContext } from "./context";
import { useAssignmentEditor } from "./hooks/use-assignment-editor";

export function StudentDemoProvider({ children }: { children: ReactNode }) {
  const state = useAssignmentEditor();
  return <StudentDemoContext.Provider value={state}>{children}</StudentDemoContext.Provider>;
}
