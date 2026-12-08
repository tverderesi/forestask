import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { createRoot } from "react-dom/client";
import { StudentDemo } from "../features/StudentDemo";
import type { TaskStoreOptions } from "../features/StudentDemo/tasks";
import { ProfileEditor, ProfileGreeting, ProfileProvider } from "../features/student_profile";
import { locales, translationReady } from "../config/translation";
import "../index.css";

const samples = { Alex: "Read the next chapter", Sam: "Try five practice problems" } as const;
type Sample = keyof typeof samples;
const session = "forestask.fixture.viewer";
function get(name: string) {
  try { return sessionStorage.getItem(name); } catch { return null; }
}
function put(name: string, value: string | null) {
  try {
    if (value === null) sessionStorage.removeItem(name);
    else sessionStorage.setItem(name, value);
    return true;
  } catch { return false; }
}

const storage = {
  getItem: get,
  setItem(name: string, value: string) {
    if (!put(name, value)) throw new Error("Tab storage is unavailable.");
  },
};

function SampleWorkspace({ sample, signOut }: { sample: Sample; signOut: () => void }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(() => location.hash === "#profile");
  useEffect(() => {
    const change = () => setEditing(location.hash === "#profile");
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  const store = useMemo<TaskStoreOptions>(() => ({
    storage, key: `forestask.preview.assignments.${sample}`,
    defaults: [{ id: "sample-task", title: samples[sample], subject: sample === "Alex" ? "Literature" : "Math",
      due: "", xp: 100, completed: false }],
  }), [sample]);

  return <ProfileProvider id={sample} storage={storage}>
    <header className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 sm:px-8">
      <ProfileGreeting />
      <nav aria-label={t("workspace.label")} className="flex flex-wrap items-center gap-2">
        <a className="btn btn-ghost min-h-11" href="#home" aria-current={!editing ? "page" : undefined}>{t("workspace.home")}</a>
        <a className="btn btn-ghost min-h-11" href="#profile" aria-current={editing ? "page" : undefined}>{t("profile.edit")}</a>
        <button type="button" className="btn btn-ghost min-h-11" onClick={signOut}>{t("workspace.signOut")}</button>
      </nav>
    </header>
    {editing ? <ProfileEditor /> : <StudentDemo workspace store={store} />}
  </ProfileProvider>;
}

function StudentPreview() {
  const { t, i18n } = useTranslation();
  const [sample, setSample] = useState<Sample | null>(() => {
    const stored = get(session);
    return stored === "Alex" || stored === "Sam" ? stored : null;
  });
  function select(next: Sample | null) {
    put(session, next);
    if (next !== null) location.hash = "home";
    setSample(next);
  }
  return <main className="space-y-6 pt-5">
    <div className="mx-auto max-w-4xl px-4 sm:px-8">
      <p className="text-sm font-semibold text-primary">{t("workspace.preview")}</p>
      <h1 className="text-4xl font-bold">Forestask</h1>
      <label className="my-3 inline-flex items-center gap-2">{t("workspace.language")}
        <select className="select" value={i18n.language} onChange={(event) => void i18n.changeLanguage(event.target.value)}>
          {Object.entries(locales).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
      </label>
      {!sample && <><p className="my-3">{t("workspace.signIn")}</p>
        <div className="flex flex-wrap gap-2" aria-label={t("workspace.signIn")} role="group">
          {(["Alex", "Sam"] as const).map((account) => <button key={account} type="button"
            className="btn btn-outline min-h-11" onClick={() => select(account)}>{t("workspace.continue", { name: account })}</button>)}
        </div></>}
    </div>
    {sample && <SampleWorkspace key={sample} sample={sample} signOut={() => select(null)} />}
  </main>;
}
export default StudentPreview;
void translationReady.then(() => createRoot(document.getElementById("root")!).render(<StudentPreview />));
