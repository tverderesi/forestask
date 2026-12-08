import { createContext, useContext } from "react";
import type { useEnrollment } from "./hooks/use-enrollment";

export const EnrollmentContext = createContext<ReturnType<typeof useEnrollment> | null>(null);

export function useEnrollmentContext() {
  const context = useContext(EnrollmentContext);
  if (!context) throw new Error("EnrollmentProvider is required");
  return context;
}
