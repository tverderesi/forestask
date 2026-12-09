import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/ui/button";
import { ProfileEditor } from "../components/profile-editor";
import { accounts, type Account } from "../entities/profile";
import { createProfileFixture } from "../fixture-service";
import { ProfileProvider } from "../store";

const labels = { alex: "Alex", sam: "Sam" } as const;

export function ProfileFixturePage({ fixture: suppliedFixture }: { fixture?: ReturnType<typeof createProfileFixture> }) {
  const { t } = useTranslation();
  const [fixture] = useState(() => suppliedFixture ?? createProfileFixture());
  const [active, setActive] = useState<{ id: number; session: ReturnType<typeof fixture.signIn> } | null>(null);
  const serial = useRef(0);

  function signIn(account: Account) {
    active?.session.expire();
    setActive({ id: ++serial.current, session: fixture.signIn(account) });
  }

  function signOut() {
    active?.session.expire();
    setActive(null);
  }

  return <main className="mx-auto max-w-xl space-y-4 p-4">
    <h1 className="text-2xl font-semibold">{t("profileFixtureTitle")}</h1>
    <p>{t("profileFixtureNotice")}</p>
    <div className="flex flex-wrap gap-2" role="group" aria-label={t("profileChooseAccount")}>
      {accounts.map((account) => (
        <Button type="button" intent="outline" key={account} onClick={() => signIn(account)}>
          {t("profileSignInAs", { name: labels[account] })}
        </Button>
      ))}
    </div>
    {active && <>
      <Button type="button" intent="outline" onClick={signOut}>{t("profileSignOut")}</Button>
      <ProfileProvider key={active.id} session={active.session}>
        <ProfileEditor signOut={signOut} />
      </ProfileProvider>
    </>}
  </main>;
}
