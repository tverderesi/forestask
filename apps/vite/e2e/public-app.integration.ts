import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium, type Locator, type Page } from "playwright-core";

const port = Number(process.env.FORESTASK_PUBLIC_PORT);
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535);
const executablePath = process.env.FORESTASK_CHROMIUM;
assert.ok(executablePath, "Set FORESTASK_CHROMIUM to a local Chromium executable.");
const origin = `http://127.0.0.1:${port}`;
const storageKey = "forestask.student-demo.v1";

const locales = [
  { value: "en", menu: "Menu", language: "Language", theme: "Theme", demo: "Student demo", about: "About the project", history: "Project history", home: "Home", benefits: "Benefits" },
  { value: "pt-BR", menu: "Menu", language: "Idioma", theme: "Tema", demo: "Demo para estudantes", about: "Sobre o projeto", history: "História do projeto", home: "Início", benefits: "Benefícios" },
  { value: "es", menu: "Menú", language: "Idioma", theme: "Tema", demo: "Demo para estudiantes", about: "Sobre el proyecto", history: "Historia del proyecto", home: "Inicio", benefits: "Beneficios" },
] as const;

async function visible(control: Locator) {
  await control.waitFor({ state: "visible" });
}

async function noOverflow(page: Page) {
  const widths = await page.evaluate(() => ({
    viewport: innerWidth,
    document: document.documentElement.scrollWidth,
    shell: document.querySelector("[data-theme]")?.scrollWidth ?? 0,
  }));
  assert.ok(widths.document <= widths.viewport && widths.shell <= widths.viewport, JSON.stringify(widths));
}

