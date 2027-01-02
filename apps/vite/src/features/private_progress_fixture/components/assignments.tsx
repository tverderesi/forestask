import { Button } from "@tverderesi/tessellate/button";
import { useState, type FormEvent } from "react";
import { assignmentDetailsSchema } from "../entities";
import { type FixtureLabels } from "../fixture-labels";
import { useFixtureProgress } from "../store";

type Draft = { id: string; version?: number; title: string; subject: string; due: string };

export function Assignments({ labels }: { labels: FixtureLabels }) {
  const { change, refresh, state, canEdit, create, edit, remove, undo, undoDelete } = useFixtureProgress();
  const [draft, setDraft] = useState<Draft>();
  const [confirm, setConfirm] = useState<{ id: string; version: number }>();
  if (state.status !== "ready") {
    const status = state.status;
    return (
      <section aria-live="polite">
        <p>{labels[status]}</p>
        {status === "stale" || status === "unavailable"
          ? <Button unstyled type="button" onClick={() => void refresh()}>{labels.refresh}</Button>
          : null}
      </section>
    );
  }
  const { assignments, xp, trees } = state.snapshot;
  const confirmation = confirm && assignments.some(item => item.id === confirm.id) ? confirm : undefined;
  const row = draft && assignments.find(item => item.id === draft.id);
  // Creation uses one draft ID even after an ambiguous result. A refreshed
  // visible row means that ID exists, so don't resubmit or invent a new one.
  const editor = canEdit && draft && !(draft.version === undefined && row) ? draft : undefined;
  const staleEditor = !!(editor && editor.version !== undefined && row?.version !== editor.version);
  const parsed = editor && assignmentDetailsSchema.safeParse({ title: editor.title, subject: editor.subject, due: editor.due || null });
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || !parsed || !parsed.success || staleEditor) return;
    const saved = editor.version === undefined ? await create(editor.id, parsed.data) : row && await edit(row, parsed.data);
    if (saved) setDraft(undefined);
  }
  const setField = (field: "title" | "subject" | "due", value: string) => setDraft(previous => previous ? { ...previous, [field]: value } : previous);
  function startCreate() {
    setConfirm(undefined);
    setDraft({ id: crypto.randomUUID(), title: "", subject: "", due: "" });
  }
  return (
    <section aria-labelledby="fixture-assignments">
      <h2 id="fixture-assignments">{labels.assignments}</h2>
      <p role="status">{labels.xp}: {xp} · {labels.trees}: {trees}</p>
      {canEdit && <div className="my-3 flex flex-wrap gap-2">
        <Button unstyled type="button" className="btn btn-sm" disabled={!!editor || !!confirmation} onClick={startCreate}>{labels.addAssignment}</Button>
        {undo && !assignments.some(item => item.id === undo.id) && <Button unstyled type="button" className="btn btn-sm" disabled={!!editor || !!confirmation} onClick={() => void undoDelete()}>{labels.undoDelete}</Button>}
      </div>}
      {editor && <form aria-label={editor.version === undefined ? labels.addAssignment : labels.editAssignment} onSubmit={save} className="grid gap-2 rounded-lg bg-base-200 p-3">
        <label className="grid gap-1">{labels.assignmentTitle}<input autoFocus className="input input-bordered" value={editor.title} maxLength={120} required onChange={e => setField("title", e.currentTarget.value)} /></label>
        <label className="grid gap-1">{labels.assignmentSubject}<input className="input input-bordered" value={editor.subject} maxLength={60} onChange={e => setField("subject", e.currentTarget.value)} /></label>
        <label className="grid gap-1">{labels.assignmentDue}<input className="input input-bordered" type="date" value={editor.due} onChange={e => setField("due", e.currentTarget.value)} /></label>
        {staleEditor && <p role="alert">{labels.editorStale}</p>}
        <div className="flex gap-2">
          <Button unstyled className="btn btn-sm" type="submit" disabled={!parsed || !parsed.success || staleEditor}>{labels.saveAssignment}</Button>
          <Button unstyled className="btn btn-sm" type="button" onClick={() => setDraft(undefined)}>{labels.cancelAssignment}</Button>
        </div>
      </form>}
      {assignments.length ? <ul>{assignments.map((assignment) =>
        <li key={assignment.id} className="my-2 rounded-lg border border-base-300 p-2">
          <p>{assignment.title}</p>
          {assignment.subject && <p>{labels.assignmentSubject}: {assignment.subject}</p>}
          {assignment.due && <p>{labels.assignmentDue}: {assignment.due}</p>}
          <div className="flex flex-wrap gap-2">
            <Button unstyled type="button" disabled={!!editor || !!confirmation} onClick={() => void change(assignment)}>
              {assignment.completedAt ? labels.reopen : labels.complete}
            </Button>
            {canEdit && <>
              <Button unstyled type="button" disabled={!!editor || !!confirmation} onClick={() => setDraft({ id: assignment.id, version: assignment.version, title: assignment.title, subject: assignment.subject, due: assignment.due ?? "" })}>{labels.editAssignment}</Button>
              <Button unstyled type="button" disabled={!!editor || !!confirmation} onClick={() => setConfirm({ id: assignment.id, version: assignment.version })}>{labels.deleteAssignment}</Button>
            </>}
          </div>
          {confirmation?.id === assignment.id && <div className="grid gap-2" role="group" aria-label={labels.confirmDelete}>
            <p>{confirmation.version === assignment.version ? labels.confirmDelete : labels.editorStale}</p>
            <Button unstyled type="button" disabled={confirmation.version !== assignment.version} onClick={() => { setConfirm(undefined); void remove(assignment); }}>{labels.confirmDelete}</Button>
            <Button unstyled type="button" onClick={() => setConfirm(undefined)}>{labels.cancelAssignment}</Button>
          </div>}
        </li>,
      )}</ul> : <p>{labels.empty}</p>}
    </section>
  );
}
