export type Task = {
  id: string;
  title: string;
  subject: string;
  due: string;
  completed: boolean;
  xp: number;
};

const initialTasks: Task[] = [
  { id: "reading", title: "Read the next chapter", subject: "Literature", due: "", completed: false, xp: 100 },
  { id: "practice", title: "Try five practice problems", subject: "Math", due: "", completed: false, xp: 150 },
];

export const storageKey = "forestask.student-demo.v1";
// The XP thresholds from the legacy student dashboard.
const xpLevels = [100, 250, 500, 950, 1000, 1500, 2200, 2700, 3200, 3700, 4500];
export const treeCountFor = (xp: number) => xpLevels.filter((threshold) => xp >= threshold).length;

function isTask(value: unknown): value is Task {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<Task>;
  return typeof item.id === "string" &&
    typeof item.title === "string" &&
    typeof item.subject === "string" &&
    typeof item.due === "string" &&
    typeof item.completed === "boolean" &&
    typeof item.xp === "number" &&
    Number.isFinite(item.xp) &&
    item.xp >= 0;
}

export function readTasks(): Task[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const saved: unknown = JSON.parse(raw);
      if (Array.isArray(saved) && saved.every(isTask)) return saved;
    }
  } catch {
    // The demo still works for the current visit if storage is unavailable.
  }
  return initialTasks;
}

export function saveTasks(tasks: Task[]): boolean {
  try {
    localStorage.setItem(storageKey, JSON.stringify(tasks));
    return true;
  } catch {
    return false;
  }
}
