import { z } from "zod";

export const avatars = ["original", "leaf", "tree"] as const;
export const profileSchema = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().max(60),
  avatar: z.enum(avatars),
});
export type Profile = z.infer<typeof profileSchema>;
