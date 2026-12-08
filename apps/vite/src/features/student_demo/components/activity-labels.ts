import type { ActivityType } from "../entities/assignment";

export const activityLabels = {
  homework: "demoActivityHomework",
  test: "demoActivityTest",
} as const satisfies Record<ActivityType, string>;
