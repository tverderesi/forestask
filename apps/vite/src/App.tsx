import { BaseLayout } from "@/components/layout";
import Routes from "./Routes";

import { LocalizationProvider } from "@/config/translation/localization-provider";

function App() {
  return (
    <LocalizationProvider>
      <BaseLayout>
        <Routes pathname={window.location.pathname} />
      </BaseLayout>
    </LocalizationProvider>
  );
}

export default App;
