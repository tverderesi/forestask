import { lazy, Suspense } from "react";
import { LandingPage } from "@/features/LandingPage";
import { LegacyEntryPage } from "@/features/legacy_entry/pages/LegacyEntryPage";
import type { LegacyEntry } from "./legacy-entry-route";

const StudentDemoPage = lazy(() =>
  import("@/features/student_demo").then(({ StudentDemoPage }) => ({ default: StudentDemoPage })),
);

const Routes = ({ entry }: { entry: LegacyEntry }) => {
  if (entry === "landing") return <LandingPage />;
  if (entry === "demo") return <Suspense fallback={null}><StudentDemoPage /></Suspense>;
  return <LegacyEntryPage notice={entry} />;
};

export default Routes;
