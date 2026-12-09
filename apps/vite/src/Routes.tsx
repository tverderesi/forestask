import { LandingPage } from "@/features/LandingPage";
import { LegacyEntryPage } from "@/features/legacy_entry/pages/LegacyEntryPage";
import { resolveLegacyEntry } from "./legacy-entry-route";

const Routes = ({ pathname }: { pathname: string }) => {
  const entry = resolveLegacyEntry(pathname);
  return entry === "landing" ? <LandingPage /> : <LegacyEntryPage notice={entry} />;
};

export default Routes;
