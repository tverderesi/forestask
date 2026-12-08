import type { Avatar, RoleIntent } from "../entities/enrollment";
import type { Step } from "../entities/enrollment-state";

export const stepLabels = {
  role: "enrollmentStepRole",
  profile: "enrollmentStepProfile",
  avatar: "enrollmentStepAvatar",
} as const satisfies Record<Step, string>;

export const roleLabels = {
  student: "enrollmentStudent",
  teacher: "enrollmentTeacher",
} as const satisfies Record<RoleIntent, string>;

export const avatarLabels = {
  sprout: "enrollmentSprout",
  pine: "enrollmentPine",
  oak: "enrollmentOak",
} as const satisfies Record<Avatar, string>;

export const errorLabels = {
  role: "enrollmentRoleRequired",
  profile: "enrollmentNameRequired",
  avatar: "enrollmentAvatarRequired",
} as const satisfies Record<Step, string>;
