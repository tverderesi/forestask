import { createContext, useContext, type ReactNode } from "react";
import { useProfile } from "./hooks/use-profile";

const ProfileContext = createContext<ReturnType<typeof useProfile> | null>(null);
export function ProfileProvider({ id, storage, children }: {
  id: string; storage: Pick<Storage, "getItem" | "setItem">; children: ReactNode;
}) {
  return <ProfileContext.Provider value={useProfile(id, storage)}>{children}</ProfileContext.Provider>;
}
export function useProfileContext() {
  const value = useContext(ProfileContext);
  if (!value) throw new Error("ProfileProvider is required.");
  return value;
}
