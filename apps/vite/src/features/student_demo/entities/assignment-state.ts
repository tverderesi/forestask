import type { Task, TaskDetails } from "./assignment";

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
