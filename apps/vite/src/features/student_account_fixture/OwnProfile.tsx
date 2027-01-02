import { useEffect, useRef, useState, type FormEvent } from "react";
import { Input } from "@tverderesi/tessellate/input";
import { Button } from "@/ui/button";
import { profileSchema, avatarSchema, type Profile } from "../student_profile/entities/profile";
import { z } from "zod";
import { profileLabels } from "./profile-labels";

const snapshotSchema = z.union([
  z.object({ version: z.literal(0), profile: z.null() }).strict(),
  z.object({ version: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER - 1), profile: profileSchema }).strict(),
]);
type Snapshot = z.infer<typeof snapshotSchema>;
type Language = keyof typeof profileLabels;
const path = "/student/profile/own";
const empty: Profile = { firstName: "", lastName: "", avatar: "sprout" };

export function OwnProfile({ sessionID, language, onExpired }: { sessionID: string; language: Language; onExpired: () => void }) {
  const labels = profileLabels[language];
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [draft, setDraft] = useState<Profile>(empty);
  const [state, setState] = useState<"loading" | "ready" | "saving" | "saved" | "refresh" | "invalid">("loading");
  const alive = useRef(false);
  const busy = useRef(false);
  const expired = useRef(onExpired);
  expired.current = onExpired;

  async function request(input?: { expectedVersion: number; profile: Profile }): Promise<Snapshot | undefined> {
    const headers = new Headers({ "X-Forestask-Session": sessionID });
    if (input) headers.set("Content-Type", "application/json");
    const result = await fetch(path, { method: input ? "PUT" : "GET", headers, credentials: "same-origin",
      mode: "same-origin", redirect: "error", cache: "no-store", body: input ? JSON.stringify(input) : undefined });
    if (result.status === 401) {
      if (alive.current) expired.current();
      return;
    }
    if (!result.ok) throw new Error("PROFILE_UNAVAILABLE");
    return snapshotSchema.parse(await result.json());
  }

  async function reload() {
    if (busy.current) return;
    busy.current = true; setState("loading");
    try {
      const next = await request();
      if (alive.current && next) { setSnapshot(next); setDraft(next.profile ?? empty); setState("ready"); }
    } catch { if (alive.current) setState("refresh"); }
    finally { busy.current = false; }
  }
  // An explicit open/reload issues a read only. Cleanup removes all draft
  // state on account switch and ignores late responses after unmount.
  useEffect(() => { alive.current = true; void reload(); return () => { alive.current = false; }; }, [sessionID]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !snapshot || state === "refresh") return;
    const parsed = profileSchema.safeParse(draft);
    if (!parsed.success || /[\u0000-\u001f\u007f]/u.test(parsed.data.firstName + parsed.data.lastName)) {
      setState("invalid"); return;
    }
    const expectedVersion = snapshot.version;
    busy.current = true; setState("saving");
    try {
      const next = await request({ expectedVersion, profile: parsed.data });
      if (alive.current && next) {
        if (next.version !== expectedVersion + 1 || !next.profile ||
            next.profile.firstName !== parsed.data.firstName || next.profile.lastName !== parsed.data.lastName ||
            next.profile.avatar !== parsed.data.avatar) throw new Error("PROFILE_INVALID_RECEIPT");
        setSnapshot(next); setDraft(next.profile); setState("saved");
      }
    } catch {
      // Conflict, invalid receipt, or ambiguous result: no automatic retry.
      if (alive.current) setState("refresh");
    } finally { busy.current = false; }
  }

  return <section aria-labelledby="own-profile-heading" className="grid gap-3 rounded-xl bg-base-200 p-4">
    <h3 id="own-profile-heading" className="text-lg font-semibold">{labels.heading}</h3>
    {state === "loading" && <p role="status">{labels.loading}</p>}
    {snapshot && <form className="grid gap-3" onSubmit={event => void save(event)}>
      <fieldset className="grid min-w-0 gap-3" disabled={["loading", "saving", "refresh"].includes(state)}>
        <label className="grid gap-1">{labels.firstName}<Input value={draft.firstName} required maxLength={60}
          onChange={event => { setDraft({ ...draft, firstName: event.currentTarget.value }); setState("ready"); }} /></label>
        <label className="grid gap-1">{labels.lastName}<Input value={draft.lastName} maxLength={60}
          onChange={event => { setDraft({ ...draft, lastName: event.currentTarget.value }); setState("ready"); }} /></label>
        <fieldset className="flex flex-wrap gap-3"><legend>{labels.avatar}</legend>
          {avatarSchema.options.map(avatar => <label key={avatar} className="flex items-center gap-2">
            <Input type="radio" name="own-avatar" checked={draft.avatar === avatar}
              onChange={() => { setDraft({ ...draft, avatar }); setState("ready"); }} />{labels[avatar]}
          </label>)}
        </fieldset>
        <Button type="submit" className="min-h-11">{labels.save}</Button>
      </fieldset>
    </form>}
    {state === "invalid" && <p role="status">{labels.invalid}</p>}
    {state === "saved" && <p role="status">{labels.saved}</p>}
    {state === "saving" && <p role="status">{labels.saving}</p>}
    {state === "refresh" && <><p role="status">{labels.refreshRequired}</p>
      <Button type="button" onClick={() => void reload()}>{labels.reload}</Button></>}
  </section>;
}
