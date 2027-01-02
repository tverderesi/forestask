import { z } from "zod";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const version = z.number().int().positive();
export const assignmentDetailsSchema = z.strictObject({
  title: z.string().trim().min(1).max(120),
  subject: z.string().trim().max(60),
  due: z.iso.date().refine(value => /^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(value)).nullable(),
});
export type AssignmentDetails = z.infer<typeof assignmentDetailsSchema>;
export const createAssignmentSchema = assignmentDetailsSchema.extend({ id });
export const editAssignmentSchema = assignmentDetailsSchema.extend({ id, expectedVersion: version });
export const versionedAssignmentSchema = z.strictObject({ id, expectedVersion: version });
const assignment = z.strictObject({
  id,
  version,
  title: z.string().min(1).max(120),
  subject: z.string().max(60),
  due: z.iso.date().nullable(),
  completedAt: z.iso.datetime().nullable(),
});

export const progressSchema = z.strictObject({
  assignments: z.array(assignment),
  xp: z.number().int().nonnegative(),
  trees: z.number().int().nonnegative(),
}).refine(({ assignments }) => new Set(assignments.map((row) => row.id)).size === assignments.length);
export const completionRequestSchema = z.strictObject({ id, expectedVersion: version, completed: z.boolean() });
export const completionReceiptSchema = z.strictObject({ id, version });

const plot = z.number().int().min(0).max(15);
const layoutVersion = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const groveSnapshotSchema = z.strictObject({
  version: layoutVersion,
  plots: z.array(plot).max(16).refine((plots) => new Set(plots).size === plots.length),
});
export const groveMoveSchema = z.strictObject({
  expectedVersion: layoutVersion.refine((value) => value < Number.MAX_SAFE_INTEGER),
  slot: plot,
  plot,
});
