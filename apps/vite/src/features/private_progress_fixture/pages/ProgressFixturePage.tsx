import { GrovePlacement } from "../components/grove-placement";
import { Assignments } from "../components/assignments";
import { type FixtureLabels } from "../fixture-labels";
import { type FixtureService } from "../hooks/use-private-progress";
import { PrivateProgressProvider, useFixtureProgress } from "../store";
import { useEffect } from "react";

export function ProgressFixturePage({
  labels, session, onExpired,
}: {
  labels: FixtureLabels;
  session: { generation: number; service: FixtureService };
  onExpired?: () => void;
}) {
  return (
    <PrivateProgressProvider key={session.generation} service={session.service}>
      <ProgressBody labels={labels} onExpired={onExpired} />
    </PrivateProgressProvider>
  );
}

function ProgressBody({ labels, onExpired }: { labels: FixtureLabels; onExpired?: () => void }) {
  const { state } = useFixtureProgress();
  useEffect(() => {
    if (state.status === "expired") onExpired?.();
  }, [state.status, onExpired]);
  return <><Assignments labels={labels} /><GrovePlacement labels={labels} /></>;
}
