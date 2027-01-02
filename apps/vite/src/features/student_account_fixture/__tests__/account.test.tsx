import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountFixturePage } from "../AccountFixturePage";
import { createAccountService } from "../service";

const origin = "https://forestask.example.test/e2e/student-account-fixture.html";
const session = (enabled: boolean, verified: boolean, role = "student") => ({
  user: { emailVerified: true, role, membershipActive: true, twoFactorEnabled: enabled },
  session: { id: "fixture-session-a", mfaVerified: verified, token: "synthetic-token-not-used" },
});
const success = () => Response.json({});
// Construct an intentionally fictional base32 fixture at runtime (same
// pattern as qr.test.tsx); no provisioned authenticator key is stored in
// source, and the literal form trips secret scanners.
const fixtureKey = Array.from({ length: 16 }, (_, i) => String.fromCharCode(65 + i)).join("");
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear(); });

describe("fresh account rehearsal", () => {
  it("drives signup, verification, mandatory enrollment, retry, private reads and signout", async () => {
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(null)) // session
      .mockResolvedValueOnce(success()) // signup
      .mockResolvedValueOnce(success()) // resend
      .mockResolvedValueOnce(success()) // login
      .mockResolvedValueOnce(Response.json(session(false, false))) // state
      .mockResolvedValueOnce(Response.json({ totpURI: `otpauth://totp/Forestask?secret=${fixtureKey}`, backupCodes: ["fixture-backup"] }))
      .mockResolvedValueOnce(new Response(null, { status: 401 })) // bad code
      .mockResolvedValueOnce(success()) // good code
      .mockResolvedValueOnce(Response.json(session(true, true)))
      .mockResolvedValueOnce(Response.json({ assignments: [], xp: 0, trees: 0 }))
      .mockResolvedValueOnce(Response.json({ version: 0, plots: [] }))
      .mockResolvedValueOnce(success()); // signout
    vi.stubGlobal("fetch", send);
    const user = userEvent.setup();
    render(<AccountFixturePage service={createAccountService(origin)} />);
    await screen.findByRole("heading", { name: "Sign in" });
    await user.click(screen.getByRole("button", { name: "Create account" }));
    await user.type(screen.getByLabelText("Name"), "Synthetic student");
    await user.type(screen.getByLabelText("Email"), "student@example.test");
    await user.type(screen.getByLabelText("Password"), "fixture password 123");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    await screen.findByText("Check your email to verify your address, then sign in.");
    await user.click(screen.getByRole("button", { name: "Resend verification email" }));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(3));
    await user.click(screen.getByRole("button", { name: "Back to sign in" }));
    await user.type(screen.getByLabelText("Password"), "fixture password 123");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByRole("heading", { name: "Set up your authenticator" });
    expect(screen.queryByText("Private assignments")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Password"), "fixture password 123");
    await user.click(screen.getByRole("button", { name: "Set up your authenticator" }));
    await screen.findByText("ABCDEFGHIJKLMNOP");
    expect(screen.getByRole("img", { name: "Authenticator setup QR code" })).toBeInTheDocument();
    expect(screen.getByText("fixture-backup")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Authenticator code"), "111111");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    await screen.findByRole("alert");
    expect(screen.queryByText("Private assignments")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Verify" })).toBeEnabled());
    await user.type(screen.getByLabelText("Authenticator code"), "222222");
    expect(screen.getByLabelText("Authenticator code")).toHaveValue("222222");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    await screen.findByRole("heading", { name: "Account verified" });
    await screen.findByText("No assignments");
    await waitFor(() => expect(send).toHaveBeenCalledTimes(11));
    expect(screen.queryByText("fixture-backup")).not.toBeInTheDocument();
    expect(screen.queryByText("ABCDEFGHIJKLMNOP")).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Authenticator setup QR code" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    await screen.findByRole("heading", { name: "Sign in" });
    expect(screen.queryByText("Private assignments")).not.toBeInTheDocument();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    for (const [, init] of send.mock.calls) {
      expect(init).toMatchObject({ credentials: "same-origin", cache: "no-store", mode: "same-origin", redirect: "error" });
      expect(new Headers(init?.headers).has("authorization")).toBe(false);
    }
    expect(JSON.parse(send.mock.calls[1][1]?.body as string)).toEqual({
      name: "Synthetic student", email: "student@example.test", password: "fixture password 123", callbackURL: origin,
    });
  });

  it("hides an expired account, focuses reconnect, and requires fresh reads without replay", async () => {
    const snapshot = (title: string) => Response.json({ assignments: [
      { id: "same", title, version: 1, completedAt: null, subject: "", due: null },
    ], xp: 0, trees: 0 });
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(session(true, true)))
      .mockResolvedValueOnce(snapshot("Old private assignment"))
      .mockResolvedValueOnce(Response.json({ version: 0, plots: [] }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce(Response.json(null))
      .mockResolvedValueOnce(Response.json({ twoFactorRedirect: true }))
      .mockResolvedValueOnce(success())
      .mockResolvedValueOnce(Response.json(session(true, true)))
      .mockResolvedValueOnce(snapshot("Fresh server assignment"))
      .mockResolvedValueOnce(Response.json({ version: 0, plots: [] }));
    vi.stubGlobal("fetch", send);
    const user = userEvent.setup();
    render(<AccountFixturePage service={createAccountService(origin)} />);
    await screen.findByText("Old private assignment");
    await user.click(screen.getByRole("button", { name: "Complete" }));
    const reconnect = await screen.findByRole("heading", { name: "Sign in again and complete your second factor." });
    expect(reconnect).toHaveFocus();
    expect(screen.queryByText("Old private assignment")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Complete" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Check session again" }));
    await screen.findByRole("alert");
    expect(screen.queryByText("Old private assignment")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Check session again" }));
    await screen.findByRole("heading", { name: "Sign in" });
    await user.type(screen.getByLabelText("Email"), "student@example.test");
    await user.type(screen.getByLabelText("Password"), "fictional password 123");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByRole("heading", { name: "Authenticator code" });
    expect(screen.queryByText("Fresh server assignment")).not.toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Authenticator code" }), "123456");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    await screen.findByText("Fresh server assignment");
    expect(screen.queryByText("Old private assignment")).not.toBeInTheDocument();
    expect(send.mock.calls.filter(([, init]) => init?.method === "PATCH")).toHaveLength(1);
  });

  it("does not adopt a different verified session when a stale tab retries", async () => {
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(session(true, true)))
      .mockResolvedValueOnce(Response.json({ assignments: [{ id: "same", title: "Alice fixture", version: 1,
        completedAt: null, subject: "", due: null }], xp: 0, trees: 0 }))
      .mockResolvedValueOnce(Response.json({ version: 0, plots: [] }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ ...session(true, true), session: { id: "fixture-session-b", mfaVerified: true } }));
    vi.stubGlobal("fetch", send);
    const user = userEvent.setup();
    render(<AccountFixturePage service={createAccountService(origin)} />);
    await screen.findByText("Alice fixture");
    await user.click(screen.getByRole("button", { name: "Complete" }));
    await screen.findByRole("heading", { name: "Sign in again and complete your second factor." });
    await user.click(screen.getByRole("button", { name: "Check session again" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Check session again" })).toBeEnabled());
    expect(screen.queryByText("Alice fixture")).not.toBeInTheDocument();
    expect(screen.queryByText("Private assignments")).not.toBeInTheDocument();
    expect(send).toHaveBeenCalledTimes(5);
    for (const [, init] of send.mock.calls.filter(([url]) => String(url).startsWith("/student/progress"))) {
      expect(new Headers(init?.headers).get("X-Forestask-Session")).toBe("fixture-session-a");
    }
  });

  it("never resumes a hidden account after uncertain sign-out; permits sign-out retry only", async () => {
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(session(true, true)))
      .mockResolvedValueOnce(Response.json({ assignments: [], xp: 0, trees: 0 }))
      .mockResolvedValueOnce(Response.json({ version: 0, plots: [] }))
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce(success());
    vi.stubGlobal("fetch", send);
    const user = userEvent.setup();
    render(<AccountFixturePage service={createAccountService(origin)} />);
    await screen.findByText("No assignments");
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    await screen.findByRole("heading", { name: "Private progress hidden. Sign-out must be confirmed." });
    await screen.findByRole("alert");
    expect(screen.queryByText("No assignments")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Check session again" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    await screen.findByRole("heading", { name: "Sign in" });
    expect(send.mock.calls.filter(([url]) => url === "/api/auth/sign-out")).toHaveLength(2);
  });

  it("requires server-owned student membership and per-session MFA", async () => {
    const service = createAccountService(origin, vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(session(true, false)))
      .mockResolvedValueOnce(Response.json(session(true, true, "admin")))
      .mockResolvedValueOnce(Response.json({ user: { ...session(true, true).user, membershipActive: false }, session: session(true,true).session })));
    for (let attempt = 0; attempt < 3; attempt++) await expect(service.status()).resolves.toBe("reconnect");
  });

  it("localizes the challenge and submits a recovery code without trusting the device", async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(null))
      .mockResolvedValueOnce(Response.json({ twoFactorRedirect: true }))
      .mockResolvedValueOnce(new Response(null, { status: 400 }));
    const user = userEvent.setup();
    render(<AccountFixturePage service={createAccountService(origin, send)} />);
    await screen.findByRole("heading", { name: "Sign in" });
    await user.selectOptions(screen.getByRole("combobox"), "pt-BR");
    await user.type(screen.getByLabelText("E-mail"), "student@example.test");
    await user.type(screen.getByLabelText("Senha"), "fixture password 123");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    await screen.findByRole("heading", { name: "Código do autenticador" });
    await user.click(screen.getByRole("button", { name: "Usar código de recuperação" }));
    await user.type(screen.getByRole("textbox", { name: "Código de recuperação" }), "fixture-backup");
    await user.click(screen.getByRole("button", { name: "Verificar" }));
    await screen.findByRole("alert");
    expect(send.mock.calls[2][0]).toBe("/api/auth/two-factor/verify-backup-code");
    expect(JSON.parse(send.mock.calls[2][1]?.body as string)).toEqual({ code: "fixture-backup" });
    expect(screen.queryByText("Tarefas privadas")).not.toBeInTheDocument();
  });

  it("sets a new password using only an in-memory reset token and returns to login", async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValueOnce(success());
    const user = userEvent.setup();
    render(<AccountFixturePage service={createAccountService(origin, send)} resetToken="fixture-reset" />);
    await user.selectOptions(screen.getByRole("combobox"), "es");
    await user.type(screen.getByLabelText("Contraseña"), "new fixture password");
    await user.click(screen.getByRole("button", { name: "Establecer nueva contraseña" }));
    await screen.findByText("Contraseña cambiada. Inicia sesión con tu contraseña y segundo factor.");
    expect(send.mock.calls[0][0]).toBe("/api/auth/reset-password");
    expect(JSON.parse(send.mock.calls[0][1]?.body as string)).toEqual({ token: "fixture-reset", newPassword: "new fixture password" });
    await user.click(screen.getByRole("button", { name: "Volver al inicio de sesión" }));
    expect(screen.getByRole("heading", { name: "Iniciar sesión" })).toBeInTheDocument();
  });
});
