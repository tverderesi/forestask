import { createContext, useContext, type ReactNode } from "react";
import { usePrivateProgress, type ProgressService } from "./hooks/use-private-progress";

const ProgressContext = createContext<ReturnType<typeof usePrivateProgress> | null>(null);

// This provider must be remounted (keyed by session generation) on every account change.
export function PrivateProgressProvider({ service, children }: { service: ProgressService; children: ReactNode }) {
  const progress = usePrivateProgress(service);
  return <ProgressContext.Provider value={progress}>{children}</ProgressContext.Provider>;
}

export function useFixtureProgress() {
  const progress = useContext(ProgressContext);
  if (!progress) throw new Error("Private progress requires its fixture provider");
  return progress;
}
