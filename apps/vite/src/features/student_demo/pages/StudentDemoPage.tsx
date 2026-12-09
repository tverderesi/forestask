import { ForestGrove } from "@/features/grove";
import { StudentDemoWorkspace } from "../components/student-demo-workspace";
import { StudentDemoProvider } from "../store";

export function StudentDemoPage() {
  return (
    <StudentDemoProvider>
      <StudentDemoWorkspace Grove={ForestGrove} />
    </StudentDemoProvider>
  );
}
