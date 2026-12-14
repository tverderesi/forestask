import { Select } from "@tverderesi/tessellate/select";
import { useTranslation } from "react-i18next";
import { Button } from "@/ui/button";
import { activityLabels } from "./activity-labels";
import type { Task } from "../entities/assignment";
import { useStudentDemo } from "../context";

export function AssignmentForm({ existing }: { existing?: Task }) {
  const { t } = useTranslation();
  const { formErrors, formLimits, activityTypes, submitForm, setFormError, closeEditor } = useStudentDemo();
  const mode = existing ? "edit" : "add";
  const error = formErrors[mode];

  return (
    <form
      aria-label={t(existing ? "demoEditForm" : "demoAddForm")}
      onSubmit={(event) => submitForm(event, mode, existing?.id)}
      className="grid gap-3"
    >
      <label className="grid gap-1">
        {t("demoName")}
        <input
          name="title"
          className="input input-bordered w-full"
          defaultValue={existing?.title}
          autoFocus={Boolean(existing)}
          required
          maxLength={formLimits.title}
          aria-invalid={error || undefined}
          onChange={() => setFormError(mode, false)}
        />
      </label>
      {error && <p role="alert" className="text-sm">{t("demoNameRequired")}</p>}
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
        <label className="grid gap-1">
          {t("demoSubject")}
          <input name="subject" className="input input-bordered w-full" defaultValue={existing?.subject} maxLength={formLimits.subject} />
        </label>
        <label className="grid gap-1">
          {t("demoDeadline")}
          <input type="date" name="due" className="input input-bordered w-full min-w-0" defaultValue={existing?.due} />
        </label>
      </div>
      <label className="grid gap-1">
        {t("demoActivity")}
        <Select name="activity" className="select select-bordered w-full" defaultValue={existing?.activity ?? ""}>
          <option value="">{t("demoActivityNone")}</option>
          {activityTypes.map((activity) => <option key={activity} value={activity}>{t(activityLabels[activity])}</option>)}
        </Select>
      </label>
      <label className="grid gap-1">
        {t("demoInstructionsOptional")}
        <textarea
          name="instructions"
          className="textarea textarea-bordered w-full"
          defaultValue={existing?.instructions}
          rows={3}
          maxLength={formLimits.instructions}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{t(existing ? "demoSave" : "demoAdd")}</Button>
        {existing && <Button type="button" intent="outline" onClick={() => closeEditor(existing.id)}>{t("demoCancel")}</Button>}
      </div>
    </form>
  );
}
