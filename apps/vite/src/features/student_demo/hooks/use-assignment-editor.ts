import { useEffect, useRef, useState, type FormEvent } from "react";
import { activityTypes, assignmentDetailsSchema, formLimits, type TaskDetails } from "../entities/assignment";
import { filters, type Filter } from "../entities/assignment-view";
import { useAssignments } from "./use-assignments";

type EditorMode = "add" | "edit";
type Announcement = { message: "demoAdded" | "demoSaved" | "demoRestored" | "demoDeletedUndo"; title: string };

export function useAssignmentEditor() {
  const [filter, setFilter] = useState<Filter>("All");
  const model = useAssignments(filter);
  const { dispatch, lastDeleted } = model;
  const [editing, setEditing] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [formErrors, setFormErrors] = useState({ add: false, edit: false });
  const editButtons = useRef(new Map<string, HTMLButtonElement>());
  const undoButton = useRef<HTMLButtonElement>(null);
  const assignmentsTitle = useRef<HTMLHeadingElement>(null);
  const restoreFocus = useRef<string | null>(null);

  useEffect(() => {
    if (restoreFocus.current) {
      (editButtons.current.get(restoreFocus.current) ?? assignmentsTitle.current)?.focus();
      restoreFocus.current = null;
    }
  }, [lastDeleted, editing]);

  useEffect(() => {
    if (lastDeleted) undoButton.current?.focus();
  }, [lastDeleted]);

  function setFormError(mode: EditorMode, error: boolean) {
    setFormErrors((previous) => previous[mode] === error ? previous : { ...previous, [mode]: error });
  }

  function addTask(details: TaskDetails) {
    dispatch({
      type: "add",
      task: { id: crypto.randomUUID(), ...details, xp: 100, completed: false },
    });
    setFilter("All");
    setAnnouncement({ message: "demoAdded", title: details.title });
  }

  function closeEditor(id: string) {
    restoreFocus.current = id;
    setEditing(null);
  }

  function toggleEditor(id: string) {
    if (editing === id) closeEditor(id);
    else {
      setFormError("edit", false);
      setEditing(id);
    }
  }

  function selectFilter(view: Filter) {
    setEditing(null);
    setFilter(view);
  }

  function completeTask(id: string, completed: boolean) {
    dispatch({ type: "complete", id, completed });
    if (filter !== "All" && editing === id) setEditing(null);
  }

  function deleteTask(id: string, title: string) {
    if (editing === id) setEditing(null);
    dispatch({ type: "delete", id });
    setAnnouncement({ message: "demoDeletedUndo", title });
  }

  function undoDelete() {
    if (!lastDeleted) return;
    restoreFocus.current = lastDeleted.task.id;
    dispatch({ type: "undoDelete" });
    setAnnouncement({ message: "demoRestored", title: lastDeleted.task.title });
  }

  function dismissUndo() {
    dispatch({ type: "dismissUndo" });
    assignmentsTitle.current?.focus();
  }

  function submitForm(event: FormEvent<HTMLFormElement>, mode: EditorMode, id?: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const details = assignmentDetailsSchema.safeParse({
      title: data.get("title"),
      subject: data.get("subject"),
      due: data.get("due"),
      activity: data.get("activity"),
      instructions: data.get("instructions"),
    });
    if (!details.success) {
      setFormError(mode, true);
      form.querySelector("input")?.focus();
      return;
    }

    if (mode === "add") {
      addTask(details.data);
      form.reset();
    } else if (id && id === editing) {
      dispatch({ type: "edit", id, details: details.data });
      closeEditor(id);
      setAnnouncement({ message: "demoSaved", title: details.data.title });
    }
    setFormError(mode, false);
  }

  return {
    assignmentsTitle, undoButton, editButtons, filter, filters, editing, announcement,
    formErrors, formLimits, activityTypes, selectFilter, closeEditor, toggleEditor,
    completeTask, deleteTask, undoDelete, dismissUndo, submitForm, setFormError,
    lastDeleted, shown: model.shown, storageAvailable: model.storageAvailable,
    xp: model.xp, trees: model.trees, today: model.today, deadlines: model.deadlines,
  };
}
