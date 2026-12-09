import type { ClassroomStore } from "../application/classroom";
import type { Classroom } from "../domain/classroom";

export function memoryClassroom(seed: ReadonlyMap<string, Classroom>): ClassroomStore {
  const classes = structuredClone(new Map(seed));
  return {
    read: (classId) => structuredClone(classes.get(classId)),
    transact(classId, transition) {
      const state = classes.get(classId);
      if (!state) return "unavailable";
      const { result, next } = transition(structuredClone(state));
      if (next) classes.set(classId, structuredClone(next));
      return result;
    },
  };
}
