import { savedLayoutSchema, type GroveLayout } from "./entities/layout";

export const groveStorageKey = "forestask.demo-grove.v1";

export function readGrove(): GroveLayout {
  try {
    const parsed = savedLayoutSchema.safeParse(JSON.parse(localStorage.getItem(groveStorageKey) ?? "[]"));
    if (parsed.success) return parsed.data;
  } catch {
    // Editing still works in memory.
  }
  return [];
}

export function saveGrove(preferred: GroveLayout) {
  try {
    localStorage.setItem(groveStorageKey, JSON.stringify(preferred));
    return true;
  } catch {
    return false;
  }
}
