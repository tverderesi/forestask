import { z } from "zod";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const version = z.number().int().positive();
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
