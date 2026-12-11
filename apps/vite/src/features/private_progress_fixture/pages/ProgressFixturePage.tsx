import { Assignments } from "../components/assignments";
import { type FixtureLabels } from "../fixture-labels";
import { type ProgressService } from "../hooks/use-private-progress";
import { PrivateProgressProvider } from "../store";

export function ProgressFixturePage({
  labels, session,
}: {
  labels: FixtureLabels;
  session: { generation: number; service: ProgressService };
}) {
  return (
    <PrivateProgressProvider key={session.generation} service={session.service}>
      <Assignments labels={labels} />
    </PrivateProgressProvider>
  );
}
