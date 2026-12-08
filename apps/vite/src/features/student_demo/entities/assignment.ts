import { z } from "zod";

export const formLimits = { title: 120, subject: 60, instructions: 2000 } as const;

const activitySchema = z.enum(["homework", "test"]);
const instructionsSchema = z.string().transform((value) => value.trim().slice(0, formLimits.instructions) || undefined);
export const activityTypes = activitySchema.options;
export type ActivityType = z.infer<typeof activitySchema>;

const assignmentSchema = z.object({
  id: z.string(),
  title: z.string(),
  subject: z.string(),
  due: z.string(),
  completed: z.boolean(),
  xp: z.number().finite().nonnegative(),
  // v1 cards can predate these fields; corrupted metadata must not discard progress.
  activity: activitySchema.optional().catch(undefined),
  instructions: instructionsSchema.optional().catch(undefined),
});
export const storedAssignmentsSchema = z.array(assignmentSchema);
export type Task = z.infer<typeof assignmentSchema>;

export const assignmentDetailsSchema = assignmentSchema
  .pick({ title: true, subject: true, due: true, activity: true, instructions: true })
  .extend({
    title: z.string().trim().min(1).max(formLimits.title),
    subject: z.string().trim().transform((value) => value.slice(0, formLimits.subject)),
  });
export type TaskDetails = z.infer<typeof assignmentDetailsSchema>;
