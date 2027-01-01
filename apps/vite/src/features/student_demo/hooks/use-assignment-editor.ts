import { useEffect, useRef, useState, type FormEvent } from "react";
import { activityTypes, assignmentDetailsSchema, formLimits, type TaskDetails } from "../entities/assignment";
import { groveProgressFor, treeCountFor, type AssignmentQuery, type Filter } from "../entities/assignment-view";
import { useAssignmentBrowser } from "./use-assignment-browser";
import { useAssignments } from "./use-assignments";

type EditorMode = "add" | "edit";
type Announcement = { message: "demoAdded" | "demoSaved" | "demoRestored" | "demoDeletedUndo"; title: string };

export function useAssignmentEditor() {
  const model = useAssignments();
  const browser = useAssignmentBrowser(model.tasks, model.today);
  const { filter } = browser;
  const { dispatch, lastDeleted } = model;
  const [focusRequest, setFocusRequest] = useState<{ id: string | null } | null>(null);
  const assignmentChecks = useRef(new Map<string, HTMLInputElement>());
  const [reward, setReward] = useState<{ trees: number } | null>(null);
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

  useEffect(() => {
    if (!focusRequest) return;
    const target = focusRequest.id ? assignmentChecks.current.get(focusRequest.id) : undefined;
    const element = target ?? assignmentsTitle.current;
    element?.focus({ preventScroll: true });
    element?.scrollIntoView?.({ block: "center" });
    setFocusRequest(null);
  }, [focusRequest]);

  const nextAssignment = model.deadlines.overdue[0] ?? model.deadlines.upcoming[0]
    ?? model.tasks.find((task) => !task.completed);

  function showAssignment(id: string) {
    if (!browser.revealAssignment(id, model.tasks, true)) return;
    setEditing(null);
    setFocusRequest({ id });
  }

  function showNextAssignment() {
    if (nextAssignment) showAssignment(nextAssignment.id);
  }

  function setFormError(mode: EditorMode, error: boolean) {
    setFormErrors((previous) => previous[mode] === error ? previous : { ...previous, [mode]: error });
  }

  function addTask(details: TaskDetails) {
    const task = { id: crypto.randomUUID(), ...details, xp: 100, completed: false };
    dispatch({ type: "add", task });
    setEditing(null);
    browser.revealAssignment(task.id, [...model.tasks, task], true);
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

  function changeQuery<K extends keyof AssignmentQuery>(key: K, value: AssignmentQuery[K]) {
    setEditing(null);
    browser.changeQuery(key, value);
  }

  function clearFilters() {
    setEditing(null);
    browser.clearFilters();
    assignmentsTitle.current?.focus();
  }

  function selectFilter(view: Filter) {
    changeQuery("status", view);
  }

  function selectPage(next: number) {
    setEditing(null);
    browser.selectPage(next);
  }

  function completeTask(id: string, completed: boolean) {
    const task = model.tasks.find((assignment) => assignment.id === id);
    if (!task || task.completed === completed) return;
    const addedTrees = completed ? treeCountFor(model.xp + task.xp) - model.trees : 0;
    setReward(addedTrees > 0 ? { trees: addedTrees } : null);
    dispatch({ type: "complete", id, completed });
    if ((filter === "Open" && completed) || (filter === "Completed" && !completed)) {
      if (editing === id) setEditing(null);
      const { page, shown } = browser.reconcilePage(model.tasks.filter((task) => task.id !== id));
      if (document.activeElement === assignmentChecks.current.get(id)) {
        const slot = browser.shown.findIndex((entry) => entry.id === id);
        const target = page < browser.page ? shown[shown.length - 1] : shown[Math.min(slot, shown.length - 1)];
        setFocusRequest({ id: target?.id ?? null });
      }
    }
  }

  function deleteTask(id: string, title: string) {
    setReward(null);
    if (editing === id) setEditing(null);
    dispatch({ type: "delete", id });
    browser.reconcilePage(model.tasks.filter((task) => task.id !== id));
    setAnnouncement({ message: "demoDeletedUndo", title });
  }

  function undoDelete() {
    if (!lastDeleted) return;
    setReward(null);
    const restored = [...model.tasks];
    restored.splice(lastDeleted.index, 0, lastDeleted.task);
    if (browser.revealAssignment(lastDeleted.task.id, restored, true)) setEditing(null);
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
      const editedTasks = model.tasks.map((task) => task.id === id ? { ...task, ...details.data } : task);
      browser.revealAssignment(id, editedTasks, true);
      dispatch({ type: "edit", id, details: details.data });
      closeEditor(id);
      setAnnouncement({ message: "demoSaved", title: details.data.title });
    }
    setFormError(mode, false);
  }

  return {
    assignmentsTitle, undoButton, editButtons, filter, filters: browser.filters, editing, announcement,
    formErrors, formLimits, activityTypes, selectFilter, closeEditor, toggleEditor,
    completeTask, deleteTask, undoDelete, dismissUndo, submitForm, setFormError,
    lastDeleted, shown: browser.shown, storageAvailable: model.storageAvailable,
    query: browser.query, subjects: browser.subjects, changeQuery, clearFilters,
    hasAssignments: model.tasks.length > 0,
    page: browser.page, pageCount: browser.pageCount, selectPage,
    assignmentChecks, nextAssignment, showAssignment, showNextAssignment, reward, groveProgress: groveProgressFor(model.xp),
    xp: model.xp, trees: model.trees, today: model.today, deadlines: model.deadlines,
  };
}
