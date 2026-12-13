import "@testing-library/jest-dom";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Benefits } from "@/features/LandingPage/Benefits";
import { LocalizationProvider } from "@/config/translation/localization-provider";
import { localeStorageKey } from "@/config/translation/locale";

describe("landing benefits", () => {
  it.each([
    ["en", "For students", "For teachers", "Planned classroom features — not available yet.", "Explore the demo"],
    ["pt-BR", "Para estudantes", "Para professores", "Recursos de sala de aula planejados, ainda indisponíveis.", "Explorar a demonstração"],
    ["es", "Para estudiantes", "Para docentes", "Funciones de aula previstas, aún no disponibles.", "Explorar la demo"],
  ])("describes current and planned features in %s", (locale, student, teacher, planned, link) => {
    localStorage.setItem(localeStorageKey, locale);
    render(<LocalizationProvider><Benefits /></LocalizationProvider>);
    const articles = screen.getAllByRole("article");
    expect(within(articles[0]).getByRole("heading", { name: student })).toBeInTheDocument();
    expect(within(articles[0]).getByRole("link", { name: link })).toHaveAttribute("href", "/demo");
    expect(within(articles[1]).getByRole("heading", { name: teacher })).toBeInTheDocument();
    expect(within(articles[1]).getByText(planned)).toBeInTheDocument();
    expect(within(articles[1]).queryByRole("link")).not.toBeInTheDocument();
  });
});
