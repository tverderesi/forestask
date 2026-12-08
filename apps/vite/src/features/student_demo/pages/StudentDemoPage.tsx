import { ForestGrove } from "@/features/Forest/ForestGrove";
import { StudentDemoWorkspace } from "../components/student-demo-workspace";
import { StudentDemoProvider } from "../store";

export function StudentDemoPage() {
  return (
    <StudentDemoProvider>
      <StudentDemoWorkspace Grove={ForestGrove} />
    </StudentDemoProvider>
  );
}
