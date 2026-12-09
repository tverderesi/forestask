# Forestask mobile study guide

**Status:** participant testing not started. Automated and browser checks do not
replace a session with students.

Use a phone and a clean browser profile. Open the [student demo](https://forestask-vite.vercel.app/demo), not the legacy sign-in site. Ask for fictional schoolwork only; don't collect names, grades,
account information, or other personal data. Follow the school's applicable
consent process before involving students.

Give these prompts without pointing out controls:

1. Add a made-up assignment due today and another due later this week.
2. Find what is due first. Change the second assignment's date.
3. Finish the first assignment. Explain what changed in the forest and why.
4. Put a tree where you’d rather have it. Now change your mind and put it back. What changed about your progress, if anything?
5. Remove that assignment, then get it back. What happened to your progress?
6. Reload the page. What would you expect to be saved on this phone versus a
   different phone?

Record whether each task was completed without help, what got in the way, and
any confusion about deadlines, deletion, the forest or browser-only storage.
Use anonymous summaries rather than capturing students' task contents.

## Approval before a real session

Ask Thomás: **“Do you want a mobile pilot with actual students, and who should
own participant recruitment and consent? I can keep doing synthetic QA until
that’s agreed.”** Set an agreed session owner and time window. If students
are minors, the applicable school and guardian approval process must be
confirmed before recruiting anyone. Do not contact participants or their
school from this checklist. Use the [public Vite demo](https://forestask-vite.vercel.app/demo)
with no account and fictional homework, and say that tasks stay in the test
browser. Do not record audio, video, names, screenshots, or task text by
default. Let participants skip any prompt and stop. Delete demo data by using
a disposable profile or closing the test session after it ends.

Score each prompt as **unassisted**, **assisted**, **not completed**, or
**skipped**. For each unassisted completion, note whether the participant could
explain where progress is saved and why the forest changed. Report only
aggregate counts and paraphrased, anonymous friction. Have the session owner
agree on retention and discard rough notes at the agreed time. Repeat any
blocking accessibility or comprehension issue after a fix; record real
participant testing as complete only after actual consented sessions.

## Synthetic QA rehearsal, not participant evidence

Record browser, viewport, commit/build, motion preference, and pass/fail for
the fictional add/edit/deadline, complete/grove, tree arrangement/undo,
assignment deletion/undo, and reload flow.
Use separate browser profiles to confirm that browser-local progress is not
shared. Check for horizontal scrolling and verify the reduced-motion tree
renders without animation. Keep a separate checklist run for synthetic QA so
it cannot be confused with participant scores.

The Vite 8 release already has a verified desktop and 360×800 browser smoke
covering the tree, assignment changes, undo and reload ([release PR #184](https://github.com/tverderesi/forestask/pull/184)).
That validates delivery, not whether students understand the experience.
Legacy records are a separate decision; see the
[legacy assignment migration runbook](legacy-assignment-migration.md).
