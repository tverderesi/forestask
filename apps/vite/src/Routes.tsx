import { LandingPage } from "@/features/LandingPage";
import { LegacyEntryPage } from "@/features/legacy_entry/pages/LegacyEntryPage";
import type { LegacyEntry } from "./legacy-entry-route";

const Routes = ({ entry }: { entry: LegacyEntry }) => {
  return entry === "landing" ? <LandingPage /> : <LegacyEntryPage notice={entry} />;
};

export default Routes;
