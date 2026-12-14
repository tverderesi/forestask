import "@testing-library/jest-dom";
import { render, screen, fireEvent } from "@testing-library/react";
import { createRef, type FormEvent } from "react";
import userEvent from "@testing-library/user-event";
import { test, expect, vi, describe } from "vitest";
import { Button, buttonVariants } from "@/ui/button";

describe("Button", () => {
  test("renders button with default intent", () => {
    render(<Button>Hello</Button>);
    const buttonElement = screen.getByRole("button");
    expect(buttonElement).toBeInTheDocument();
    expect(buttonElement).toHaveClass("ds-button");
    expect(buttonElement).toHaveClass(buttonVariants());
  });

  test("renders button with custom intent", () => {
    render(<Button intent="secondary">Hello</Button>);
    const buttonElement = screen.getByRole("button");
    expect(buttonElement).toHaveClass(buttonVariants({ intent: "secondary" }));
  });

  test("renders button with custom class", () => {
    render(<Button className="custom-class">Hello</Button>);
    const buttonElement = screen.getByRole("button");
    expect(buttonElement).toHaveClass("custom-class");
  });

  test("renders button with size variant", () => {
    render(<Button size="sm">Hello</Button>);
    const buttonElement = screen.getByRole("button");
    expect(buttonElement).toHaveClass(buttonVariants({ size: "sm" }));
  });

  test("renders button with shape variant", () => {
    render(<Button shape="circle">Hello</Button>);
    const buttonElement = screen.getByRole("button");
    expect(buttonElement).toHaveClass(buttonVariants({ shape: "circle" }));
  });

  test("renders button with width variant", () => {
    render(<Button width="block">Hello</Button>);
    const buttonElement = screen.getByRole("button");
    expect(buttonElement).toHaveClass(buttonVariants({ width: "block" }));
  });

  test("renders button with animation variant", () => {
    render(<Button animation="none">Hello</Button>);
    const buttonElement = screen.getByRole("button");
    expect(buttonElement).toHaveClass(buttonVariants({ animation: "none" }));
  });

  test("renders button as child element", () => {
    render(
      <Button asChild>
        <a href="#student-demo">Hello</a>
      </Button>
    );
    const link = screen.getByRole("link", { name: "Hello" });
    expect(link).toHaveAttribute("href", "#student-demo");
    expect(link).toHaveClass(buttonVariants());
    expect(link).not.toHaveAttribute("type");
    expect(link).not.toHaveClass("ds-button");
  });

  test("preserves focus refs, disabled state and implicit form submit", async () => {
    const user = userEvent.setup();
    const submitRef = createRef<HTMLButtonElement>();
    const submit = vi.fn((event: FormEvent<HTMLFormElement>) => event.preventDefault());
    render(
      <form onSubmit={submit}>
        <Button type="button" disabled>Unavailable</Button>
        <Button type="button">Inspect</Button>
        <Button ref={submitRef}>Save</Button>
      </form>
    );

    expect(screen.getByRole("button", { name: "Unavailable" })).toBeDisabled();
    await user.keyboard("{Tab}");
    expect(screen.getByRole("button", { name: "Inspect" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(submit).not.toHaveBeenCalled();

    expect(submitRef.current).toBe(screen.getByRole("button", { name: "Save" }));
    submitRef.current?.focus();
    await user.keyboard("{Enter}");
    expect(submit).toHaveBeenCalledTimes(1);
  });

  test("calls onClick handler when clicked", () => {
    const onClickMock = vi.fn();
    render(<Button onClick={onClickMock}>Click me</Button>);
    const buttonElement = screen.getByRole("button");
    fireEvent.click(buttonElement);
    expect(onClickMock).toHaveBeenCalledTimes(1);
  });
});
