import { useState, type FormEvent } from "react";
import { Button } from "@/ui/button";
import type { TaskDetails } from "./tasks";

export function AssignmentForm({
  existing,
  onSave,
  onCancel,
}: {
  existing?: TaskDetails;
  onSave: (details: TaskDetails) => void;
  onCancel?: () => void;
}) {
  const [error, setError] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get("title") ?? "").trim();
    if (!title) {
      setError(true);
      form.querySelector("input")?.focus();
      return;
    }
    onSave({
      title,
      subject: String(data.get("subject") ?? "").trim(),
      due: String(data.get("due") ?? ""),
    });
    setError(false);
    if (!existing) form.reset();
  }

  return (
    <form
      aria-label={existing ? "Edit assignment" : "Add an assignment"}
      onSubmit={submit}
      className="grid gap-3"
    >
      <label className="grid gap-1">
        Assignment name
        <input
          name="title"
          className="input input-bordered w-full"
          defaultValue={existing?.title}
          autoFocus={Boolean(existing)}
          required
          maxLength={120}
          aria-invalid={error || undefined}
          onChange={() => setError(false)}
        />
      </label>
      {error && <p role="alert" className="text-sm">Enter an assignment name.</p>}
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
        <label className="grid gap-1">
          Subject (optional)
          <input name="subject" className="input input-bordered w-full" defaultValue={existing?.subject} maxLength={60} />
        </label>
        <label className="grid gap-1">
          Deadline (optional)
          <input type="date" name="due" className="input input-bordered w-full min-w-0" defaultValue={existing?.due} />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{existing ? "Save changes" : "Add assignment"}</Button>
        {onCancel && <Button type="button" intent="outline" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}
