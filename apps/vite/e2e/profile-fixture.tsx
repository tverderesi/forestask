import { createRoot } from "react-dom/client";
import { LocalizationProvider } from "../src/config/translation/localization-provider";
import { ProfileFixturePage } from "../src/features/student_profile/pages/ProfileFixturePage";
import "./enrollment-fixture.css";

// No production route or real identity provider imports this loopback-only fixture.
if (["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) {
  const mount = document.getElementById("root");
  if (mount) createRoot(mount).render(
    <LocalizationProvider><ProfileFixturePage /></LocalizationProvider>,
  );
}
