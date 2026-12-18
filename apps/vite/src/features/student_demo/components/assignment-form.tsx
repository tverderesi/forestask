import { Input } from "@tverderesi/tessellate/input";
import { useId } from "react";
import { Field } from "@tverderesi/tessellate/field";
import { Select } from "@tverderesi/tessellate/select";
import { Textarea } from "@tverderesi/tessellate/textarea";
import { useTranslation } from "react-i18next";
import { Button } from "@/ui/button";
import { activityLabels } from "./activity-labels";
import type { Task } from "../entities/assignment";
import { useStudentDemo } from "../context";

// Keep the original 4px gap within the label’s click target.
const fieldClassName = "grid [&>label]:pb-1";

export function AssignmentForm({ existing }: { existing?: Task }) {
  const { t } = useTranslation();
  const { formErrors, formLimits, activityTypes, submitForm, setFormError, closeEditor } = useStudentDemo();
  const mode = existing ? "edit" : "add";
  const error = formErrors[mode];
  const errorId = useId();

  return (
    <form
      aria-label={existing ? t("demoEditForm") : undefined}
      aria-labelledby={existing ? undefined : "demo-add-assignment"}
      onSubmit={(event) => submitForm(event, mode, existing?.id)}
      className="grid gap-3"
    >
      {!existing && (
        <h3 id="demo-add-assignment" tabIndex={-1} className="scroll-mt-24 text-lg font-semibold">
          {t("demoAddForm")}
        </h3>
      )}
      <Field
        className={fieldClassName}
        label={t("demoName")}
        invalid={error}
        describedBy={error ? errorId : undefined}
        renderControl={(control) => (
          <Input
            {...control}
            name="title"
            className="input input-bordered w-full"
            defaultValue={existing?.title}
            autoFocus={Boolean(existing)}
            required
            maxLength={formLimits.title}
            onChange={() => setFormError(mode, false)}
          />
        )}
      />
      {error && <p id={errorId} role="alert" className="text-sm">{t("demoNameRequired")}</p>}
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
        <Field
          className={fieldClassName}
          label={t("demoSubject")}
          renderControl={(control) => (
            <Input {...control} name="subject" className="input input-bordered w-full" defaultValue={existing?.subject} maxLength={formLimits.subject} />
          )}
        />
        <Field
          className={fieldClassName}
          label={t("demoDeadline")}
          renderControl={(control) => (
            <Input {...control} type="date" name="due" className="input input-bordered w-full min-w-0" defaultValue={existing?.due} />
          )}
        />
      </div>
      <Field
        className={fieldClassName}
        label={t("demoActivity")}
        renderControl={(control) => (
          <Select {...control} name="activity" className="select select-bordered w-full" defaultValue={existing?.activity ?? ""}>
            <option value="">{t("demoActivityNone")}</option>
            {activityTypes.map((activity) => <option key={activity} value={activity}>{t(activityLabels[activity])}</option>)}
          </Select>
        )}
      />
      <Field
        className={fieldClassName}
        label={t("demoInstructionsOptional")}
        renderControl={(control) => (
          <Textarea
            {...control}
            name="instructions"
            className="textarea textarea-bordered w-full"
            defaultValue={existing?.instructions}
            rows={3}
            maxLength={formLimits.instructions}
          />
        )}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{t(existing ? "demoSave" : "demoAdd")}</Button>
        {existing && <Button type="button" intent="outline" onClick={() => closeEditor(existing.id)}>{t("demoCancel")}</Button>}
      </div>
    </form>
  );
}
