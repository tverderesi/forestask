import { useEffect, useReducer, useState } from "react";
import { assignmentReducer } from "../entities/assignment-state";
import { completedXp, deadlinesFor, localDay, treeCountFor } from "../entities/assignment-view";
import { readAssignments, saveAssignments } from "../service";

export function useAssignments() {
  const [{ tasks, lastDeleted }, dispatch] = useReducer(assignmentReducer, undefined, () => ({
    tasks: readAssignments(),
    lastDeleted: null,
  }));
  const [storageAvailable, setStorageAvailable] = useState(true);

  useEffect(() => {
    setStorageAvailable(saveAssignments(tasks));
  }, [tasks]);

  const xp = completedXp(tasks);
  const today = localDay();
  return {
    tasks,
    lastDeleted,
    dispatch,
    storageAvailable,
    xp,
    trees: treeCountFor(xp),
    today,
    deadlines: deadlinesFor(tasks, today),
  };
}
