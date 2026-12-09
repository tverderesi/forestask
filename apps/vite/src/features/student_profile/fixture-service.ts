import { profileSchema, type Account, type Profile } from "./entities/profile";
import { ExpiredProfileSession, type ProfileSession } from "./service";

type FixtureSession = ProfileSession & { expire: () => void };

export function createProfileFixture(): { signIn: (account: Account) => FixtureSession } {
  const profiles = new Map<Account, Profile>([
    ["alex", { firstName: "Alex", lastName: "", avatar: "oak" }],
    ["sam", { firstName: "Sam", lastName: "", avatar: "pine" }],
  ]);
  return {
    signIn(account) {
      let expired = false;
      function check(signal: AbortSignal) {
        if (signal.aborted) throw new DOMException("Aborted", "AbortError");
        if (expired) throw new ExpiredProfileSession();
      }
      return {
        async read(signal) {
          await Promise.resolve();
          check(signal);
          return { ...profiles.get(account) };
        },
        async save(profile, signal) {
          await Promise.resolve();
          check(signal);
          const parsed = profileSchema.parse(profile);
          profiles.set(account, parsed);
          return { ...parsed };
        },
        expire() { expired = true; },
      };
    },
  };
}
