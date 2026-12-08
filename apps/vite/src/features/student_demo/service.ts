import { storedAssignmentsSchema, type Task } from "./entities/assignment";

const initialTasks: Task[] = [
  { id: "reading", title: "Read the next chapter", subject: "Literature", due: "", completed: false, xp: 100 },
  { id: "practice", title: "Try five practice problems", subject: "Math", due: "", completed: false, xp: 150 },
];

export const storageKey = "forestask.student-demo.v1";

export function readAssignments(): Task[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw !== null) {
      const parsed = storedAssignmentsSchema.safeParse(JSON.parse(raw));
      if (parsed.success) return parsed.data;
    }
  } catch {
    // A first visit or unavailable storage still gets the introductory cards.
  }
  return initialTasks.map((task) => ({ ...task }));
}

export function saveAssignments(tasks: Task[]): boolean {
  try {
    localStorage.setItem(storageKey, JSON.stringify(tasks));
    return true;
  } catch {
    return false;
  }
}
