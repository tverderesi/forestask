import "@testing-library/jest-dom";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { chooseLocale, localeStorageKey } from "@/config/translation/locale";
import en from "@/translations/en.json";
import es from "@/translations/es.json";
import ptBR from "@/translations/pt-BR.json";
import { ThemeProvider } from "@/ui/theme-changer";

const entry = () => render(<ThemeProvider><App /></ThemeProvider>);

describe("Vite localization", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["en-US"]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("keeps catalogs alphabetical, complete, and consistent in markup", () => {
    const keys = Object.keys(en) as Array<keyof typeof en>;
    const tags = (message: string) => message.match(/<\/?\w+>/g)?.sort() ?? [];
    for (const catalog of [en, ptBR, es]) {
      expect(Object.keys(catalog)).toEqual([...keys].sort());
      for (const key of keys) {
        expect(catalog[key].trim()).not.toBe("");
        expect(tags(catalog[key]), key).toEqual(tags(en[key]));
      }
    }
  });

  it("prefers a valid saved locale, and checks all browser preferences before English fallback", () => {
    expect(chooseLocale("es", ["pt-PT"])).toBe("es");
    expect(chooseLocale("invalid", ["ja", "pt-PT", "en-US"])).toBe("pt-BR");
    expect(chooseLocale(null, ["en-GB", "es-AR"])).toBe("en");
    expect(chooseLocale(null, ["de-DE"])).toBe("en");
  });

  it("switches the full landing shell without restarting the tree or changing the demo route", async () => {
    const user = userEvent.setup();
    const { container, unmount } = entry();
    const tree = container.querySelector(".forest-tree-illustration");
    expect(tree).toHaveAttribute("data-motion", "play");
    await user.click(screen.getByRole("button", { name: "Pause tree animation" }));

    await user.selectOptions(screen.getByRole("combobox", { name: "Language" }), "pt-BR");
    expect(screen.getByRole("link", { name: "Experimentar a demo para alunos" })).toHaveAttribute("href", "#student-demo");
    expect(screen.getByRole("link", { name: "nasceu" })).toHaveAttribute("href", "https://allecosta.github.io/florestarefa/");
    expect(screen.getByRole("combobox", { name: "Tema" })).toBeVisible();
    expect(document.documentElement).toHaveAttribute("lang", "pt-BR");
    expect(screen.getByRole("region", { name: "Grow your forest" })).toHaveAttribute("lang", "en");
    expect(container.querySelector(".forest-tree-illustration")).toBe(tree);
    expect(tree).toHaveAttribute("data-motion", "still");

    await user.selectOptions(screen.getByRole("combobox", { name: "Idioma" }), "es");
    expect(screen.getByRole("button", { name: "Reproducir la animación del árbol" })).toBeVisible();
    expect(window.localStorage.getItem(localeStorageKey)).toBe("es");
    unmount();

    entry();
    expect(document.documentElement).toHaveAttribute("lang", "es");
    expect(screen.getByRole("link", { name: "Probar la demo para estudiantes" })).toBeVisible();
  });

  it("can load and change language when the browser denies storage", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["de", "es-MX"]);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    entry();
    expect(document.documentElement).toHaveAttribute("lang", "es");
    const user = userEvent.setup();
    await user.selectOptions(screen.getByRole("combobox", { name: "Idioma" }), "en");
    expect(document.documentElement).toHaveAttribute("lang", "en");
    expect(screen.getByRole("link", { name: "Try the student demo" })).toBeVisible();
  });
});
