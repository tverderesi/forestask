const endpoint = "/student/progress/assignments";

export type Assignment = { id: string; title: string; version: number; completedAt: string | null };
export type Progress = { assignments: Assignment[]; xp: number; trees: number };
export type ProgressClient = ReturnType<typeof createProgressClient>;

export class ProgressRequestError extends Error {
  constructor(readonly reason: "expired" | "stale" | "unavailable") {
    super(reason);
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function readProgress(data: unknown): Progress {
  if (!isObject(data) || !Array.isArray(data.assignments) || !isCount(data.xp) || !isCount(data.trees)) {
    throw new ProgressRequestError("unavailable");
  }
  const ids = new Set<string>();
  const assignments = data.assignments.map((row: unknown) => {
    if (!isObject(row) || typeof row.id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(row.id) ||
        ids.has(row.id) || typeof row.title !== "string" || !isCount(row.version) || row.version === 0 ||
        (row.completedAt !== null && typeof row.completedAt !== "string")) {
      throw new ProgressRequestError("unavailable");
    }
    ids.add(row.id);
    return { id: row.id, title: row.title, version: row.version, completedAt: row.completedAt };
  });
  return { assignments, xp: data.xp, trees: data.trees };
}

// Prototype only: one in-memory client per signed-in session. No demo storage,
// fallback credentials, external origin, background writes or automatic retry.
export function createProgressClient(accessToken: string, send: typeof fetch = fetch) {
  async function request(path: string, signal: AbortSignal, payload?: object) {
    const headers = new Headers({ Authorization: `Bearer ${accessToken}` });
    if (payload) headers.set("Content-Type", "application/json");
    const response = await send(path, {
      signal, headers, method: payload ? "PATCH" : "GET",
      body: payload ? JSON.stringify(payload) : undefined,
      cache: "no-store", credentials: "omit", redirect: "error", mode: "same-origin",
    });
    if (response.status === 401) throw new ProgressRequestError("expired");
    if (payload && (response.status === 409 || response.status === 404)) {
      throw new ProgressRequestError("stale");
    }
    if (!response.ok) throw new ProgressRequestError("unavailable");
    return response.json() as Promise<unknown>;
  }

  return {
    async read(signal: AbortSignal): Promise<Progress> {
      return readProgress(await request(endpoint, signal));
    },
    async setCompleted(assignment: Assignment, completed: boolean, signal: AbortSignal) {
      const receipt = await request(endpoint + "/" + encodeURIComponent(assignment.id), signal,
        { type: "setCompleted", expectedVersion: assignment.version, completed });
      if (!isObject(receipt) || receipt.id !== assignment.id || !isCount(receipt.version) ||
          receipt.version < assignment.version) {
        throw new ProgressRequestError("unavailable");
      }
    },
  };
}
