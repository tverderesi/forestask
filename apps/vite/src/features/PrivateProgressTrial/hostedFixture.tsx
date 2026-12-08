import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { PrivateProgressTrial } from "./PrivateProgressTrial";
import { ProgressRequestError, type Assignment, type ProgressClient } from "./client";
import "../../index.css";

const samples = { Alex: "Read the next chapter", Sam: "Try five practice problems" } as const;
type Sample = keyof typeof samples;
const session = "forestask.fixture.viewer";
const key = (sample: Sample) => `forestask.fixture.progress.${sample}`;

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

function fixtureClient(sample: Sample): ProgressClient {
  function readRow(): Assignment {
    let stored: { version?: unknown; completedAt?: unknown } | null = null;
    try { stored = JSON.parse(get(key(sample)) ?? "null"); } catch { /* fall back to the fixture */ }
    return {
      id: "sample-task",
      title: samples[sample],
      version: typeof stored?.version === "number" && Number.isSafeInteger(stored.version)
        && stored.version >= 1 && stored.version < Number.MAX_SAFE_INTEGER ? stored.version : 1,
      completedAt: typeof stored?.completedAt === "string" ? stored.completedAt : null,
    };
  }
  return {
    async read(signal) {
      signal.throwIfAborted();
      const row = readRow();
      return { assignments: [row], xp: row.completedAt ? 100 : 0, trees: row.completedAt ? 1 : 0 };
    },
    async setCompleted(row, completed, signal) {
      signal.throwIfAborted();
      const current = readRow();
      if (row.id !== current.id || row.version !== current.version) throw new ProgressRequestError("stale");
      const version = current.version + 1;
      if (!put(key(sample), JSON.stringify({ version, completedAt: completed ? new Date().toISOString() : null }))) {
        throw new ProgressRequestError("unavailable");
      }
    },
  };
}

function HostedFixture() {
  const [sample, setSample] = useState<Sample | null>(() => {
    const stored = get(session);
    return stored === "Alex" || stored === "Sam" ? stored : null;
  });
  const client = useMemo(() => sample ? fixtureClient(sample) : null, [sample]);
  function select(next: Sample | null) {
    put(session, next);
    setSample(next);
  }

  return <main className="mx-auto max-w-2xl space-y-6 p-6 sm:p-10">
    <header className="space-y-2">
      <p className="text-sm font-semibold text-primary">Private test preview</p>
      <h1 className="text-4xl font-bold">Forestask</h1>
      <p>Try the signed-in screens with sample accounts. Changes stay in this browser tab. No real accounts or private records are connected.</p>
    </header>
    <div className="flex flex-wrap gap-2" aria-label="Sample sign-ins" role="group">
      {(["Alex", "Sam"] as const).map((account) => <button key={account} type="button"
        className="btn btn-outline min-h-11" aria-pressed={sample === account} onClick={() => select(account)}>
        Continue as {account}
      </button>)}
      {sample && <button type="button" className="btn btn-ghost min-h-11" onClick={() => select(null)}>Sign out</button>}
    </div>
    {sample && <h2 className="text-xl font-semibold">{sample}’s assignments</h2>}
    <div className="rounded-xl bg-base-200 p-5 [&_button]:btn [&_button]:btn-sm">
      <PrivateProgressTrial client={client} />
    </div>
  </main>;
}
createRoot(document.getElementById("root")!).render(<HostedFixture />);
