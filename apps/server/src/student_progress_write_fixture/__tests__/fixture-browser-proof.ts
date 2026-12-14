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
  tokens: { a: string[]; b: string[]; alternate: string; expired: string },
) {
  assert.equal(endpoint.protocol, "http:");
  assert.equal(endpoint.hostname, "127.0.0.1");
  const { chromium } = createRequire(join(config.tools, "package.json"))("playwright-core") as { chromium: Chromium };
  const origin = `http://127.0.0.1:${config.port}`;
  const path = endpoint.pathname;
  const grove = "/student/progress/grove";
  const statuses: Array<{ path: string; method: string; status: number }> = [];
  const browser = await chromium.launch({ executablePath: config.executable });
  try {
    async function newFixturePage(student: "a" | "b") {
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
const session = ${JSON.stringify({ student, tokens: tokens[student], expired: student === "a" ? tokens.expired : null })};
export function createLocalProgressFixture() {
  return { connect(student) {
    if (student !== session.student) throw new Error("Unexpected student in isolated browser");
    let client = createFixtureProgressService(session.tokens.shift());
    return {
      service: {
        read: (...args) => client.read(...args),
        setCompleted: (...args) => client.setCompleted(...args),
        readGrove: (...args) => client.readGrove(...args),
        moveGrove: (...args) => client.moveGrove(...args),
      },
      expire: () => { client = createFixtureProgressService(session.expired); },
    };
  } };
}`,
          });
        }
        if (url.pathname !== grove && url.pathname !== path && !url.pathname.startsWith(path + "/")) return route.continue();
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
        statuses.push({ path: url.pathname, method, status: response.status });
        assert.equal(response.headers.get("cache-control"), "no-store");
        await route.fulfill({
          status: response.status, contentType: "application/json",
          headers: { "cache-control": "no-store" }, body: await response.text(),
        });
      });

      await page.goto(origin + "/e2e/private-progress-fixture.html");
      return {
        click: (name: string) => page.getByRole("button", { name, exact: true }).click(),
        text: (value: string) => page.getByText(value, { exact: true }),
        score: (xp: number, trees: number) =>
          page.getByText(`XP: ${xp} · Trees: ${trees}`, { exact: true }).waitFor(),
        tree: (plot: number) => page.getByRole("button", { name: `Plot ${plot}, tree 1`, exact: true }),
      };
    }

    // browser.newPage constructs a fresh, independent browser context for each student.
    const [alice, bob] = await Promise.all([newFixturePage("a"), newFixturePage("b")]);
    await alice.click("Connect fictional student A");
    await alice.text("Alice's signed assignment").waitFor();
    await alice.score(0, 0);
    await bob.click("Connect fictional student B");
    await bob.text("Bob's signed assignment").waitFor();
    await bob.text("Alice's signed assignment").waitFor({ state: "hidden" });
    await bob.score(0, 0);

    await alice.click("Complete");
    await alice.score(100, 1);
    await alice.click("Plot 1, tree 1");
    await alice.click("Plot 6, empty");
    await alice.tree(6).waitFor();
    await alice.score(100, 1);
    await bob.tree(6).waitFor({ state: "hidden" });
    await bob.score(0, 0);
    await alice.click("Reconnect");
    await alice.tree(6).waitFor();

    const changedElsewhere = await fetch(new URL(grove, endpoint), {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokens.alternate },
      redirect: "error",
      body: JSON.stringify({ expectedVersion: 1, slot: 0, plot: 8 }),
    });
    assert.equal(changedElsewhere.status, 200);
    assert.deepEqual(await changedElsewhere.json(), { version: 2, plots: [8] });
    await alice.click("Plot 6, tree 1");
    await alice.click("Plot 13, empty");
    await alice.text("Progress changed elsewhere. Refresh before trying again.").waitFor();
    await alice.tree(6).waitFor({ state: "hidden" });
    await alice.click("Refresh");
    await alice.tree(9).waitFor();
    await alice.score(100, 1);

    await alice.click("Reopen");
    await alice.score(0, 0);
    await alice.tree(9).waitFor({ state: "hidden" });
    await alice.click("Complete");
    await alice.score(100, 1);
    await alice.tree(9).waitFor();

    await bob.click("Complete");
    await bob.score(100, 1);
    await bob.tree(1).waitFor();
    await bob.tree(9).waitFor({ state: "hidden" });
    await alice.click("Expire session");
    await alice.text("Session expired. Reconnect to continue.").waitFor();
    await alice.tree(9).waitFor({ state: "hidden" });
    await alice.text("Alice's signed assignment").waitFor({ state: "hidden" });
    await alice.click("Reconnect");
    await alice.tree(9).waitFor();
    await alice.score(100, 1);
    await bob.tree(1).waitFor();

    assert.deepEqual(statuses.filter(({ method, path }) => method === "PATCH" && path === grove).map(({ status }) => status), [200, 409]);
    assert.deepEqual(statuses.filter(({ method, path }) => method === "PATCH" && path !== grove).map(({ status }) => status), [200, 200, 200, 200]);
    assert.ok(statuses.some(({ method, status }) => method === "GET" && status === 401));
  } finally {
    await browser.close();
  }
}
