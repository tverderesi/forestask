import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { OwnProfile } from "../OwnProfile";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("uses only the retained session expectation and explicit reload after a conflict", async () => {
  const other = { firstName: "Other device edit", lastName: "", avatar: "oak" };
  const send = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ version: 0, profile: null }))
    .mockResolvedValueOnce(Response.json({ code: "CONFLICT" }, { status: 409 }))
    .mockResolvedValueOnce(Response.json({ version: 1, profile: other }))
    .mockResolvedValueOnce(Response.json({ code: "UNAUTHENTICATED" }, { status: 401 }));
  vi.stubGlobal("fetch", send);
  const expired = vi.fn();
  const user = userEvent.setup();
  render(<OwnProfile sessionID="fixture-session" language="en" onExpired={expired} />);
  await user.type(await screen.findByLabelText("First name"), "Synthetic student");
  await user.click(screen.getByRole("button", { name: "Save profile" }));
  await screen.findByRole("button", { name: "Reload profile" });
  expect(screen.getByLabelText("First name")).toBeDisabled();
  expect(send).toHaveBeenCalledTimes(2);
  const [, init] = send.mock.calls[1];
  expect(init?.credentials).toBe("same-origin");
  expect(new Headers(init?.headers).get("X-Forestask-Session")).toBe("fixture-session");
  expect(new Headers(init?.headers).has("Authorization")).toBe(false);
  expect(JSON.parse(String(init?.body))).toEqual({ expectedVersion: 0, profile: { firstName: "Synthetic student", lastName: "", avatar: "sprout" } });
  await user.click(screen.getByRole("button", { name: "Reload profile" }));
  await waitFor(() => expect(screen.getByLabelText("First name")).toHaveValue(other.firstName));
  expect(send).toHaveBeenCalledTimes(3);
  await user.click(screen.getByRole("button", { name: "Save profile" }));
  await waitFor(() => expect(expired).toHaveBeenCalledTimes(1));
  expect(send).toHaveBeenCalledTimes(4);
});
