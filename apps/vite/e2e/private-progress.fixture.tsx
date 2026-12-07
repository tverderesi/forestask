import { createRoot } from "react-dom/client";
import { createProgressClient } from "../src/features/PrivateProgressTrial/client";
import { PrivateProgressTrial } from "../src/features/PrivateProgressTrial/PrivateProgressTrial";

const token = (window as Window & { forestaskFixtureToken?: string }).forestaskFixtureToken;
createRoot(document.getElementById("root")!).render(
  <PrivateProgressTrial client={token ? createProgressClient(token) : null} />,
);
