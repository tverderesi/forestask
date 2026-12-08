import { EnrollmentWizard } from "../components/enrollment-wizard";
import { EnrollmentProvider } from "../store";

export function EnrollmentFixturePage() {
  return <EnrollmentProvider><EnrollmentWizard /></EnrollmentProvider>;
}
