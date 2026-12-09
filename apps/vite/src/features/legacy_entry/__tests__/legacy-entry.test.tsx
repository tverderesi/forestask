import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import Routes from "@/Routes";
import { LocalizationProvider } from "@/config/translation/localization-provider";
import { legacyDemoDestination, resolveLegacyEntry } from "@/legacy-entry-route";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("legacy bookmarks in the new frontend", () => {
  it.each([
    ["/", "landing"],
    ["/demo", "demo"],
    ["/demo/", "demo"],
    ["/demo/unknown", "not-found"],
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
    const demoLinks = screen.getAllByRole("link").filter((link) => link.getAttribute("href") === "/demo");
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

describe("public demo navigation", () => {
  it("replaces only the exact root demo bookmark and keeps the query", () => {
    expect(legacyDemoDestination({ pathname: "/", search: "?from=bookmark", hash: "#student-demo" }))
      .toBe("/demo?from=bookmark");
    expect(legacyDemoDestination({ pathname: "/", search: "", hash: "#history" })).toBeNull();
    expect(legacyDemoDestination({ pathname: "/app", search: "", hash: "#student-demo" })).toBeNull();
    expect(legacyDemoDestination({ pathname: "/demo", search: "", hash: "#student-demo" })).toBeNull();
  });

  it("keeps the task workspace off the landing route", () => {
    render(<LocalizationProvider><Routes entry="landing" /></LocalizationProvider>);
    expect(screen.getByRole("link", { name: "Try the student demo" })).toHaveAttribute("href", "/demo");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(localStorage.getItem("forestask.student-demo.v1")).toBeNull();
  });

  it("loads the demo as its own page with a home link", async () => {
    render(<LocalizationProvider><Routes entry="demo" /></LocalizationProvider>);
    expect(await screen.findByRole("heading", { level: 1, name: "Grow your forest" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Read the next chapter" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to Forestask" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("link", { name: "Try the student demo" })).not.toBeInTheDocument();
  });
});
