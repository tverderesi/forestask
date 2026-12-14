import { Input } from "@tverderesi/tessellate/input";
import { Field } from "@tverderesi/tessellate/field";
import { useTranslation } from "react-i18next";
import { Button } from "@/ui/button";
import { useProfileContext } from "../context";
import { avatarSchema } from "../entities/profile";

const statuses = {
  idle: null, saving: "profileSaving", saved: "profileSaved",
  invalid: "profileInvalid", error: "profileSaveError",
} as const;
const avatars = { sprout: "enrollmentSprout", pine: "enrollmentPine", oak: "enrollmentOak" } as const;

export function ProfileEditor({ signOut }: { signOut: () => void }) {
  const { t } = useTranslation();
  const { state, reload, change, submit } = useProfileContext();

  if (state.kind === "loading") return <p role="status">{t("profileLoading")}</p>;
  if (state.kind === "expired") return <>
    <p role="alert">{t("profileExpired")}</p>
    <Button type="button" onClick={signOut}>{t("profileChooseAccount")}</Button>
  </>;
  if (state.kind !== "ready") return <>
    <p role="alert">{t("profileReadError")}</p>
    <Button type="button" onClick={reload}>{t("profileRetry")}</Button>
  </>;

  const status = statuses[state.save];
  return <section aria-labelledby="fixture-profile-editor" className="space-y-4 rounded-xl bg-base-200 p-4">
    <h2 id="fixture-profile-editor" className="text-xl font-semibold">{t("profileGreeting", { name: state.profile.firstName })}</h2>
    <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <fieldset className="grid min-w-0 gap-3" disabled={state.save === "saving"}>
        <Field
          className="grid [&>label]:pb-1"
          label={t("profileFirstName")}
          renderControl={(control) => (
            <Input {...control} className="input input-bordered min-w-0" value={state.draft.firstName} maxLength={60}
              onChange={(event) => change("firstName", event.currentTarget.value)} />
          )}
        />
        <Field
          className="grid [&>label]:pb-1"
          label={t("profileLastName")}
          renderControl={(control) => (
            <Input {...control} className="input input-bordered min-w-0" value={state.draft.lastName} maxLength={60}
              onChange={(event) => change("lastName", event.currentTarget.value)} />
          )}
        />
        <fieldset className="flex flex-wrap gap-3">
          <legend>{t("enrollmentAvatarLegend")}</legend>
          {avatarSchema.options.map((avatar) => (
            <label className="flex items-center gap-2" key={avatar}>
              <Input type="radio" name="profile-avatar" className="radio radio-primary"
                checked={state.draft.avatar === avatar} onChange={() => change("avatar", avatar)} />
              {t(avatars[avatar])}
            </label>
          ))}
        </fieldset>
        <Button type="submit" className="min-h-11">{t("demoSave")}</Button>
      </fieldset>
      <p role="status" aria-live="polite">{status && t(status)}</p>
    </form>
  </section>;
}
