import "@testing-library/jest-dom";
import { render } from "@testing-library/react";
import { expect, describe, test, beforeAll, vi } from "vitest";
import { BaseLayout } from "@/components/layout";
import { LocalizationProvider } from "@/config/translation/localization-provider";
import { ThemeProvider } from "@/ui/theme-changer";

describe("BaseLayout", () => {
  beforeAll(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
  });
  test("renders children", () => {
    const { getByText } = render(
      <LocalizationProvider>
        <ThemeProvider>
          <BaseLayout>
            <div>Child 1</div>
            <div>Child 2</div>
          </BaseLayout>
        </ThemeProvider>
      </LocalizationProvider>,
    );

    expect(getByText("Child 1")).toBeInTheDocument();
    expect(getByText("Child 2")).toBeInTheDocument();
  });

  test("applies custom className", () => {
    const { container } = render(
      <LocalizationProvider>
        <ThemeProvider>
          <BaseLayout className="custom-class">
            <div>Child</div>
          </BaseLayout>
        </ThemeProvider>
      </LocalizationProvider>,
    );

    expect(container.firstChild).toHaveClass("custom-class");
  });
});

describe("public landing navigation", () => {
  test("opens by keyboard, closes on Escape, and focuses a real public destination", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    const { screen } = await import("@testing-library/react");
    const user = userEvent.setup();
    localStorage.setItem("forestask.locale", "en");
    render(
      <LocalizationProvider>
        <ThemeProvider>
          <BaseLayout showLandingMenu>
            <section id="about" tabIndex={-1} aria-label="About section">About</section>
            <section id="benefits" tabIndex={-1} aria-label="Benefits section">Benefits content</section>
          </BaseLayout>
        </ThemeProvider>
      </LocalizationProvider>,
    );

    const toggle = screen.getByRole("button", { name: "Menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    toggle.focus();
    await user.keyboard("{Enter}");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const demo = screen.getByRole("link", { name: "Student demo" });
    expect(demo).toHaveAttribute("href", "/demo");
    demo.focus();
    await user.keyboard("{Escape}");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
    await user.keyboard("{Enter}");
    await user.click(screen.getByRole("link", { name: "About the project" }));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("region", { name: "About section" })).toHaveFocus();
    await user.click(toggle);
    await user.click(screen.getByRole("link", { name: "Benefits" }));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("region", { name: "Benefits section" })).toHaveFocus();
    await user.click(toggle);
    await user.click(screen.getByRole("region", { name: "About section" }));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });
});
