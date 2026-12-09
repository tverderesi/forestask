import { createContext, useContext } from "react";
import type { useProfile } from "./hooks/use-profile";
export const ProfileContext = createContext<ReturnType<typeof useProfile> | null>(null);
export function useProfileContext() {
  const value = useContext(ProfileContext);
  if (!value) throw new Error("ProfileProvider is required");
  return value;
}
