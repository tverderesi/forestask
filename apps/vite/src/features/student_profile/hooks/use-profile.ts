import { useState } from "react";
import { avatars, profileSchema, type Profile } from "../entities";
import { readProfile, writeProfile } from "../service";

export function useProfile(id: string, storage: Pick<Storage, "getItem" | "setItem">) {
  const [profile, setProfile] = useState(() => readProfile(storage, id));
  const [form, setForm] = useState(profile);
  const [status, setStatus] = useState<"saved" | "invalid" | "unavailable" | null>(null);
  function save() {
    const parsed = profileSchema.safeParse(form);
    if (!parsed.success) { setStatus("invalid"); return; }
    try {
      writeProfile(storage, id, parsed.data);
      setProfile(parsed.data);
      setForm(parsed.data);
      setStatus("saved");
    } catch { setStatus("unavailable"); }
  }
  function change<K extends keyof Profile>(field: K, value: Profile[K]) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setStatus(null);
  }
  return { avatars, profile, form, status, save, change };
}
