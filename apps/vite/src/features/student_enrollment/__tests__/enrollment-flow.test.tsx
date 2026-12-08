import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { LocalizationProvider } from "@/config/translation/localization-provider";
import { localeStorageKey } from "@/config/translation/locale";
import { EnrollmentFixturePage } from "../pages/EnrollmentFixturePage";

const fixture = () => render(<LocalizationProvider><EnrollmentFixturePage /></LocalizationProvider>);

beforeEach(() => localStorage.setItem(localeStorageKey, "en"));
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("local fixture enrollment", () => {
  it("announces missing fields, keeps choices across Back, and finishes without persistence", async () => {
    const user = userEvent.setup();
    fixture();
    expect(screen.getByRole("heading", { name: "Role" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Back" })).toBeDisabled();
    expect(screen.queryByRole("radio", { name: /admin/i })).not.toBeInTheDocument();
    await act(() => user.click(screen.getByRole("button", { name: "Continue" })));
    expect(screen.getByRole("alert")).toHaveTextContent("Choose how you would use Forestask.");
    expect(screen.getByRole("radio", { name: "Student" })).toHaveFocus();
    await act(() => user.click(screen.getByRole("button", { name: "Continue" })));
    expect(screen.getByRole("radio", { name: "Student" })).toHaveFocus();

    await act(() => user.click(screen.getByRole("radio", { name: "Teacher" })));
    await act(() => user.click(screen.getByRole("button", { name: "Continue" })));
    expect(screen.getByRole("heading", { name: "Profile" })).toHaveFocus();
    const displayName = screen.getByRole("textbox", { name: "Display name" });
    await act(() => user.click(screen.getByRole("button", { name: "Continue" })));
    expect(displayName).toHaveFocus();
    expect(displayName).toHaveAttribute("aria-invalid", "true");
    await act(() => user.type(displayName, "Sample Tree"));
    await act(() => user.click(screen.getByRole("button", { name: "Continue" })));
    await act(() => user.click(screen.getByRole("radio", { name: "Pine" })));
    await act(() => user.click(screen.getByRole("button", { name: "Back" })));
    expect(screen.getByRole("textbox", { name: "Display name" })).toHaveValue("Sample Tree");
    await act(() => user.click(screen.getByRole("button", { name: "Continue" })));
    expect(screen.getByRole("radio", { name: "Pine" })).toBeChecked();
    expect(screen.getByText("3. Avatar")).toHaveAttribute("aria-current", "step");
    await act(() => user.click(screen.getByRole("button", { name: "Finish practice setup" })));
    expect(screen.getByRole("heading", { name: "Fixture complete" })).toHaveFocus();
    expect(screen.getByText("Sample Tree · Teacher · Pine")).toBeVisible();
    expect(Object.keys(localStorage)).toEqual([localeStorageKey]);
  });

  it.each([
    ["es", "Continuar", "Elige cómo usarías Forestask.", "Estudiante", "Perfil", "Cancelar", "Configuración cancelada", "Volver a empezar"],
    ["pt-BR", "Continuar", "Escolha como você usaria o Forestask.", "Estudante", "Perfil", "Cancelar", "Configuração cancelada", "Recomeçar"],
  ])("localizes %s input errors, focus and cancellation", async (locale, next, error, student, profile, cancel, cancelled, restart) => {
    localStorage.setItem(localeStorageKey, locale);
    const user = userEvent.setup();
    fixture();
    await act(() => user.click(screen.getByRole("button", { name: next })));
    expect(screen.getByRole("alert")).toHaveTextContent(error);
    await act(() => user.click(screen.getByRole("radio", { name: student })));
    await act(() => user.click(screen.getByRole("button", { name: next })));
    expect(screen.getByRole("heading", { name: profile })).toHaveFocus();
    await act(() => user.click(screen.getByRole("button", { name: cancel })));
    expect(screen.getByRole("heading", { name: cancelled })).toHaveFocus();
    await act(() => user.click(screen.getByRole("button", { name: restart })));
    expect(screen.getByRole("radio", { name: student })).not.toBeChecked();
  });
});
