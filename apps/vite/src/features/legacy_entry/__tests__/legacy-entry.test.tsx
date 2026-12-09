import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import Routes from "@/Routes";
import { LocalizationProvider } from "@/config/translation/localization-provider";
import { resolveLegacyEntry } from "@/legacy-entry-route";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("legacy bookmarks in the new frontend", () => {
  it.each([
    ["/", "landing"],
    ["/app/", "account"],
    ["/app/login", "account"],
    ["/App/register/", "account"],
    ["/app/home", "account"],
    ["/app/home/profile", "account"],
    ["/admin", "admin"],
    ["/loading/", "loading"],
    ["/app/home/unknown", "not-found"],
    ["/app%2Flogin", "not-found"],
  ])("maps %s to %s without authenticating", (path, destination) => {
    expect(resolveLegacyEntry(path)).toBe(destination);
  });

  it("shows a localized, safe demo link without exposing an account form", () => {
    localStorage.setItem("forestask.locale", "pt-BR");
    render(<LocalizationProvider><Routes entry={resolveLegacyEntry("/app/home/profile")} /></LocalizationProvider>);
    expect(screen.getByRole("heading", { name: "A área da conta ainda não está disponível" })).toBeInTheDocument();
    const demoLinks = screen.getAllByRole("link").filter((link) => link.getAttribute("href") === "/#student-demo");
    expect(demoLinks).toHaveLength(1);
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
  });

  it("does not render an admin panel or an indefinite spinner", () => {
    const { rerender } = render(<LocalizationProvider><Routes entry={resolveLegacyEntry("/admin")} /></LocalizationProvider>);
    expect(screen.getByRole("heading", { name: "Admin tools aren’t available" })).toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    rerender(<LocalizationProvider><Routes entry={resolveLegacyEntry("/loading")} /></LocalizationProvider>);
    expect(screen.getByRole("heading", { name: "Loading page moved" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to Forestask" })).toHaveAttribute("href", "/");
  });
});
