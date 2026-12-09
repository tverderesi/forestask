import { z } from "zod";
export const accounts = ["alex", "sam"] as const;
export type Account = (typeof accounts)[number];
export const avatarSchema = z.enum(["sprout", "pine", "oak"]);
export const profileSchema = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().max(60),
  avatar: avatarSchema,
}).strict();
export type Profile = z.infer<typeof profileSchema>;
