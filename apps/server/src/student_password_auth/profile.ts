import type { IncomingMessage, ServerResponse } from "node:http";
import type { mongo } from "mongoose";
import { z } from "zod";
import { createPasswordAuth, resolveBoundPasswordStudent } from "./auth";

export const profilePath = "/student/profile/own";
const version = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER - 1);
const name = z.string().trim().max(60).refine(value => !/[\u0000-\u001f\u007f]/u.test(value));
const fields = z.object({
  firstName: name.refine(value => value.length > 0),
  lastName: name,
  avatar: z.enum(["sprout", "pine", "oak"]),
}).strict();
const update = z.object({ expectedVersion: version, profile: fields }).strict();
const stored = z.object({ version: version.min(1), profile: fields }).strict();
type Record = { _id: string; version: number; profile: z.infer<typeof fields> };
const options = { collation: { locale: "simple" }, readPreference: "primary" } as const;
const maxBody = 2048;

class Invalid extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}
async function body(req: IncomingMessage) {
  if (req.headersDistinct["content-type"]?.length !== 1 ||
      req.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new Invalid(415, "JSON_REQUIRED");
  }
  if (Number(req.headers["content-length"]) > maxBody) throw new Invalid(413, "BODY_TOO_LARGE");
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > maxBody) throw new Invalid(413, "BODY_TOO_LARGE");
    chunks.push(bytes);
  }
  try { return update.parse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size)))); }
  catch { throw new Invalid(400, "INVALID_INPUT"); }
}

/** Disposable own-profile route only. No generic Better Auth user update,
 * account identifier, email, role, URL, MFA, or membership fields accepted. */
export function createCookieProfileFixture(db: mongo.Db, auth: ReturnType<typeof createPasswordAuth>, baseURL: string) {
  if (!/^forestask_progress_fixture_[a-z0-9]{1,32}$/.test(db.databaseName) ||
      new URL(baseURL).origin !== baseURL || new URL(baseURL).protocol !== "https:" || auth.options.baseURL !== baseURL) {
    throw new Error("Own-profile fixture requires a disposable database and exact HTTPS origin.");
  }
  const records = db.collection<Record>("student_profiles_v1", { writeConcern: { w: "majority" }, readConcern: { level: "majority" } });
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    function send(status: number, result: object) { res.writeHead(status).end(JSON.stringify(result)); }
    try {
      if (req.url !== profilePath) return send(404, { code: "NOT_FOUND" });
      if (req.method !== "GET" && req.method !== "PUT") {
        res.setHeader("Allow", "GET, PUT");
        return send(405, { code: "METHOD_NOT_ALLOWED" });
      }
      const origin = req.headersDistinct.origin, site = req.headersDistinct["sec-fetch-site"];
      if ((req.method === "PUT" && origin?.length !== 1) ||
          (origin && (origin.length !== 1 || origin[0] !== baseURL)) ||
          (site && (site.length !== 1 || !["same-origin", "none"].includes(site[0]))) ||
          req.headersDistinct.authorization) return send(403, { code: "FORBIDDEN" });

      // Parse a bounded request before the fresh cookie check; do not hold a
      // verified session while waiting for the caller to finish sending it.
      const mutation = req.method === "PUT" ? await body(req) : undefined;
      const headers = new Headers();
      const expected = req.headersDistinct["x-forestask-session"];
      if (expected?.length === 1) headers.set("x-forestask-session", expected[0]);
      if (req.headersDistinct.cookie?.length === 1 && req.headers.cookie) headers.set("cookie", req.headers.cookie);
      const student = await resolveBoundPasswordStudent(auth, headers);
      if (!student) return send(401, { code: "UNAUTHENTICATED" });
      const key = { _id: student.accountId };
      if (!mutation) {
        const row = await records.findOne(key, options);
        return send(200, row ? stored.parse({ version: row.version, profile: row.profile }) : { version: 0, profile: null });
      }
      const { expectedVersion, profile } = mutation;
      const next = { version: expectedVersion + 1, profile };
      // Validate existing state before updates; never overwrite corrupt data.
      const current = await records.findOne(key, options);
      const currentVersion = current ? stored.parse({ version: current.version, profile: current.profile }).version : 0;
      if (currentVersion !== expectedVersion || next.version >= Number.MAX_SAFE_INTEGER) return send(409, { code: "CONFLICT" });
      if (expectedVersion === 0) {
        try { await records.insertOne({ ...key, ...next }); }
        catch (error) {
          if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) return send(409, { code: "CONFLICT" });
          throw error;
        }
      } else {
        const result = await records.updateOne({ ...key, version: expectedVersion }, { $set: next }, { collation: options.collation });
        if (result.matchedCount !== 1) return send(409, { code: "CONFLICT" });
      }
      return send(200, next);
    } catch (error) {
      if (error instanceof Invalid) return send(error.status, { code: error.code });
      return send(503, { code: "UNAVAILABLE" });
    }
  };
}
