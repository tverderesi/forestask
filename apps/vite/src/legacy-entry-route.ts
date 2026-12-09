export type LegacyEntry = "landing" | "account" | "admin" | "loading" | "not-found";

const accountPaths = new Set(["/app", "/app/login", "/app/register", "/app/home", "/app/home/profile"]);

export function resolveLegacyEntry(pathname: string): LegacyEntry {
  const path = pathname.replace(/\/+$/, "").toLowerCase() || "/";
  if (path === "/") return "landing";
  if (accountPaths.has(path)) return "account";
  if (path === "/admin") return "admin";
  if (path === "/loading") return "loading";
  return "not-found";
}
