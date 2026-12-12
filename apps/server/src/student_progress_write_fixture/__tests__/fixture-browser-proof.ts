import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { isAbsolute, join } from "node:path";

interface Locator {
  click(): Promise<void>;
  waitFor(options?: { state: "hidden" }): Promise<void>;
}
interface FixtureRoute {
  request(): { url(): string; method(): string; allHeaders(): Promise<Record<string, string>>; postData(): string | null };
  continue(): Promise<void>;
  abort(): Promise<void>;
  fulfill(input: { status?: number; headers?: Record<string, string>; contentType?: string; body: string }): Promise<void>;
}
interface FixturePage {
  route(pattern: string, handler: (route: FixtureRoute) => Promise<void>): Promise<void>;
  goto(url: string): Promise<unknown>;
  getByRole(role: "button", options: { name: string; exact: boolean }): Locator;
  getByText(text: string, options: { exact: boolean }): Locator;
}
interface Chromium {
  launch(options: { executablePath: string }): Promise<{
    newPage(options: { viewport: { width: number; height: number }; serviceWorkers: "block" }): Promise<FixturePage>;
    close(): Promise<void>;
  }>;
}

export function browserFixtureConfig(env: NodeJS.ProcessEnv) {
  const { FORESTASK_VITE_FIXTURE_PORT: port, FORESTASK_BROWSER_TOOLS: tools, FORESTASK_CHROMIUM: executable } = env;
  if (!port && !tools && !executable) return null;
  assert.ok(port && /^[0-9]{1,5}$/.test(port) && +port >= 1024 && +port <= 65535);
  assert.ok(tools && isAbsolute(tools) && executable && isAbsolute(executable));
  return { port, tools, executable };
}

// Runs only in the opt-in loopback Node integration. Inject generated tokens into
// a disposable page; neither the checked-in Vite route nor production can issue them.
export async function verifyBrowserProgress(
  config: NonNullable<ReturnType<typeof browserFixtureConfig>>,
  endpoint: URL,
  tokens: { a: string[]; b: string[]; expired: string },
) {
  assert.equal(endpoint.protocol, "http:");
  assert.equal(endpoint.hostname, "127.0.0.1");
  const { chromium } = createRequire(join(config.tools, "package.json"))("playwright-core") as { chromium: Chromium };
  const origin = `http://127.0.0.1:${config.port}`;
  const path = endpoint.pathname;
  const statuses: Array<{ method: string; status: number }> = [];
  const browser = await chromium.launch({ executablePath: config.executable });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    await page.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/e2e/private-progress-transport.ts") {
        return route.fulfill({
          contentType: "application/javascript",
          headers: { "cache-control": "no-store" },
          body: `import { createFixtureProgressService } from "/src/features/private_progress_fixture/service.ts";
const tokens = ${JSON.stringify(tokens)};
export function createLocalProgressFixture() {
  return { connect(student) {
    let client = createFixtureProgressService(tokens[student].shift());
    return {
      service: {
        read: (...args) => client.read(...args),
        setCompleted: (...args) => client.setCompleted(...args),
      },
      expire: () => { client = createFixtureProgressService(tokens.expired); },
    };
  } };
}`,
        });
      }
      if (url.pathname !== path && !url.pathname.startsWith(path + "/")) return route.continue();
      const method = request.method();
      if (method !== "GET" && method !== "PATCH") return route.abort();
      const headers = new Headers();
      const requestHeaders = await request.allHeaders();
      for (const name of ["authorization", "content-type"]) {
        const value = requestHeaders[name];
        if (value) headers.set(name, value);
      }
      const response = await fetch(new URL(url.pathname, endpoint), {
        method, headers, body: request.postData() ?? undefined, redirect: "error",
        signal: AbortSignal.timeout(5000),
      });
      statuses.push({ method, status: response.status });
      assert.equal(response.headers.get("cache-control"), "no-store");
      await route.fulfill({
        status: response.status, contentType: "application/json",
        headers: { "cache-control": "no-store" }, body: await response.text(),
      });
    });

    await page.goto(origin + "/e2e/private-progress-fixture.html");
    const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const text = (value: string) => page.getByText(value, { exact: true });
    const score = (xp: number, trees: number) => text(`XP: ${xp} · Trees: ${trees}`).waitFor();
    await click("Connect fictional student A");
    await text("Alice's signed assignment").waitFor();
    await score(0, 0);
    await click("Complete");
    await score(100, 1);
    await click("Reconnect");
    await score(100, 1);
    await click("Expire session");
    await text("Session expired. Reconnect to continue.").waitFor();
    await text("Alice's signed assignment").waitFor({ state: "hidden" });
    await click("Connect fictional student B");
    await text("Bob's signed assignment").waitFor();
    await text("Alice's signed assignment").waitFor({ state: "hidden" });
    await score(0, 0);
    await click("Connect fictional student A");
    await text("Alice's signed assignment").waitFor();
    await score(100, 1);
    await click("Reopen");
    await score(0, 0);
    assert.deepEqual(statuses.filter(({ method }) => method === "PATCH"), [
      { method: "PATCH", status: 200 }, { method: "PATCH", status: 200 },
    ]);
    assert.ok(statuses.some(({ method, status }) => method === "GET" && status === 401));
  } finally {
    await browser.close();
  }
}
