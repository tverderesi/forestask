import { BaseLayout } from "@/components/layout";
import Routes from "./Routes";
import { resolveLegacyEntry } from "./legacy-entry-route";

import { LocalizationProvider } from "@/config/translation/localization-provider";

function App() {
  const entry = resolveLegacyEntry(window.location.pathname);
  return (
    <LocalizationProvider>
      <BaseLayout showLandingMenu={entry === "landing"}>
        <Routes entry={entry} />
      </BaseLayout>
    </LocalizationProvider>
  );
}

export default App;
