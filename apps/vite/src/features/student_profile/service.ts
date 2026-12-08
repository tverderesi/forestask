import { profileSchema, type Profile } from "./entities";

type Store = Pick<Storage, "getItem" | "setItem">;
const key = (id: string) => `forestask.preview.profile.${id}`;

export function readProfile(store: Store, id: string): Profile {
  try {
    const result = profileSchema.safeParse(JSON.parse(store.getItem(key(id)) ?? "null"));
    if (result.success) return result.data;
  } catch { /* use the synthetic seed */ }
  return { firstName: id, lastName: "", avatar: "original" };
}

export function writeProfile(store: Store, id: string, profile: Profile) {
  store.setItem(key(id), JSON.stringify(profile));
}
