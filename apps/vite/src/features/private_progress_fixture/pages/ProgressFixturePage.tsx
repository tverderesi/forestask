import { GrovePlacement } from "../components/grove-placement";
import { Assignments } from "../components/assignments";
import { type FixtureLabels } from "../fixture-labels";
import { type FixtureService } from "../hooks/use-private-progress";
import { PrivateProgressProvider } from "../store";

export function ProgressFixturePage({
  labels, session,
}: {
  labels: FixtureLabels;
  session: { generation: number; service: FixtureService };
}) {
  return (
    <PrivateProgressProvider key={session.generation} service={session.service}>
      <Assignments labels={labels} />
      <GrovePlacement labels={labels} />
    </PrivateProgressProvider>
  );
}
