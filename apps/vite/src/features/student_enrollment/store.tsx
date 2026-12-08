import type { ReactNode } from "react";
import { EnrollmentContext } from "./context";
import { useEnrollment } from "./hooks/use-enrollment";

export function EnrollmentProvider({ children }: { children: ReactNode }) {
  const model = useEnrollment();
  return <EnrollmentContext.Provider value={model}>{children}</EnrollmentContext.Provider>;
}
