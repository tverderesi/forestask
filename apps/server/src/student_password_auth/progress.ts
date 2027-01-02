import type { IncomingMessage, ServerResponse } from "node:http";
import type { mongo } from "mongoose";
import { createCookieStudentIdentityBoundary } from "../student_identity/principal";
import { createFixtureMongoStore } from "../student_progress_write_fixture/mongo-store";
import { createProgressWriteHandler } from "../student_progress_write_fixture/http";
import { createPasswordAuth, resolvePasswordStudent } from "./auth";

/**
 * Unmounted cookie transport for the disposable progress database.
 * The trusted assembler supplies the exact HTTPS origin and the password auth
 * instance; no request can supply an owner, role, bearer token, or forwarded IP.
 */
export async function createCookieProgressFixture(
  db: mongo.Db,
  auth: ReturnType<typeof createPasswordAuth>,
  baseURL: string,
) {
  const origin = new URL(baseURL);
  if (origin.protocol !== "https:" || origin.origin !== baseURL || auth.options.baseURL !== baseURL) {
    throw new Error("Private progress requires an exact HTTPS origin.");
  }
  const resolveStudent = createCookieStudentIdentityBoundary(
    (headers) => resolvePasswordStudent(auth, headers),
  );
  const progress = await createFixtureMongoStore(db, { resolveStudent });
  const handle = createProgressWriteHandler(progress, (req) => {
    // Construct a fresh credential per operation, only from the cookie.
    const headers = new Headers();
    if (req.headers.cookie) headers.set("cookie", req.headers.cookie);
    return headers;
  });
  return async (req: IncomingMessage, res: ServerResponse) => {
    const suppliedOrigin = req.headersDistinct.origin;
    const fetchSite = req.headersDistinct["sec-fetch-site"];
    const mutation = req.method !== "GET" && req.method !== "HEAD";
    // Require the browser's exact Origin on mutations. Reject an explicit
    // foreign origin or cross-site fetch metadata even for reads.
    if ((mutation && suppliedOrigin?.length !== 1) ||
        (suppliedOrigin && (suppliedOrigin.length !== 1 || suppliedOrigin[0] !== origin.origin)) ||
        (fetchSite && (fetchSite.length !== 1 || !["same-origin", "none"].includes(fetchSite[0]))) ||
        req.headersDistinct.authorization) {
      res.writeHead(403, {
        "Cache-Control": "no-store",
        "Content-Type": "application/json; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      }).end(JSON.stringify({ code: "FORBIDDEN" }));
      return;
    }
    await handle(req, res);
  };
}
