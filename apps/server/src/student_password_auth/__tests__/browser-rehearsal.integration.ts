import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, request as httpsRequest } from "node:https";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { MongoClient } from "mongodb";
import mongoose from "mongoose";
import { authDatabaseName, createMongoPasswordAuth, requiredAuthIndexes } from "../auth";
import { createCookieProgressFixture } from "../progress";
import { createCookieProfileFixture, profilePath } from "../profile";
import { browserFixtureConfig } from "../../student_progress_write_fixture/__tests__/fixture-browser-proof";

const config = browserFixtureConfig(process.env);
const entry = "/e2e/student-account-fixture.html";
const assignments = "/student/progress/assignments";
const password = "Synthetic fixture password 123";
const replacement = "Synthetic replacement password 456";

function totp(secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  assert.match(secret, /^[A-Z2-7]+$/);
  const bits = [...secret].map((c) => alphabet.indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", key).update(counter).digest();
  return String((digest.readUInt32BE(digest[digest.length - 1] & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

// The Playwright dependency is deliberately external to the app. The existing
// CI browser harness installs its pinned version in a disposable directory.
type Locator = {
  fill(value: string): Promise<void>;
  click(): Promise<void>;
  waitFor(options?: { state: "visible" | "hidden" }): Promise<void>;
  textContent(): Promise<string | null>;
  first(): Locator;
  getByRole(role: string, options?: { name?: string; exact?: boolean }): Locator;
  filter(options: { hasText: string }): Locator;
};
type Page = {
  goto(url: string): Promise<unknown>;
  reload(): Promise<unknown>;
  close(): Promise<void>;
  route(pattern: string, handler: (route: { abort(): Promise<void>; continue(): Promise<void> }) => Promise<void>): Promise<void>;
  url(): string;
  locator(selector: string): Locator;
  getByRole(role: string, options?: { name?: string; exact?: boolean }): Locator;
  getByLabel(name: string, options?: { exact?: boolean }): Locator;
  getByText(text: string, options?: { exact?: boolean }): Locator;
  evaluate<T, U>(fn: (arg: U) => T | Promise<T>, arg: U): Promise<T>;
};
type BrowserContext = {
  newPage(): Promise<Page>;
  close(): Promise<void>;
  route(pattern: string, handler: (route: { request(): { url(): string }; abort(): Promise<void>; continue(): Promise<void> }) => Promise<void>): Promise<void>;
  cookies(): Promise<Array<{ name: string; value: string; secure: boolean; httpOnly: boolean; sameSite: string }>>;
};
type Browser = {
  newContext(options: { ignoreHTTPSErrors: boolean; serviceWorkers: "block"; viewport?: { width: number; height: number }; isMobile?: boolean; hasTouch?: boolean }): Promise<BrowserContext>;
  close(): Promise<void>;
};

test("actual HTTPS browser accounts isolate cookie-authorized progress and revoke sessions", { skip: !config, timeout: 120_000 }, async () => {
  assert.ok(config);
  const mongoPort = Number(process.env.MIGRATION_REHEARSAL_PORT);
  assert.ok(Number.isSafeInteger(mongoPort) && mongoPort >= 1024 && mongoPort <= 65535);
  const uri = `mongodb://127.0.0.1:${mongoPort}/?directConnection=true`;
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  const progressClient = new mongoose.mongo.MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  const work = mkdtempSync(join(tmpdir(), "forestask-account-tls-"));
  const mail = new Map<string, { verification?: string; reset?: string }>();
  const fixtureSuffix = randomUUID();
  let origin = "";
  let auth: Awaited<ReturnType<typeof createMongoPasswordAuth>>;
  let progress: Awaited<ReturnType<typeof createCookieProgressFixture>>;
  let profile: ReturnType<typeof createCookieProfileFixture>;
  let browser: Browser | undefined;
  const errors: string[] = [];
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=127.0.0.1",
    "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", join(work, "key.pem"), "-out", join(work, "cert.pem")], { stdio: "ignore" });
  const server = createServer({ key: readFileSync(join(work, "key.pem")), cert: readFileSync(join(work, "cert.pem")) }, async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", origin);
      if (url.origin !== origin || req.headers.host !== new URL(origin).host) {
        res.writeHead(403).end(); return;
      }
      if (url.pathname.startsWith("/api/auth/")) {
        const headers = new Headers();
        for (const name of ["cookie", "origin", "content-type", "sec-fetch-site", "sec-fetch-mode", "sec-fetch-dest", "referer"]) {
          const value = req.headers[name];
          if (typeof value === "string") headers.set(name, value);
        }
        // Reject any caller-supplied forwarded identity: only the trusted
        // loopback transport provides the fixture rate-limit address.
        headers.set("x-forestask-verified-client-ip", "127.0.0.1");
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 16_384) { res.writeHead(413).end(); return; }
        }
        const response = await auth.handler(new Request(url, { method: req.method, headers, body: body || undefined }));
        for (const [name, value] of response.headers) if (name !== "set-cookie") res.setHeader(name, value);
        res.setHeader("Cache-Control", "no-store");
        if (response.headers.getSetCookie().length) res.setHeader("Set-Cookie", response.headers.getSetCookie());
        res.writeHead(response.status).end(Buffer.from(await response.arrayBuffer()));
      } else if (url.pathname === profilePath) {
        await profile(req, res);
      } else if (url.pathname.startsWith("/student/progress/")) {
        await progress(req, res);
      } else if (req.method === "GET") {
        // Proxy only the disposable Vite development server. Never forward
        // browser cookies, auth headers, or the request's origin to Vite.
        const upstream = await fetch(`http://127.0.0.1:${config.port}${url.pathname}${url.search}`, { redirect: "error" });
        res.writeHead(upstream.status, { "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream", "Cache-Control": "no-store" })
          .end(Buffer.from(await upstream.arrayBuffer()));
      } else res.writeHead(405).end();
    } catch {
      // No credentials, link tokens, or account information in test logs.
      errors.push("fixture request failed");
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
  try {
    await Promise.all([client.connect(), progressClient.connect()]);
    assert.equal((await client.db("admin").command({ hello: 1 })).setName, "forestask-migration-ci");
    const db = client.db(authDatabaseName);
    // CI already ran the synthetic password auth proof. Use unique test names;
    // do not drop or modify its existing accounts. Refuse unexpected user data.
    for (const user of await db.collection("user").find({}, { projection: { email: 1 } }).toArray()) {
      assert.match(user.email, /@example\.test$/);
    }
    for (const index of requiredAuthIndexes) {
      if (!(await db.listCollections({ name: index.collection }).hasNext())) {
        await db.collection(index.collection).createIndex(index.keys, { name: index.name, unique: true });
      }
    }
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    origin = `https://127.0.0.1:${address.port}`;
    const capture = (kind: "verification" | "reset") => async ({ user, url }: { user: { email: string }; url: string }) => {
      assert.match(user.email, /@example\.test$/);
      assert.equal(new URL(url).origin, origin);
      mail.set(user.email, { ...mail.get(user.email), [kind]: url });
    };
    auth = await createMongoPasswordAuth(client, { baseURL: origin, secret: randomBytes(32).toString("hex"),
      sendVerification: capture("verification"), sendReset: capture("reset") });
    const contents = progressClient.db("forestask_progress_fixture_" + randomUUID().replaceAll("-", ""));
    assert.deepEqual(await contents.listCollections().toArray(), []);
    progress = await createCookieProgressFixture(contents, auth, origin);
    profile = createCookieProfileFixture(contents, auth, origin);
    const { chromium } = createRequire(join(config.tools, "package.json"))("playwright-core") as {
      chromium: { launch(options: { executablePath: string }): Promise<Browser> };
    };
    browser = await chromium.launch({ executablePath: config.executable });
    async function open(mobile = false) {
      const context = await browser!.newContext({ ignoreHTTPSErrors: true, serviceWorkers: "block",
        ...(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {}) });
      await context.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      const page = await context.newPage();
      await page.goto(origin + entry);
      return { context, page };
    }
    const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
    const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
    const login = async (page: Page, email: string, pass: string) => {
      await heading(page, "Sign in").waitFor();
      await page.getByLabel("Email", { exact: true }).fill(email);
      await page.getByLabel("Password", { exact: true }).fill(pass);
      await button(page, "Sign in").click();
    };
    const request = (page: Page, method: string, path: string, body?: object, expectation?: string) => page.evaluate(async ({ method, path, body, expectation }) => {
      // Test-only direct HTTP calls acquire the current session's record ID.
      // The UI instead retains its original binding in the workspace.
      const current = await fetch("/api/auth/get-session", { credentials: "same-origin", cache: "no-store" }).then(r => r.json());
      const expected = expectation ?? current?.session?.id;
      const headers = new Headers(body ? { "Content-Type": "application/json" } : undefined);
      if (typeof expected === "string") headers.set("X-Forestask-Session", expected);
      const r = await fetch(path, { method, credentials: "same-origin", cache: "no-store",
        headers, body: body ? JSON.stringify(body) : undefined });
      return { status: r.status, cache: r.headers.get("cache-control"), data: await r.json() };
    }, { method, path, body, expectation });
    const assertPrivate = async (page: Page) => {
      await heading(page, "Account verified").waitFor();
      assert.equal((await request(page, "GET", assignments)).status, 200);
      assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length], null), [0, 0]);
    };
    async function createStudent(label: string) {
      const { context, page } = await open();
      const email = `${label}-${fixtureSuffix}@example.test`;
      await heading(page, "Sign in").waitFor();
      await button(page, "Create account").click();
      await page.getByLabel("Name", { exact: true }).fill("Synthetic " + label);
      await page.getByLabel("Email", { exact: true }).fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await button(page, "Create account").click();
      await heading(page, "Check your email to verify your address, then sign in.").waitFor();
      assert.equal((await request(page, "GET", assignments)).status, 401);
      const verify = mail.get(email)?.verification;
      assert.ok(verify);
      await page.goto(verify);
      await page.goto(origin + entry);
      await login(page, email, password);
      await heading(page, "Set up your authenticator").waitFor();
      assert.equal((await request(page, "GET", assignments)).status, 401);
      assert.equal((await request(page, "GET", profilePath)).status, 401);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await button(page, "Set up your authenticator").click();
      await page.getByRole("img", { name: "Authenticator setup QR code", exact: true }).waitFor();
      await page.locator("section code").first().waitFor();
      const secret = await page.locator("section code").first().textContent();
      const recovery = await page.locator("section ul li code").first().textContent();
      assert.ok(secret && recovery);
      await page.getByRole("textbox", { name: "Authenticator code", exact: true }).fill(totp(secret));
      await button(page, "Verify").click();
      await assertPrivate(page);
      await page.locator("section ul li code").first().waitFor({ state: "hidden" });
      await page.getByRole("img", { name: "Authenticator setup QR code", exact: true }).waitFor({ state: "hidden" });
      const cookies = await context.cookies();
      assert.ok(cookies.some(c => c.name.includes("session_token") && c.secure && c.httpOnly && c.sameSite === "Lax"));
      return { context, page, email, secret, recovery };
    }
    const a = await createStudent("alice");
    const aliceProfile = { firstName: "Alice", lastName: "Fictional", avatar: "pine" };
    assert.deepEqual((await request(a.page, "GET", profilePath)).data, { version: 0, profile: null });
    await button(a.page, "My profile").click();
    await a.page.getByLabel("First name", { exact: true }).fill(aliceProfile.firstName);
    await a.page.getByLabel("Last name", { exact: true }).fill(aliceProfile.lastName);
    await a.page.getByLabel("Pine", { exact: true }).click();
    await button(a.page, "Save profile").click();
    await a.page.getByText("Profile saved.", { exact: true }).waitFor();
    assert.deepEqual((await request(a.page, "GET", profilePath)).data, { version: 1, profile: aliceProfile });
    assert.equal((await request(a.page, "PUT", profilePath, { expectedVersion: 1, profile: { ...aliceProfile, role: "teacher" } })).status, 400);
    assert.equal((await request(a.page, "PUT", profilePath, { expectedVersion: 1, profile: aliceProfile, ownerId: "forged" })).status, 400);
    assert.equal((await request(a.page, "PUT", profilePath, { expectedVersion: 0, profile: aliceProfile })).status, 409);
    await button(a.page, "Close profile").click();
    assert.deepEqual((await request(a.page, "GET", assignments)).data, { assignments: [], xp: 0, trees: 0 });
    assert.equal((await request(a.page, "POST", assignments, { id: "same-id", title: "Alice private fixture" })).status, 201);
    await a.page.reload();
    await a.page.getByText("Alice private fixture", { exact: true }).waitFor();
    await button(a.page, "Complete").click();
    await a.page.getByText("XP: 100 · Trees: 1", { exact: true }).waitFor();
    // Actual cookie-authorized assignment form, edit, soft delete and undo.
    await button(a.page, "Add assignment").click();
    await a.page.getByLabel("Assignment title", { exact: true }).fill("Alice UI fixture");
    await a.page.getByLabel("Subject", { exact: true }).fill("Fictional math");
    await a.page.getByLabel("Due date", { exact: true }).fill("2027-03-12");
    await button(a.page, "Save assignment").click();
    await a.page.getByText("Alice UI fixture", { exact: true }).waitFor();
    const created = (await request(a.page, "GET", assignments)).data.assignments.find((row: { title: string }) => row.title === "Alice UI fixture");
    assert.ok(created && created.version === 1 && created.subject === "Fictional math" && created.due === "2027-03-12");
    const uiRow = () => a.page.getByRole("listitem").filter({ hasText: "Alice UI fixture" });
    await uiRow().getByRole("button", { name: "Edit assignment", exact: true }).click();
    await a.page.getByLabel("Assignment title", { exact: true }).fill("Alice UI fixture edited");
    await button(a.page, "Save assignment").click();
    await a.page.getByText("Alice UI fixture edited", { exact: true }).waitFor();
    await uiRow().getByRole("button", { name: "Complete", exact: true }).click();
    await a.page.getByText("XP: 200 · Trees: 1", { exact: true }).waitFor();
    await uiRow().getByRole("button", { name: "Delete assignment", exact: true }).click();
    await button(a.page, "Cancel").click();
    await a.page.getByText("Alice UI fixture edited", { exact: true }).waitFor();
    await uiRow().getByRole("button", { name: "Delete assignment", exact: true }).click();
    await button(a.page, "Confirm deletion").click();
    await a.page.getByText("XP: 100 · Trees: 1", { exact: true }).waitFor();
    await a.page.getByText("Alice UI fixture edited", { exact: true }).waitFor({ state: "hidden" });
    await button(a.page, "Undo deletion").click();
    await a.page.getByText("XP: 200 · Trees: 1", { exact: true }).waitFor();
    await uiRow().getByRole("button", { name: "Reopen", exact: true }).click();
    await a.page.getByText("XP: 100 · Trees: 1", { exact: true }).waitFor();
    await a.page.reload();
    await a.page.getByText("Alice UI fixture edited", { exact: true }).waitFor();
    const updated = (await request(a.page, "GET", assignments)).data.assignments.find((row: { id: string }) => row.id === created.id);
    assert.equal(updated.version, 6);
    assert.equal(updated.completedAt, null);
    assert.equal(updated.title, "Alice UI fixture edited");
    const b = await createStudent("bob");
    assert.deepEqual((await request(b.page, "GET", profilePath)).data, { version: 0, profile: null });
    const bobProfile = { firstName: "Bob", lastName: "Fictional", avatar: "oak" };
    assert.equal((await request(b.page, "PUT", profilePath, { expectedVersion: 0, profile: bobProfile })).status, 200);
    assert.deepEqual((await request(a.page, "GET", profilePath)).data, { version: 1, profile: aliceProfile });
    assert.deepEqual((await request(b.page, "GET", profilePath)).data, { version: 1, profile: bobProfile });
    assert.deepEqual((await request(b.page, "GET", assignments)).data, { assignments: [], xp: 0, trees: 0 });
    assert.equal((await request(b.page, "POST", assignments, { id: "same-id", title: "Bob private fixture" })).status, 201);
    await b.page.reload();
    await b.page.getByText("Bob private fixture", { exact: true }).waitFor();
    await b.page.getByText("Alice private fixture", { exact: true }).waitFor({ state: "hidden" });
    await b.page.getByText("Alice UI fixture edited", { exact: true }).waitFor({ state: "hidden" });
    assert.equal((await request(b.page, "PATCH", assignments + "/" + created.id, { type: "delete", expectedVersion: updated.version })).status, 404);
    // Use the actual browser session cookie against the TLS fixture with a
    // wrong Origin. The self-signed certificate is trusted only for this request.
    const cookie = (await a.context.cookies()).map(c => c.name + "=" + c.value).join("; ");
    const wrongOrigin = await new Promise<number>((resolve, reject) => {
      const r = httpsRequest(origin + assignments, { method: "POST", ca: readFileSync(join(work, "cert.pem")),
        headers: { Cookie: cookie, Origin: "https://foreign.example.test", "Content-Type": "application/json" } },
        response => { response.resume(); resolve(response.statusCode ?? 0); });
      r.on("error", reject);
      r.end(JSON.stringify({ id: "forbidden", title: "No" }));
    });
    assert.equal(wrongOrigin, 403);
    const aBinding = await a.page.evaluate(async () =>
      (await fetch("/api/auth/get-session", { cache: "no-store" }).then(r => r.json())).session.id as string, null);
    const wrongProfileOrigin = await new Promise<number>((resolve, reject) => {
      const r = httpsRequest(origin + profilePath, { method: "PUT", ca: readFileSync(join(work, "cert.pem")),
        headers: { Cookie: cookie, Origin: "https://foreign.example.test", "Content-Type": "application/json", "X-Forestask-Session": aBinding } },
        response => { response.resume(); resolve(response.statusCode ?? 0); });
      r.on("error", reject);
      r.end(JSON.stringify({ expectedVersion: 1, profile: { ...aliceProfile, firstName: "Forbidden" } }));
    });
    assert.equal(wrongProfileOrigin, 403);
    assert.deepEqual((await request(a.page, "GET", profilePath)).data, { version: 1, profile: aliceProfile });
    assert.equal((await request(a.page, "POST", assignments, { id: "bad", title: "No", ownerId: "forged" })).status, 400);
    // All fixture contexts share the actual loopback IP. Respect the library's
    // 10-second factor rate-limit window rather than spoofing client IPs.
    await delay(11_000);
    await button(a.page, "Sign out").click();
    await heading(a.page, "Sign in").waitFor();
    assert.equal((await request(a.page, "GET", assignments)).status, 401);
    await login(a.page, a.email, password);
    await heading(a.page, "Authenticator code").waitFor();
    await a.page.getByRole("textbox", { name: "Authenticator code", exact: true }).fill(String((Number(totp(a.secret)) + 1) % 1000000).padStart(6, "0"));
    await button(a.page, "Verify").click();
    await a.page.getByRole("alert").waitFor();
    assert.equal((await request(a.page, "GET", assignments)).status, 401);
    await a.page.getByRole("textbox", { name: "Authenticator code", exact: true }).fill(totp(a.secret));
    await button(a.page, "Verify").click();
    await assertPrivate(a.page);
    const recovery = await open(true);
    await login(recovery.page, a.email, password);
    await button(recovery.page, "Use a recovery code").click();
    await recovery.page.getByRole("textbox", { name: "Recovery code", exact: true }).fill(a.recovery);
    await button(recovery.page, "Verify").click();
    await assertPrivate(recovery.page);
    await button(a.page, "My profile").click();
    await a.page.getByLabel("First name", { exact: true }).waitFor();
    await button(recovery.page, "My profile").click();
    await recovery.page.getByLabel("First name", { exact: true }).fill("Alice updated");
    await button(recovery.page, "Save profile").click();
    await recovery.page.getByText("Profile saved.", { exact: true }).waitFor();
    const aliceUpdated = { ...aliceProfile, firstName: "Alice updated" };
    await a.page.getByLabel("First name", { exact: true }).fill("Stale Alice");
    await button(a.page, "Save profile").click();
    await a.page.getByText("The profile may have changed. Reload the saved profile before editing again.", { exact: true }).waitFor();
    await button(a.page, "Reload profile").click();
    await a.page.locator("button:not([disabled])").filter({ hasText: "Save profile" }).waitFor();
    assert.deepEqual((await request(a.page, "GET", profilePath)).data, { version: 2, profile: aliceUpdated });
    assert.equal(await a.page.evaluate(() => (document.querySelector("#own-profile-heading")?.parentElement?.querySelector("input") as HTMLInputElement)?.value, null), aliceUpdated.firstName);
    await button(a.page, "Close profile").click();
    await button(recovery.page, "Close profile").click();
    // Ensure Bob has the identical version before the cookie-switch check.
    assert.equal((await request(b.page, "PUT", profilePath, { expectedVersion: 1, profile: bobProfile })).status, 200);
    // Retain Bob's cookies but release the unused renderer before the replay
    // and reset contexts open. Reopening later still proves session survival.
    await b.page.close();
    // A second independently authenticated browser for the SAME account sees
    // the current assignment and grove, not a new or guest workspace.
    await recovery.page.getByText("Alice UI fixture edited", { exact: true }).waitFor();
    await recovery.page.getByText("XP: 100 · Trees: 1", { exact: true }).waitFor();
    const previousGrove = (await request(a.page, "GET", "/student/progress/grove")).data;
    assert.equal(previousGrove.plots.length, 1);
    const start = previousGrove.plots[0];
    const next = (start + 4) % 16;
    const other = (start + 8) % 16;
    const tree = (plot: number) => `Plot ${plot + 1}, tree 1`;
    const empty = (plot: number) => `Plot ${plot + 1}, empty`;
    await button(a.page, tree(start)).waitFor();
    await button(recovery.page, tree(start)).click();
    await button(recovery.page, empty(next)).click();
    await button(recovery.page, tree(next)).waitFor();
    const moved = (await request(recovery.page, "GET", "/student/progress/grove")).data;
    assert.deepEqual(moved, { version: previousGrove.version + 1, plots: [next] });
    // The first device still holds the old version. Its move must conflict,
    // hide stale data, and never replay itself on explicit refresh.
    await button(a.page, tree(start)).click();
    await button(a.page, empty(other)).click();
    await a.page.getByText("Progress changed elsewhere. Refresh before trying again.", { exact: true }).waitFor();
    await button(a.page, "Refresh").click();
    await button(a.page, tree(next)).waitFor();
    assert.deepEqual((await request(a.page, "GET", "/student/progress/grove")).data, moved);
    await a.page.getByText("XP: 100 · Trees: 1", { exact: true }).waitFor();
    assert.equal(await recovery.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth, null), true);
    const replay = await open();
    await login(replay.page, a.email, password);
    await button(replay.page, "Use a recovery code").click();
    await replay.page.getByRole("textbox", { name: "Recovery code", exact: true }).fill(a.recovery);
    await button(replay.page, "Verify").click();
    await replay.page.getByRole("alert").waitFor();
    assert.equal((await request(replay.page, "GET", assignments)).status, 401);
    await replay.context.close();
    await delay(11_000);
    const reset = await open();
    await button(reset.page, "Forgot password").click();
    await reset.page.getByLabel("Email", { exact: true }).fill(a.email);
    await button(reset.page, "Forgot password").click();
    await heading(reset.page, "If the account exists, a reset email will arrive.").waitFor();
    const link = mail.get(a.email)?.reset;
    assert.ok(link);
    await reset.page.goto(link);
    await heading(reset.page, "Set new password").waitFor();
    assert.equal(new URL(reset.page.url()).search, "");
    await reset.page.getByLabel("Password", { exact: true }).fill(replacement);
    await button(reset.page, "Set new password").click();
    await heading(reset.page, "Password changed. Sign in with your password and second factor.").waitFor();
    for (const page of [a.page, recovery.page]) assert.equal((await request(page, "GET", assignments)).status, 401);
    // Trigger actual revoked-cookie writes through both existing UIs, not
    // merely the direct HTTP check. No previous data or editor survives.
    await a.page.getByRole("listitem").filter({ hasText: "Alice UI fixture edited" }).getByRole("button", { name: "Complete", exact: true }).click();
    await heading(a.page, "Sign in again and complete your second factor.").waitFor();
    await a.page.getByText("Alice UI fixture edited", { exact: true }).waitFor({ state: "hidden" });
    assert.equal(await a.page.evaluate(() => document.activeElement?.id, null), "account-stage");
    await button(recovery.page, tree(next)).click();
    await button(recovery.page, empty(other)).click();
    await heading(recovery.page, "Sign in again and complete your second factor.").waitFor();
    await button(recovery.page, tree(next)).waitFor({ state: "hidden" });
    assert.equal(await recovery.page.evaluate(() => document.activeElement?.id, null), "account-stage");
    await button(a.page, "Check session again").click();
    await heading(a.page, "Sign in").waitFor();
    await a.context.close();
    await recovery.context.close();
    await button(reset.page, "Back to sign in").click();
    await login(reset.page, a.email, replacement);
    await heading(reset.page, "Authenticator code").waitFor();
    assert.equal((await request(reset.page, "GET", assignments)).status, 401);
    await reset.page.getByRole("textbox", { name: "Authenticator code", exact: true }).fill(totp(a.secret));
    await button(reset.page, "Verify").click();
    await assertPrivate(reset.page);
    await reset.page.getByText("Alice private fixture", { exact: true }).waitFor();
    assert.deepEqual((await request(reset.page, "GET", profilePath)).data, { version: 2, profile: aliceUpdated });
    await reset.page.getByText("XP: 100 · Trees: 1", { exact: true }).waitFor();
    await button(reset.page, tree(next)).waitFor();
    assert.deepEqual((await request(reset.page, "GET", "/student/progress/grove")).data, moved);
    assert.deepEqual((await request(reset.page, "GET", assignments)).data.assignments.find((row: { id: string }) => row.id === created.id), updated);
    b.page = await b.context.newPage();
    await b.page.goto(origin + entry);
    await b.page.getByText("Bob private fixture", { exact: true }).waitFor();
    assert.equal((await request(b.page, "GET", assignments)).status, 200);
    // Same browser cookie jar, two stale tabs and two accounts with the
    // exact same assignment ID and version. A version check alone would not
    // stop the old Alice UI from reopening Bob's completed assignment.
    await button(b.page, "Complete").click();
    await b.page.getByText("XP: 100 · Trees: 1", { exact: true }).waitFor();
    const bobBefore = (await request(b.page, "GET", assignments)).data;
    assert.equal(bobBefore.assignments[0].id, "same-id");
    assert.equal(bobBefore.assignments[0].version, 2);
    await b.page.close();
    const staleWrite = await reset.context.newPage(), staleRead = await reset.context.newPage(), staleProfile = await reset.context.newPage();
    await staleWrite.goto(origin + entry);
    await staleWrite.getByText("Alice private fixture", { exact: true }).waitFor();
    await staleProfile.goto(origin + entry);
    await button(staleProfile, "My profile").click();
    await staleProfile.getByLabel("First name", { exact: true }).fill("Stale profile");
    // Force ordinary read failures while Alice is still active, so the
    // second old tab presents the existing explicit Refresh control. The
    // next read goes through the real TLS server with its original binding.
    let interruptRead = true;
    await staleRead.route("**/student/progress/assignments", async route => {
      if (interruptRead) { await route.abort(); }
      else await route.continue();
    });
    await staleRead.goto(origin + entry);
    await button(staleRead, "Refresh").waitFor();
    const aliceSessionID = await reset.page.evaluate(async () =>
      (await fetch("/api/auth/get-session", { cache: "no-store" }).then(r => r.json())).session.id as string, null);
    await delay(11_000);
    await button(reset.page, "Sign out").click();
    await login(reset.page, b.email, password);
    await heading(reset.page, "Authenticator code").waitFor();
    await reset.page.getByRole("textbox", { name: "Authenticator code", exact: true }).fill(totp(b.secret));
    await button(reset.page, "Verify").click();
    await reset.page.getByText("Bob private fixture", { exact: true }).waitFor();
    assert.deepEqual((await request(reset.page, "GET", assignments)).data, bobBefore);
    assert.equal((await request(reset.page, "GET", assignments, undefined, aliceSessionID)).status, 401);
    assert.equal((await request(reset.page, "GET", "/student/progress/grove", undefined, aliceSessionID)).status, 401);
    assert.equal((await request(reset.page, "GET", assignments, undefined, "")).status, 401);
    assert.equal((await request(reset.page, "GET", profilePath, undefined, aliceSessionID)).status, 401);
    await button(staleProfile, "Save profile").click();
    await heading(staleProfile, "Sign in again and complete your second factor.").waitFor();
    await staleProfile.getByRole("heading", { name: "Your private profile" }).waitFor({ state: "hidden" });
    await staleProfile.close();
    b.page = await b.context.newPage();
    await b.page.goto(origin + entry);
    await b.page.getByText("Bob private fixture", { exact: true }).waitFor();
    assert.deepEqual((await request(b.page, "GET", profilePath)).data, { version: 2, profile: bobProfile });
    await staleWrite.getByRole("listitem").filter({ hasText: "Alice private fixture" }).getByRole("button", { name: "Reopen", exact: true }).click();
    await heading(staleWrite, "Sign in again and complete your second factor.").waitFor();
    interruptRead = false;
    await button(staleRead, "Refresh").click();
    await heading(staleRead, "Sign in again and complete your second factor.").waitFor();
    for (const tab of [staleWrite, staleRead]) {
      await tab.getByText("Alice private fixture", { exact: true }).waitFor({ state: "hidden" });
      await tab.getByText("Bob private fixture", { exact: true }).waitFor({ state: "hidden" });
      await button(tab, "Check session again").click();
      await heading(tab, "Sign in again and complete your second factor.").waitFor();
      await tab.locator("button:not([disabled])").filter({ hasText: "Check session again" }).waitFor();
      await tab.getByText("Bob private fixture", { exact: true }).waitFor({ state: "hidden" });
    }
    assert.deepEqual((await request(b.page, "GET", assignments)).data, bobBefore);
    assert.deepEqual((await request(reset.page, "GET", assignments)).data, bobBefore);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.closeAllConnections();
    if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()));
    await Promise.all([client.close(), progressClient.close()]);
    rmSync(work, { recursive: true, force: true });
  }
});
