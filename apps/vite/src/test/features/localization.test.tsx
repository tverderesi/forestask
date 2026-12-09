import "@testing-library/jest-dom";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { formatDeadline } from "@/features/student_demo/components/deadline-display";
import { storageKey } from "@/features/student_demo/service";
import { chooseLocale, localeStorageKey } from "@/config/translation/locale";
import en from "@/translations/en.json";
import es from "@/translations/es.json";
import ptBR from "@/translations/pt-BR.json";
import { ThemeProvider } from "@/ui/theme-changer";

const entry = () => render(<ThemeProvider><App /></ThemeProvider>);

describe("Vite localization", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    window.localStorage.clear();
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["en-US"]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("keeps catalogs alphabetical, complete, and consistent in markup", () => {
    const keys = Object.keys(en) as Array<keyof typeof en>;
    const tokens = (message: string) => message.match(/<\/?\w+>|\{\{\w+\}\}/g)?.sort() ?? [];
    for (const catalog of [en, ptBR, es]) {
      expect(Object.keys(catalog)).toEqual([...keys].sort());
      for (const key of keys) {
        expect(catalog[key].trim()).not.toBe("");
        expect(tokens(catalog[key]), key).toEqual(tokens(en[key]));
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
    expect(screen.getByRole("link", { name: "Experimentar a demo para alunos" })).toHaveAttribute("href", "/demo");
    expect(screen.getByRole("link", { name: "nasceu" })).toHaveAttribute("href", "https://allecosta.github.io/florestarefa/");
    expect(screen.getByRole("combobox", { name: "Tema" })).toBeVisible();
    expect(document.documentElement).toHaveAttribute("lang", "pt-BR");
    expect(screen.queryByRole("heading", { name: "Cultive sua floresta" })).not.toBeInTheDocument();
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

  it("formats calendar dates without converting them to the prior day", () => {
    expect(formatDeadline("2028-02-29", "en")).toBe("Feb 29, 2028");
    expect(formatDeadline("2028-02-29", "pt-BR")).toBe("29 de fev. de 2028");
    expect(formatDeadline("2028-02-29", "es")).toBe("29 feb 2028");
    expect(formatDeadline("2027-02-29", "en")).toBe("2027-02-29");
  });

  it("preserves task records and grove state during a complete bilingual journey", async () => {
    window.history.replaceState(null, "", "/demo");
    localStorage.setItem(localeStorageKey, "pt-BR");
    localStorage.setItem(storageKey, "[]");
    const user = userEvent.setup();
    const { unmount } = entry();
    const tasks = within(await screen.findByRole("region", { name: "Tarefas" }));
    const title = "Résumé de la leçon <A>";
    const subject = "English";
    await user.type(tasks.getByLabelText("Nome da tarefa"), title);
    await user.type(tasks.getByLabelText("Disciplina (opcional)"), subject);
    fireEvent.change(tasks.getByLabelText("Prazo (opcional)"), { target: { value: "2028-02-29" } });
    await user.click(tasks.getByRole("button", { name: "Adicionar tarefa" }));
    expect(tasks.getByText("29 de fev. de 2028")).toHaveAttribute("datetime", "2028-02-29");
    const created = window.localStorage.getItem(storageKey);
    expect(created).toContain('"due":"2028-02-29"');
    expect(created).toContain('"title":"Résumé de la leçon <A>"');
    await user.click(tasks.getByRole("checkbox", { name: title }));
    expect(screen.getByText("100 XP · 1 árvore")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Árvore 1, espaço 1" }));
    await user.click(screen.getByRole("button", { name: "Espaço vazio 5" }));
    const moved = window.localStorage.getItem(storageKey);

    await user.selectOptions(screen.getByRole("combobox", { name: "Idioma" }), "es");
    expect(screen.getByText("100 XP · 1 árbol")).toBeVisible();
    expect(screen.getByRole("button", { name: "Árbol 1, parcela 5" })).toBeVisible();
    expect(screen.getByText("Se movió el árbol 1 a la parcela 5.")).toBeVisible();
    expect(window.localStorage.getItem(storageKey)).toBe(moved);
    await user.click(screen.getByRole("button", { name: "Eliminar " + title }));
    expect(screen.getByRole("button", { name: "Deshacer eliminación" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Deshacer eliminación" }));
    expect(screen.getByRole("button", { name: "Editar " + title })).toHaveFocus();
    expect(screen.getByRole("checkbox", { name: title })).toBeChecked();
    expect(screen.getByRole("button", { name: "Árbol 1, parcela 5" })).toBeVisible();
    expect(window.localStorage.getItem(storageKey)).toBe(moved);

    unmount();
    entry();
    expect(await screen.findByRole("checkbox", { name: title })).toBeChecked();
    expect(screen.getByRole("button", { name: "Árbol 1, parcela 5" })).toBeVisible();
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
