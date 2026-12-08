import { BaseLayout } from "@/components/layout";
import { LandingPage } from "@/features/LandingPage";

import { LocalizationProvider } from "@/config/translation/localization-provider";

function App() {
  return (
    <LocalizationProvider>
      <BaseLayout>
        <LandingPage />
      </BaseLayout>
    </LocalizationProvider>
  );
}

export default App;
