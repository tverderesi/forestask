import { createRoot } from "react-dom/client";
import { AccountFixturePage } from "../src/features/student_account_fixture/AccountFixturePage";
import { createAccountService } from "../src/features/student_account_fixture/service";
import "./enrollment-fixture.css";

// Rehearsal only: not a production build entry or public router destination.
if (import.meta.env.DEV && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) {
  const root = document.getElementById("root");
  const token = new URLSearchParams(location.search).get("token") ?? undefined;
  const callbackURL = location.origin + location.pathname;
  // Keep reset credentials in memory only, never in history or storage.
  if (location.search) history.replaceState(null, "", location.pathname);
  if (root) createRoot(root).render(<AccountFixturePage service={createAccountService(callbackURL)} resetToken={token} />);
}
