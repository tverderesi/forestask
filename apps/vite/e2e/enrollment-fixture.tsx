import { createRoot } from "react-dom/client";
import { LocalizationProvider } from "../src/config/translation/localization-provider";
import { EnrollmentFixturePage } from "../src/features/student_enrollment/pages/EnrollmentFixturePage";
import "./enrollment-fixture.css";

// Only the loopback browser fixture imports this page. App and Routes do not.
if (["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname)) {
  const mount = document.getElementById("root");
  if (mount) createRoot(mount).render(
    <LocalizationProvider><EnrollmentFixturePage /></LocalizationProvider>,
  );
}
