import type { IncomingMessage, ServerResponse } from "node:http";
import { createVerifiedRoleMembershipBoundary } from "../../student_identity/principal";

type IdentityDependencies = Parameters<typeof createVerifiedRoleMembershipBoundary>[0];

/** Fixture only: never mounted by the public server. No privileged data or application actions. */
export function createStaffEntryFixture(identity: IdentityDependencies) {
  const teacher = createVerifiedRoleMembershipBoundary(identity, "teacher");
  const admin = createVerifiedRoleMembershipBoundary(identity, "admin");

  return async function staffEntry(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const path = req.url?.split("?", 1)[0];
    const resolve = path === "/teacher" ? teacher : path === "/admin" ? admin : undefined;
    const token = /^Bearer ([^\s,]+)$/iu.exec(req.headers.authorization ?? "")?.[1];

    if (req.method === "GET" && resolve && token) {
      // Unavailable identity must be indistinguishable from other denied entry.
      const membership = await resolve(token).catch(() => null);
      if (membership) {
        res.writeHead(200).end(path === "/teacher" ? "Teacher workspace (fixture)\n" : "Admin workspace (fixture)\n");
        return;
      }
    }
    res.writeHead(404).end("Not found.\n");
  };
}
