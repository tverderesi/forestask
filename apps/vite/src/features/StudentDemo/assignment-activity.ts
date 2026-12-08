// Activity types present on the original Forestask cards.
export const activityLabels = {
  homework: "demoActivityHomework",
  test: "demoActivityTest",
} as const;

export type ActivityType = keyof typeof activityLabels;
export const activityTypes = Object.keys(activityLabels) as ActivityType[];

export function isActivityType(value: unknown): value is ActivityType {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(activityLabels, value);
}
