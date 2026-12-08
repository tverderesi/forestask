import { useTranslation } from "react-i18next";
import { useProfileContext } from "../store";
import placeholder from "../../../assets/profilePicturePlaceholder.svg";

export function ProfileGreeting() {
  const { profile } = useProfileContext();
  const { t } = useTranslation();
  return <div className="flex items-center gap-3">
    {profile.avatar === "original" ? <img src={placeholder} alt="" className="size-12 rounded-full" /> :
      <span aria-hidden="true" className="text-3xl">{profile.avatar === "leaf" ? "🍃" : "🌲"}</span>}
    <div><p className="text-sm">{t("workspace.label")}</p>
      <p className="text-xl font-semibold">{t("profile.greeting", { name: profile.firstName })}</p></div>
  </div>;
}

export function ProfileEditor() {
  const { avatars, form, change, save, status } = useProfileContext();
  const { t } = useTranslation();
  return <section className="mx-auto max-w-xl space-y-4 p-6" aria-labelledby="profile-heading">
    <h2 id="profile-heading" className="text-2xl font-bold">{t("profile.edit")}</h2>
    <p>{t("profile.provider")}</p>
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <label className="block">{t("profile.firstName")} <input className="input mt-1 block w-full" maxLength={60}
        required value={form.firstName} onChange={(e) => change("firstName", e.target.value)} /></label>
      <label className="block">{t("profile.lastName")} <input className="input mt-1 block w-full" maxLength={60}
        value={form.lastName} onChange={(e) => change("lastName", e.target.value)} /></label>
      <fieldset className="space-x-3">
        <legend>{t("profile.picture")}</legend>
        {avatars.map((avatar) => <label key={avatar} className="inline-flex gap-1">
          <input type="radio" name="avatar" checked={form.avatar === avatar} onChange={() => change("avatar", avatar)} />
          {t(`profile.avatar.${avatar}`)}
        </label>)}
      </fieldset>
      <button className="btn btn-primary min-h-11" type="submit">{t("profile.save")}</button>
      <p role="status">{status && t(`profile.status.${status}`)}</p>
    </form>
  </section>;
}
