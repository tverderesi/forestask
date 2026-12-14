import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LocalizationProvider } from "@/config/translation/localization-provider";
import type { Profile } from "../entities/profile";
import { ProfileFixturePage } from "../pages/ProfileFixturePage";
import { createProfileFixture } from "../fixture-service";
import { ExpiredProfileSession } from "../service";

const alex: Profile = { firstName: "Alex", lastName: "", avatar: "oak" };
const sam: Profile = { firstName: "Sam", lastName: "", avatar: "pine" };
const renderFixture = (fixture = createProfileFixture()) => render(
  <LocalizationProvider><ProfileFixturePage fixture={fixture} /></LocalizationProvider>,
);
beforeEach(() => localStorage.setItem("forestask.locale", "en"));
afterEach(() => localStorage.clear());

it("isolates saved profile and avatar changes across fixture sign-ins", async () => {
  const user = userEvent.setup();
  renderFixture();
  await user.click(screen.getByRole("button", { name: "Continue as Alex" }));
  const name = await screen.findByRole("textbox", { name: "First name" });
  const lastName = screen.getByRole("textbox", { name: "Last name (optional)" });
  expect(name.id).toBeTruthy();
  expect(lastName.id).not.toBe(name.id);
  await user.click(screen.getByText("Last name (optional)"));
  expect(lastName).toHaveFocus();
  await user.click(screen.getByText("First name"));
  expect(name).toHaveFocus();
  await user.clear(name);
  await user.type(name, "Alex Edited");
  await user.click(screen.getByRole("radio", { name: "Sprout" }));
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByText("Practice profile saved.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Continue as Sam" }));
  expect(await screen.findByRole("heading", { name: "Profile for Sam" })).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "Pine" })).toBeChecked();
  await user.click(screen.getByRole("button", { name: "Sign out of practice account" }));
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Continue as Alex" }));
  expect(await screen.findByRole("heading", { name: "Profile for Alex Edited" })).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "Sprout" })).toBeChecked();
});

it("aborts stale reads on account switch even when the transport ignores abort", async () => {
  const user = userEvent.setup();
  let resolveAlex: (profile: Profile) => void = () => undefined;
  const readAlex = new Promise<Profile>((resolve) => { resolveAlex = resolve; });
  let alexSignal: AbortSignal | undefined;
  renderFixture({ signIn: (account) => ({
    read(signal) {
      if (account !== "alex") return Promise.resolve(sam);
      alexSignal = signal;
      return readAlex;
    },
    save: async (profile) => profile,
    expire() {},
  }) });
  await user.click(screen.getByRole("button", { name: "Continue as Alex" }));
  expect(screen.getByText("Loading practice profile…")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Continue as Sam" }));
  await screen.findByRole("heading", { name: "Profile for Sam" });
  expect(alexSignal?.aborted).toBe(true);
  await act(async () => resolveAlex(alex));
  expect(screen.getByRole("textbox", { name: "First name" })).toHaveValue("Sam");
});

it("retries read and save failures, preserves a draft, and clears it at expiry", async () => {
  const user = userEvent.setup();
  const read = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(alex);
  const save = vi.fn().mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new ExpiredProfileSession());
  renderFixture({ signIn: (account) => account === "alex" ? { read, save, expire() {} } : {
    read: async () => sam, save: async (profile) => profile, expire() {},
  } });
  await user.click(screen.getByRole("button", { name: "Continue as Alex" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load");
  await user.click(screen.getByRole("button", { name: "Try again" }));
  const name = await screen.findByRole("textbox", { name: "First name" });
  await user.type(name, " Draft");
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByText("Could not save. Your changes are still here.")).toBeInTheDocument();
  expect(name).toHaveValue("Alex Draft");
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("session expired");
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Continue as Sam" }));
  expect(await screen.findByRole("textbox", { name: "First name" })).toHaveValue("Sam");
});

it("ignores a pending save after switching accounts and blocks a concurrent submit", async () => {
  const user = userEvent.setup();
  let resolveSave: (profile: Profile) => void = () => undefined;
  let signal: AbortSignal | undefined;
  const pending = new Promise<Profile>((resolve) => { resolveSave = resolve; });
  const save = vi.fn((_profile: Profile, requestSignal: AbortSignal) => {
    signal = requestSignal;
    return pending;
  });
  renderFixture({ signIn: (account) => ({
    read: async () => account === "alex" ? alex : sam,
    save, expire() {},
  }) });
  await user.click(screen.getByRole("button", { name: "Continue as Alex" }));
  await screen.findByRole("heading", { name: "Profile for Alex" });
  const button = screen.getByRole("button", { name: "Save changes" });
  await user.click(button);
  expect(button).toBeDisabled();
  expect(screen.getByRole("textbox", { name: "First name" })).toBeDisabled();
  expect(screen.getByRole("textbox", { name: "Last name (optional)" })).toBeDisabled();
  await user.click(button);
  expect(save).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("button", { name: "Continue as Sam" }));
  expect(signal?.aborted).toBe(true);
  await screen.findByRole("heading", { name: "Profile for Sam" });
  await act(async () => resolveSave({ ...alex, firstName: "Late Alex" }));
  expect(screen.getByRole("textbox", { name: "First name" })).toHaveValue("Sam");
  expect(screen.queryByText("Practice profile saved.")).not.toBeInTheDocument();
});
