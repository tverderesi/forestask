import { profileSchema, type Profile } from "./entities/profile";

export type ProfileSession = {
  read: (signal: AbortSignal) => Promise<unknown>;
  save: (profile: Profile, signal: AbortSignal) => Promise<unknown>;
};
export class ExpiredProfileSession extends Error {}

export async function readProfile(session: ProfileSession, signal: AbortSignal): Promise<Profile> {
  return profileSchema.parse(await session.read(signal));
}

export async function saveProfile(session: ProfileSession, profile: Profile, signal: AbortSignal): Promise<Profile> {
  return profileSchema.parse(await session.save(profileSchema.parse(profile), signal));
}
