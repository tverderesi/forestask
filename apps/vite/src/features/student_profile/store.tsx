import type { ReactNode } from "react";
import { ProfileContext } from "./context";
import { useProfile } from "./hooks/use-profile";
import type { ProfileSession } from "./service";
export function ProfileProvider({ session, children }: { session: ProfileSession; children: ReactNode }) {
  const profile = useProfile(session);
  return <ProfileContext.Provider value={profile}>{children}</ProfileContext.Provider>;
}
