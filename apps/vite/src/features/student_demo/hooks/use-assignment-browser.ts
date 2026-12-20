import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Task } from "../entities/assignment";
import { assignmentsPerPage, defaultAssignmentQuery, filters, paginateAssignments, selectAssignments, type AssignmentQuery } from "../entities/assignment-view";

export function useAssignmentBrowser(tasks: readonly Task[], today: string) {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? "en";
  const [query, setQuery] = useState(defaultAssignmentQuery);
  const [requestedPage, selectPage] = useState(1);
  const { matches, subjects } = selectAssignments(tasks, query, today, locale);
  const { page, pageCount, shown } = paginateAssignments(matches, requestedPage);

  return {
    query, filter: query.status, filters, page, pageCount, shown, subjects, selectPage,
    changeQuery<K extends keyof AssignmentQuery>(key: K, value: AssignmentQuery[K]) {
      selectPage(1);
      setQuery((previous) => ({ ...previous, [key]: value }));
    },
    clearFilters() {
      selectPage(1);
      setQuery((previous) => ({ ...defaultAssignmentQuery, sort: previous.sort }));
    },
    showNewAssignment() {
      setQuery(defaultAssignmentQuery);
      selectPage(Math.floor(tasks.length / assignmentsPerPage) + 1);
    },
    reconcilePage(nextTasks: readonly Task[]) {
      const next = selectAssignments(nextTasks, query, today, locale).matches;
      const reconciled = paginateAssignments(next, page);
      selectPage(reconciled.page);
      return reconciled;
    },
    revealAssignment(id: string, nextTasks: readonly Task[], clearFiltersIfHidden = false) {
      let next = selectAssignments(nextTasks, query, today, locale).matches;
      let index = next.findIndex((task) => task.id === id);
      if (index < 0 && clearFiltersIfHidden) {
        const resetQuery = { ...defaultAssignmentQuery, sort: query.sort };
        next = selectAssignments(nextTasks, resetQuery, today, locale).matches;
        index = next.findIndex((task) => task.id === id);
        if (index >= 0) setQuery(resetQuery);
      }
      if (index >= 0) selectPage(Math.floor(index / assignmentsPerPage) + 1);
      return index >= 0;
    },
  };
}