async function contrast(control: Locator) {
  const ratio = await control.evaluate((element) => {
    const style = getComputedStyle(element);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d")!;
    const luminance = (color: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, alpha] = ctx.getImageData(0, 0, 1, 1).data;
      if (alpha !== 255) throw new Error("Expected opaque select colors");
      const linear = (channel: number) => {
        const s = channel / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    };
    const a = luminance(style.color);
    const b = luminance(style.backgroundColor);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  assert.ok(ratio >= 4.5, `Select text contrast ${ratio.toFixed(2)}:1 is below 4.5:1`);
}

test("built public app uses accessible responsive navigation and local-only state", async (t) => {
  const browser = await chromium.launch({ executablePath });
  const externalRequests: string[] = [];
  const pageErrors: string[] = [];
  const httpErrors: string[] = [];
  async function newPage(width: number, reducedMotion: "reduce" | "no-preference" = "no-preference") {
    const context = await browser.newContext({
      viewport: { width, height: 800 },
      locale: "en-US",
      colorScheme: "light",
      reducedMotion,
      serviceWorkers: "block",
      hasTouch: width <= 768,
    });
    await context.route("**/*", async (route) => {
      const request = route.request();
      if (new URL(request.url()).origin !== origin || !["GET", "HEAD"].includes(request.method())) {
        externalRequests.push(`${request.method()} ${request.url()}`);
        return route.abort();
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("response", (response) => {
      if (response.status() >= 400) httpErrors.push(`${response.status()} ${response.url()}`);
    });
    return { context, page };
  }

  try {
    for (const width of [360, 768, 1024, 1280]) {
      await t.test(`navigation and theme controls at ${width}px`, async () => {
        const { context, page } = await newPage(width);
        try {
          await page.goto(origin);
          const nav = page.getByRole("navigation").first();
          const mobile = width < 1280;
          if (mobile) {
            const menu = nav.getByRole("button", { name: "Menu", exact: true });
            await menu.focus();
            await page.keyboard.press("Enter");
            assert.equal(await menu.getAttribute("aria-expanded"), "true");
          }
          for (const [index, locale] of locales.entries()) {
            const previous = locales[Math.max(0, index - 1)];
            await nav.getByRole("combobox", { name: previous.language }).selectOption(locale.value);
            await page.waitForFunction((value) => document.documentElement.lang === value, locale.value);
            for (const name of [locale.home, locale.demo, locale.about, locale.benefits, locale.history]) {
              const link = nav.getByRole("link", { name, exact: true });
              await visible(link);
              const bounds = await link.boundingBox();
              assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width, `${name} outside viewport`);
            }
            const language = nav.getByRole("combobox", { name: locale.language });
            const theme = nav.getByRole("combobox", { name: locale.theme });
            for (const value of ["light", "dark"]) {
              await theme.selectOption(value);
              await page.waitForFunction((theme) => document.querySelector("[data-theme]")?.getAttribute("data-theme") === theme, value);
              await contrast(language);
              await contrast(theme);
              await noOverflow(page);
            }
          }
          if (mobile) {
            const menu = nav.getByRole("button", { name: "Menú", exact: true });
            await nav.getByRole("link", { name: locales[2].demo, exact: true }).focus();
            await page.keyboard.press("Escape");
            assert.equal(await menu.getAttribute("aria-expanded"), "false");
            assert.ok(await menu.evaluate((element) => element === document.activeElement));
            await menu.click();
          } else {
            assert.equal(await nav.getByRole("button", { name: "Menú", exact: true }).count(), 0);
          }
          await nav.getByRole("link", { name: locales[2].demo, exact: true }).click();
          await page.waitForURL(`${origin}/demo`);
          await page.goBack();
          await page.waitForURL(`${origin}/`);
          await page.goForward();
          await page.waitForURL(`${origin}/demo`);
          await noOverflow(page);
        } finally {
          await context.close();
        }
      });
    }
    await t.test("tree pause, real reduced motion, and browser-local demo journey", async () => {
      const a = await newPage(360);
      const b = await newPage(360, "reduce");
      try {
        await a.page.goto(origin);
        const tree = a.page.locator(".forest-tree-illustration");
        assert.equal(await tree.getAttribute("data-motion"), "play");
        await a.page.getByRole("button", { name: "Pause tree animation" }).click();
        assert.equal(await tree.getAttribute("data-motion"), "still");
        await a.page.getByRole("button", { name: "Play tree animation" }).click();
        assert.equal(await tree.getAttribute("data-motion"), "play");
        await b.page.goto(origin);
        await visible(b.page.locator(".forest-tree-illustration"));
        assert.ok(await b.page.locator(".forest-tree-illustration path").evaluateAll((paths) =>
          paths.length > 0 && paths.every((path) => getComputedStyle(path).animationName === "none")));
        await a.page.goto(origin + "/demo");
        await b.page.goto(origin + "/demo");

        const assignments = a.page.getByRole("region", { name: "Assignments" });
        const form = assignments.getByRole("form", { name: "Add an assignment" });
        await form.getByLabel("Assignment name").fill("Fictional QA assignment");
        await form.getByRole("button", { name: "Add assignment" }).click();
        await assignments.getByRole("checkbox", { name: "Read the next chapter" }).click();
        await assignments.getByRole("checkbox", { name: "Try five practice problems" }).click();
        await visible(a.page.getByText("250 XP · 2 trees", { exact: true }));
        await a.page.getByRole("button", { name: "Tree 1, plot 1" }).click();
        await a.page.getByRole("button", { name: "Empty plot 4" }).click();
        await visible(a.page.getByRole("button", { name: "Tree 1, plot 4" }));
        await a.page.getByRole("button", { name: "Undo tree move" }).click();
        await visible(a.page.getByRole("button", { name: "Tree 1, plot 1" }));
        await assignments.getByRole("button", { name: "Delete Try five practice problems" }).click();
        await visible(a.page.getByText("100 XP · 1 tree", { exact: true }));
        await a.page.getByRole("button", { name: "Undo deletion" }).click();
        await a.page.reload();
        await visible(a.page.getByText("250 XP · 2 trees", { exact: true }));
        assert.ok(await a.page.evaluate((key) => localStorage.getItem(key)?.includes("Fictional QA assignment"), storageKey));
        await visible(b.page.getByText("0 XP · 0 trees", { exact: true }));
        assert.equal(await b.page.getByRole("checkbox", { name: "Fictional QA assignment" }).count(), 0);
        await noOverflow(a.page);
        await noOverflow(b.page);
      } finally {
        await a.context.close();
        await b.context.close();
      }
    });
    await t.test("saving a sorted assignment reveals and focuses it at phone width", async () => {
      const { context, page } = await newPage(360, "reduce");
      try {
        const fixtures = Array.from({ length: 6 }, (_, index) => ({
          id: String(index), title: `Math practice ${index}`, subject: "Math",
          due: "", completed: index === 0, xp: 100,
        }));
        await page.goto(origin + "/demo");
        await page.evaluate(({ key, fixtures }) => localStorage.setItem(key, JSON.stringify(fixtures)), { key: storageKey, fixtures });
        await page.reload();
        const assignments = page.getByRole("region", { name: "Assignments" });
        await assignments.getByText("Sort and filter").click();
        const sort = assignments.getByLabel("Sort assignments");
        const subjectFilter = assignments.getByLabel("Subject filter");
        await sort.selectOption("title");
        await subjectFilter.selectOption("Math");

        async function save(from: string, title: string, subject: string) {
          await assignments.getByRole("button", { name: `Edit ${from}` }).press("Enter");
          const form = assignments.getByRole("form", { name: "Edit assignment" });
          await form.getByLabel("Assignment name").fill(title);
          await form.getByLabel("Subject (optional)").fill(subject);
          await form.getByRole("button", { name: "Save changes" }).press("Enter");
          await visible(assignments.getByRole("button", { name: `Edit ${title}` }).and(page.locator(":focus")));
        }

        await save("Math practice 0", "Zoo math", "Math");
        assert.equal(await subjectFilter.inputValue(), "Math");
        await visible(assignments.getByText("Page 2 of 2", { exact: true }));
        await save("Zoo math", "Art portfolio", "Art");
        assert.equal(await subjectFilter.inputValue(), "");
        assert.equal(await sort.inputValue(), "title");
        await visible(assignments.getByText("Page 1 of 2", { exact: true }));
        await page.reload();
        assert.ok(await assignments.getByRole("checkbox", { name: "Art portfolio" }).isChecked());
        await visible(page.getByText("100 XP · 1 tree", { exact: true }));
        await noOverflow(page);
      } finally {
        await context.close();
      }
    });
    await t.test("undo reveals and focuses a restored assignment through incompatible filters at phone width", async () => {
      const { context, page } = await newPage(360, "reduce");
      try {
        const fixtures = Array.from({ length: 6 }, (_, index) => ({
          id: String(index), title: `Task ${index}`, subject: "Math",
          due: "", completed: index === 5, xp: 100,
        }));
        await page.goto(origin + "/demo");
        await page.evaluate(({ key, fixtures }) => localStorage.setItem(key, JSON.stringify(fixtures)), { key: storageKey, fixtures });
        await page.reload();
        const assignments = page.getByRole("region", { name: "Assignments" });
        await assignments.getByText("Sort and filter").click();
        const sort = assignments.getByLabel("Sort assignments");
        await sort.selectOption("title");
        await assignments.getByRole("button", { name: "Next page" }).click();
        await assignments.getByRole("button", { name: "Delete Task 5" }).press("Enter");
        await visible(page.getByText("0 XP · 0 trees", { exact: true }));
        await assignments.getByRole("button", { name: "Open", exact: true }).click();
        await assignments.getByRole("button", { name: "Undo deletion" }).press("Enter");
        await visible(assignments.getByRole("button", { name: "Edit Task 5" }).and(page.locator(":focus")));
        await visible(assignments.getByText("Page 2 of 2", { exact: true }));
        assert.equal(await sort.inputValue(), "title");
        assert.equal(await assignments.getByRole("button", { name: "All", exact: true }).getAttribute("aria-pressed"), "true");
        assert.ok(await assignments.getByRole("checkbox", { name: "Task 5" }).isChecked());
        await visible(page.getByText("100 XP · 1 tree", { exact: true }));
        assert.equal(await assignments.getByRole("button", { name: "Undo deletion" }).count(), 0);
        assert.deepEqual(await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "[]"), storageKey), fixtures);
        await page.reload();
        await assignments.getByRole("button", { name: "Next page" }).click();
        assert.ok(await assignments.getByRole("checkbox", { name: "Task 5" }).isChecked());
        await visible(page.getByText("100 XP · 1 tree", { exact: true }));
        await noOverflow(page);
      } finally {
        await context.close();
      }
    });
    await t.test("no external requests or runtime errors", () => {
      assert.deepEqual([...new Set(externalRequests)], []);
      assert.deepEqual(pageErrors, []);
      assert.deepEqual(httpErrors, []);
    });
  } finally {
    await browser.close();
  }
});
