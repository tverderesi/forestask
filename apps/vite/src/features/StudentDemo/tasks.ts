import { isActivityType, type ActivityType } from "./assignment-activity";

export type Task = {
  id: string;
  title: string;
  subject: string;
  activity?: ActivityType;
  instructions?: string;
  due: string;
  completed: boolean;
  xp: number;
};

export type TaskDetails = Pick<Task, "title" | "subject" | "due" | "activity" | "instructions">;

export function localDay(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function deadlinesFor(tasks: Task[], today = localDay()) {
  const dated = tasks
    .filter(({ completed, due }) => !completed && /^\d{4}-\d{2}-\d{2}$/.test(due))
    .sort((a, b) => a.due.localeCompare(b.due));
  return {
    overdue: dated.filter(({ due }) => due < today),
    upcoming: dated.filter(({ due }) => due >= today),
  };
}

export type AssignmentState = {
  tasks: Task[];
  lastDeleted: { task: Task; index: number } | null;
};

export type AssignmentAction =
  | { type: "add"; task: Task }
  | { type: "edit"; id: string; details: TaskDetails }
  | { type: "complete"; id: string; completed: boolean }
  | { type: "delete"; id: string }
  | { type: "undoDelete" }
  | { type: "dismissUndo" };

export function assignmentReducer(state: AssignmentState, action: AssignmentAction): AssignmentState {
  switch (action.type) {
    case "add":
      return { ...state, tasks: [...state.tasks, action.task] };
    case "edit":
      return {
        ...state,
        tasks: state.tasks.map((task) => task.id === action.id ? { ...task, ...action.details } : task),
      };
    case "complete":
      return {
        ...state,
        tasks: state.tasks.map((task) => task.id === action.id ? { ...task, completed: action.completed } : task),
      };
    case "delete": {
      const index = state.tasks.findIndex(({ id }) => id === action.id);
      if (index < 0) return state;
      return {
        tasks: state.tasks.filter(({ id }) => id !== action.id),
        lastDeleted: { task: state.tasks[index], index },
      };
    }
    case "undoDelete": {
      if (!state.lastDeleted) return state;
      const { task, index } = state.lastDeleted;
      if (state.tasks.some(({ id }) => id === task.id)) return { ...state, lastDeleted: null };
      const tasks = [...state.tasks];
      tasks.splice(index, 0, task);
      return { tasks, lastDeleted: null };
    }
    case "dismissUndo":
      return { ...state, lastDeleted: null };
  }
}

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
      if (Array.isArray(saved) && saved.every(isTask)) {
        return saved.map(({ activity, instructions, ...task }) => ({
          ...task,
          ...(isActivityType(activity) ? { activity } : {}),
          ...(typeof instructions === "string" && instructions.trim()
            ? { instructions: instructions.trim().slice(0, 2000) }
            : {}),
        }));
      }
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
