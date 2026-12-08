import { z } from "zod";

export const roleIntentSchema = z.enum(["student", "teacher"]);
export type RoleIntent = z.infer<typeof roleIntentSchema>;
export const avatarSchema = z.enum(["sprout", "pine", "oak"]);
export type Avatar = z.infer<typeof avatarSchema>;
export const displayNameLimit = 48;
export const displayNameSchema = z.string().trim().min(1).max(displayNameLimit);
export const enrollmentSchema = z.object({
  roleIntent: roleIntentSchema,
  displayName: displayNameSchema,
  avatar: avatarSchema,
}).strict();
export type Enrollment = z.infer<typeof enrollmentSchema>;
