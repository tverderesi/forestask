import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountFixturePage } from "../AccountFixturePage";
import { createAccountService } from "../service";

const origin = "https://forestask.example.test/e2e/student-account-fixture.html";
const session = (enabled: boolean, verified: boolean, role = "student") => ({
  user: { emailVerified: true, role, membershipActive: true, twoFactorEnabled: enabled },
  session: { mfaVerified: verified, token: "synthetic-token-not-used" },
});
const success = () => Response.json({});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear(); });

describe("fresh account rehearsal", () => {
  it("drives signup, verification, mandatory enrollment, retry, private reads and signout", async () => {
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(null)) // session
      .mockResolvedValueOnce(success()) // signup
      .mockResolvedValueOnce(success()) // resend
      .mockResolvedValueOnce(success()) // login
      .mockResolvedValueOnce(Response.json(session(false, false))) // state
      .mockResolvedValueOnce(Response.json({ totpURI: "otpauth://totp/Forestask?secret=ABCDEFGHIJKLMNOP", backupCodes: ["fixture-backup"] }))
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
