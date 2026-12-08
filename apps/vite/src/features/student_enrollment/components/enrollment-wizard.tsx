import { useTranslation } from "react-i18next";
import { Button } from "@/ui/button";
import { useEnrollmentContext } from "../context";
import { AvatarIllustration } from "./avatar-illustration";
import { AvatarPicker } from "./avatar-picker";
import { EnrollmentSteps } from "./enrollment-steps";
import { avatarLabels, errorLabels, roleLabels, stepLabels } from "./labels";
import { ProfileField } from "./profile-field";
import { RoleSelection } from "./role-selection";

const stepContent = { role: RoleSelection, profile: ProfileField, avatar: AvatarPicker } as const;

export function EnrollmentWizard() {
  const { t } = useTranslation();
  const { state, heading, form, advance, dispatch } = useEnrollmentContext();
  const ActiveStep = state.status === "editing" ? stepContent[state.step] : null;

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-4 pb-12 sm:p-8">
      <h1 className="text-3xl font-semibold">{t("enrollmentTitle")}</h1>
      <p>{t("enrollmentFixtureNotice")}</p>
      {state.status === "editing" ? (
        <>
          <EnrollmentSteps />
          <h2 id="enrollment-step" className="text-xl font-medium" tabIndex={-1} ref={heading}>{t(stepLabels[state.step])}</h2>
          <form aria-labelledby="enrollment-step" noValidate ref={form} onSubmit={advance} className="grid gap-4 rounded-2xl bg-base-200 p-4">
            {ActiveStep && <ActiveStep />}
            {state.error && <p id="enrollment-error" role="alert">{t(errorLabels[state.error])}</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="button" intent="outline" disabled={state.step === "role"} onClick={() => dispatch({ type: "back" })}>
                {t("enrollmentBack")}
              </Button>
              <Button type="submit">{t(state.step === "avatar" ? "enrollmentFinish" : "enrollmentNext")}</Button>
              <Button type="button" intent="ghost" onClick={() => dispatch({ type: "cancel" })}>{t("enrollmentCancel")}</Button>
            </div>
          </form>
        </>
      ) : (
        <>
          <h2 className="text-xl font-medium" tabIndex={-1} ref={heading}>
            {t(state.status === "done" ? "enrollmentComplete" : "enrollmentCancelled")}
          </h2>
          {state.status === "done" && (
            <div className="flex min-w-0 items-center gap-3 rounded-xl bg-base-200 p-3">
              <AvatarIllustration avatar={state.result.avatar} />
              <p className="min-w-0 break-words">
                {t("enrollmentPreview", {
                  name: state.result.displayName,
                  role: t(roleLabels[state.result.roleIntent]),
                  avatar: t(avatarLabels[state.result.avatar]),
                })}
              </p>
            </div>
          )}
          <Button type="button" className="self-start" onClick={() => dispatch({ type: "restart" })}>{t("enrollmentRestart")}</Button>
        </>
      )}
    </main>
  );
}
