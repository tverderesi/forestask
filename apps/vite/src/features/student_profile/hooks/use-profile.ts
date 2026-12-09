import { useEffect, useRef, useState } from "react";
import { profileSchema, type Profile } from "../entities/profile";
import { ExpiredProfileSession, readProfile, saveProfile, type ProfileSession } from "../service";

type State =
  | { kind: "loading" | "expired" | "read-error" }
  | { kind: "ready"; profile: Profile; draft: Profile; save: "idle" | "saving" | "saved" | "invalid" | "error" };

export function useProfile(session: ProfileSession) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [retry, setRetry] = useState(0);
  const request = useRef<AbortController | null>(null);
  const activeSave = useRef(false);

  useEffect(() => {
    const current = new AbortController();
    request.current = current;
    activeSave.current = false;
    readProfile(session, current.signal).then(
      (profile) => {
        if (!current.signal.aborted) setState({ kind: "ready", profile, draft: profile, save: "idle" });
      },
      (error: unknown) => {
        if (!current.signal.aborted) setState({ kind: error instanceof ExpiredProfileSession ? "expired" : "read-error" });
      },
    );
    return () => current.abort();
  }, [session, retry]);

  function reload() {
    request.current?.abort();
    setState({ kind: "loading" });
    setRetry((previous) => previous + 1);
  }

  function change<K extends keyof Profile>(key: K, value: Profile[K]) {
    setState((previous) => previous.kind === "ready" && previous.save !== "saving"
      ? { ...previous, draft: { ...previous.draft, [key]: value }, save: "idle" }
      : previous);
  }

  async function submit() {
    const current = request.current;
    if (!current || current.signal.aborted || state.kind !== "ready" || activeSave.current) return;
    const parsed = profileSchema.safeParse(state.draft);
    if (!parsed.success) {
      setState({ ...state, save: "invalid" });
      return;
    }
    activeSave.current = true;
    setState({ ...state, save: "saving" });
    try {
      const profile = await saveProfile(session, parsed.data, current.signal);
      if (!current.signal.aborted) setState({ kind: "ready", profile, draft: profile, save: "saved" });
    } catch (error) {
      if (!current.signal.aborted) setState(error instanceof ExpiredProfileSession
        ? { kind: "expired" }
        : { ...state, save: "error" });
    } finally {
      if (!current.signal.aborted) activeSave.current = false;
    }
  }

  return { state, reload, change, submit };
}
