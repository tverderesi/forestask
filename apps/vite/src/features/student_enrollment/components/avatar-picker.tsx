import { Input } from "@tverderesi/tessellate/input";
import { useTranslation } from "react-i18next";
import { useEnrollmentContext } from "../context";
import { AvatarIllustration } from "./avatar-illustration";
import { avatarLabels } from "./labels";

export function AvatarPicker() {
  const { t } = useTranslation();
  const { state, dispatch, avatars } = useEnrollmentContext();
  if (state.status !== "editing") return null;
  return (
    <fieldset className="grid grid-cols-3 gap-2">
      <legend className="mb-3 font-medium">{t("enrollmentAvatarLegend")}</legend>
      {avatars.map((avatar) => (
        <label key={avatar} className="flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-xl border border-base-300 p-2 text-center">
          <AvatarIllustration avatar={avatar} />
          <span className="max-w-full break-words">{t(avatarLabels[avatar])}</span>
          <Input
            className="radio radio-primary"
            name="enrollment-avatar"
            type="radio"
            value={avatar}
            aria-label={t(avatarLabels[avatar])}
            checked={state.draft.avatar === avatar}
            aria-invalid={state.error === "avatar" || undefined}
            onChange={() => dispatch({ type: "choose-avatar", value: avatar })}
          />
        </label>
      ))}
    </fieldset>
  );
}
