import assert from "node:assert/strict";
import { test } from "node:test";
import { classroomUseCases } from "../application/classroom";
import { memoryClassroom } from "../infrastructure/memory-classroom";

const teacher = { accountId: "fictional-teacher" };
const student = { accountId: "fictional-student" };
const classmate = { accountId: "fictional-classmate" };
const otherTeacher = { accountId: "fictional-other-teacher" };
const main = "sample-class";
const other = "unrelated-class";
const assignmentId = "read-chapter";
const create = { action: "create", assignmentId, title: "Read chapter 2" } as const;
const publish = { action: "publish", assignmentId } as const;
const complete = { action: "complete", assignmentId } as const;

function fixture() {
  return classroomUseCases(memoryClassroom(new Map([
    [main, {
      memberships: [
        { ...teacher, role: "teacher" }, { ...student, role: "student" }, { ...classmate, role: "student" },
      ],
      assignments: [], audit: [],
    }],
    [other, { memberships: [{ ...otherTeacher, role: "teacher" }], assignments: [], audit: [] }],
  ])));
}

test("teacher drafts, publishes to enrolled students and sees the resulting completion", () => {
  const classroom = fixture();
  assert.equal(classroom.write(teacher, main, create), "created");
  assert.deepEqual(classroom.read(student, main), { role: "student", assignments: [] });
  assert.equal(classroom.write(student, main, complete), "unavailable");
  assert.equal(classroom.write(teacher, main, publish), "published");
  assert.equal(classroom.write(student, main, complete), "completed");
  assert.deepEqual(classroom.read(classmate, main), {
    role: "student", assignments: [{ id: assignmentId, title: create.title, completed: false }],
  });
  assert.deepEqual(classroom.read(teacher, main), {
    role: "teacher",
    assignments: [{ id: assignmentId, title: create.title, state: "published", enrolledCount: 2, completedCount: 1 }],
    audit: ["created", "published", "completed"].map((action) => ({ assignmentId, action })),
  });
});

test("role and class checks do not trust supplied role or reveal another class", () => {
  const classroom = fixture();
  const suppliedRole = { ...student, role: "teacher" };
  assert.equal(classroom.write(suppliedRole, main, create), "unavailable");
  assert.equal(classroom.write(otherTeacher, main, create), "unavailable");
  assert.equal(classroom.read(otherTeacher, main), null);
  assert.equal(classroom.read(otherTeacher, "missing-class"), null);
  assert.equal(classroom.read(student, other), null);
  assert.equal(classroom.write(teacher, main, complete), "unavailable");
});

test("retries return unchanged, conflicting creates preserve the original and audit is not duplicated", () => {
  const classroom = fixture();
  assert.equal(classroom.write(teacher, main, create), "created");
  assert.equal(classroom.write(teacher, main, create), "unchanged");
  assert.equal(classroom.write(teacher, main, { ...create, title: "Different title" }), "conflict");
  assert.equal(classroom.write(student, main, publish), "unavailable");
  assert.equal(classroom.write(teacher, main, publish), "published");
  assert.equal(classroom.write(teacher, main, publish), "unchanged");
  assert.equal(classroom.write(student, main, complete), "completed");
  assert.equal(classroom.write(student, main, complete), "unchanged");
  const result = classroom.read(teacher, main);
  assert.ok(result && result.role === "teacher");
  assert.equal(result.assignments[0].title, create.title);
  assert.equal(result.assignments[0].completedCount, 1);
  assert.equal(result.audit.length, 3);
});

test("assignment IDs and audit are scoped to the class", () => {
  const classroom = fixture();
  assert.equal(classroom.write(teacher, main, { ...create, title: " " }), "invalid");
  assert.equal(classroom.write(teacher, main, create), "created");
  assert.equal(classroom.write(otherTeacher, other, { ...create, title: "A different class" }), "created");
  assert.equal(classroom.write(teacher, main, publish), "published");
  assert.equal(classroom.write(student, main, complete), "completed");
  const isolated = classroom.read(otherTeacher, other);
  assert.ok(isolated && isolated.role === "teacher");
  assert.deepEqual(isolated.assignments, [{
    id: assignmentId, title: "A different class", state: "draft", enrolledCount: 0, completedCount: 0,
  }]);
  assert.deepEqual(isolated.audit, [{ assignmentId, action: "created" }]);
});
