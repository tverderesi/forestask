import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/ui/button";
import { ProgressFixturePage } from "../private_progress_fixture/pages/ProgressFixturePage";
import { fixtureLabels } from "../private_progress_fixture/fixture-labels";
import { createCookieProgressService } from "../private_progress_fixture/service";
import { accountLabels } from "./labels";
import { AuthenticatorQRCode } from "./AuthenticatorQRCode";
import { OwnProfile } from "./OwnProfile";
import { profileLabels } from "./profile-labels";
import type { AccountService, AccountStatus } from "./service";

type Language = keyof typeof accountLabels;
type Mode = "loading" | "login" | "signup" | "verifyEmail" | "resetRequest" | "resetSent" |
  "reset" | "resetDone" | "enroll" | "setup" | "challenge" | "verified" | "reconnect" | "signoutPending" | "unavailable";

function modeFor(status: Exclude<AccountStatus, object>): Mode { return status === "anonymous" ? "login" : status; }

export function AccountFixturePage({ service, resetToken }: { service: AccountService; resetToken?: string }) {
  const [language, setLanguage] = useState<Language>("en");
  const [mode, setMode] = useState<Mode>(resetToken ? "reset" : "loading");
  const [email, setEmail] = useState("");
  const [setup, setSetup] = useState<Awaited<ReturnType<AccountService["enroll"]>>>();
  const [recovery, setRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const running = useRef(false);
  const mounted = useRef(true);
  const stage = useRef<HTMLHeadingElement>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [progress, setProgress] = useState<{ sessionID: string; service: ReturnType<typeof createCookieProgressService> }>();
  const lastVerified = useRef<string | undefined>(undefined);
  const labels = accountLabels[language];

  useEffect(() => {
    mounted.current = true;
    if (!resetToken) {
      let current = true;
      void service.status().then(status => { if (current) acceptStatus(status, true); },
        () => { if (current) setMode("unavailable"); });
      return () => { current = false; mounted.current = false; };
    }
    return () => { mounted.current = false; };
  }, [service, resetToken]);

  useEffect(() => {
    if (mode === "reconnect" || mode === "signoutPending") stage.current?.focus();
  }, [mode]);

  function navigate(next: Mode) {
    setProgress(undefined);
    setProfileOpen(false);
    setSetup(undefined);
    setRecovery(false);
    setError(false);
    setMode(next);
  }

  function acceptStatus(status: AccountStatus, explicitAuthentication: boolean) {
    if (typeof status !== "string") {
      if (!explicitAuthentication && lastVerified.current && lastVerified.current !== status.sessionID) {
        navigate("reconnect");
        return;
      }
      navigate("verified");
      lastVerified.current = status.sessionID;
      setProgress({ sessionID: status.sessionID, service: createCookieProgressService(status.sessionID) });
      return;
    }
    // A retry from an old workspace must not adopt another tab's password-only
    // enrollment. A deliberate login or initial page load can start enrollment.
    navigate(!explicitAuthentication && lastVerified.current && status === "enroll" ? "reconnect" : modeFor(status));
  }

  async function act(action: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(false);
    try { await action(); }
    catch { if (mounted.current) setError(true); }
    finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const read = (key: string) => String(fields.get(key) ?? "");
    const enteredEmail = read("email"), password = read("password"), name = read("name"), code = read("code");
    for (const key of ["password", "code"]) {
      const field = form.elements.namedItem(key);
      if (field instanceof HTMLInputElement) field.value = "";
    }
    void act(async () => {
      switch (mode) {
        case "login": {
          setEmail(enteredEmail);
          const result = await service.signIn(enteredEmail, password);
          if (result === "challenge") navigate("challenge"); else acceptStatus(result, true); break;
        }
        case "signup":
          await service.signUp(name, enteredEmail, password);
          setEmail(enteredEmail);
          navigate("verifyEmail"); break;
        case "verifyEmail":
          await service.resend(enteredEmail);
          setEmail(enteredEmail); break;
        case "resetRequest":
          await service.requestReset(enteredEmail); navigate("resetSent"); break;
        case "reset":
          if (!resetToken) throw new Error("RESET_TOKEN_REQUIRED");
          await service.reset(resetToken, password); navigate("resetDone"); break;
        case "enroll":
          setSetup(await service.enroll(password)); setMode("setup"); break;
        case "setup":
        case "challenge": {
          const result = await service.verify(code, mode === "challenge" && recovery);
          acceptStatus(result, true); break;
        }
      }
    });
  }

  function signOut() {
    // Immediately hide private content and setup secrets, even if sign-out fails.
    navigate("signoutPending");
    void act(async () => { await service.signOut(); lastVerified.current = undefined; navigate("login"); });
  }

  const title = {
    login: labels.login, signup: labels.signup, resetRequest: labels.resetRequest, reset: labels.reset,
    enroll: labels.enroll, setup: labels.enroll, challenge: recovery ? labels.backupCode : labels.code,
    verified: labels.signedIn, reconnect: labels.reconnect, signoutPending: labels.signoutPending, unavailable: labels.error,
    loading: labels.loading, verifyEmail: labels.verifyEmail, resetSent: labels.resetSent, resetDone: labels.resetDone,
  }[mode];
  const emailField = ["login", "signup", "verifyEmail", "resetRequest"].includes(mode);
  const passwordField = ["login", "signup", "reset", "enroll"].includes(mode);
  const codeField = mode === "setup" || mode === "challenge";
  const showForm = emailField || passwordField || codeField;
  const submitLabel = mode === "verifyEmail" ? labels.resend : codeField ? labels.verify : mode === "enroll" ? labels.enroll : title;

  return <main lang={language} className="mx-auto flex w-full max-w-xl flex-col gap-4 p-4 pb-12 sm:p-8">
    <h1 className="text-2xl font-semibold">{labels.title}</h1>
    <p>{labels.fixture}</p>
    <label>{fixtureLabels[language].language}{" "}
      <select value={language} onChange={e => setLanguage(e.currentTarget.value as Language)}>
        <option value="en">English</option><option value="pt-BR">Português (Brasil)</option><option value="es">Español</option>
      </select>
    </label>
    <h2 id="account-stage" tabIndex={-1} ref={stage} className="text-xl font-medium">{title}</h2>
    {error && <p role="alert">{labels.error}</p>}
    {mode === "enroll" && <p>{labels.enrollHelp}</p>}
    {mode === "setup" && setup && <section className="break-words" aria-label={labels.enroll}>
      <p>{labels.scanHelp}</p>
      <AuthenticatorQRCode uri={setup.totpURI} label={labels.qrLabel} unavailable={labels.qrUnavailable} />
      <p>{labels.secret}: <code>{setup.secret}</code></p>
      <p>{labels.recoveryCodes}</p><ul>{setup.backupCodes.map(code => <li key={code}><code>{code}</code></li>)}</ul>
    </section>}
    {showForm && <form key={mode} aria-labelledby="account-stage" onSubmit={submit} className="grid gap-4 rounded-2xl bg-base-200 p-4">
      {mode === "signup" && <label className="grid gap-1">{labels.name}<input className="input input-bordered" name="name" autoComplete="name" required /></label>}
      {emailField && <label className="grid gap-1">{labels.email}<input className="input input-bordered" type="email" name="email" autoComplete="email" defaultValue={email} required /></label>}
      {passwordField && <label className="grid gap-1">{labels.password}<input className="input input-bordered" type="password" name="password" autoComplete={["signup", "reset"].includes(mode) ? "new-password" : "current-password"} minLength={["signup", "reset"].includes(mode) ? 12 : undefined} maxLength={128} required /></label>}
      {codeField && <label className="grid gap-1">{recovery ? labels.backupCode : labels.code}<input key={String(recovery)} className="input input-bordered" name="code" autoComplete="one-time-code" inputMode={recovery ? "text" : "numeric"} pattern={recovery ? undefined : "[0-9]{6}"} required /></label>}
      <Button type="submit" disabled={busy}>{submitLabel}</Button>
    </form>}
    {mode === "login" && <div className="flex flex-wrap gap-2">
      <Button type="button" intent="outline" disabled={busy} onClick={() => navigate("signup")}>{labels.signup}</Button>
      <Button type="button" intent="ghost" disabled={busy} onClick={() => navigate("resetRequest")}>{labels.resetRequest}</Button>
      <Button type="button" intent="ghost" disabled={busy} onClick={() => navigate("verifyEmail")}>{labels.resend}</Button>
    </div>}
    {mode === "challenge" && <Button type="button" intent="outline" disabled={busy} onClick={() => setRecovery(value => !value)}>{recovery ? labels.useAuthenticator : labels.useRecovery}</Button>}
    {["signup", "verifyEmail", "resetRequest", "resetSent", "resetDone", "challenge"].includes(mode) &&
      <Button type="button" intent="ghost" disabled={busy} onClick={() => navigate("login")}>{labels.back}</Button>}
    {["enroll", "setup", "verified", "reconnect", "signoutPending"].includes(mode) &&
      <Button type="button" intent="outline" disabled={busy} onClick={signOut}>{labels.signout}</Button>}
    {(mode === "unavailable" || mode === "reconnect") && <Button type="button" disabled={busy} onClick={() => void act(async () => acceptStatus(await service.status(), false))}>{labels.retry}</Button>}
    {mode === "verified" && progress && <>
      <Button type="button" intent="outline" aria-expanded={profileOpen} onClick={() => setProfileOpen(value => !value)}>{profileOpen ? profileLabels[language].close : profileLabels[language].open}</Button>
      {profileOpen && <OwnProfile key={progress.sessionID} sessionID={progress.sessionID} language={language} onExpired={() => navigate("reconnect")} />}
    </>}
    {mode === "verified" && progress && <ProgressFixturePage key={progress.sessionID} labels={fixtureLabels[language]} session={{ generation: 1, service: progress.service }} onExpired={() => navigate("reconnect")} />}
  </main>;
}
