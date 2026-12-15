import { describe, expect, it } from "vitest";
import {
  addStudent,
  buildAttendanceDetailReport,
  createClass,
  clearStudentActionIcon,
  createStudentAction,
  deleteAttendanceRecords,
  deleteStudentAction,
  deleteStudents,
  enrollStudents,
  getClassById,
  formatStudentName,
  getAttendanceReport,
  getAttendanceReportById,
  getAttendanceSheet,
  getStudentActionById,
  getStudentActionIcon,
  listClasses,
  listRecordDatesForClass,
  listSessionsForClass,
  listStudentActions,
  listStudentsInClass,
  removeStudentFromClass,
  saveAttendance,
  setStudentActionActive,
  setStudentActionIcon,
  updateClass,
  updateStudent,
  updateStudentAction,
} from "./attendance";
import { arrangeAttendanceDetailReport } from "./detail-view";
import type { AttendanceRepository } from "./ports";
import { MAX_ATTENDANCE_ACTION_ICON_BYTES } from "./schema";
import type {
  ClassWriteData,
  SaveAttendanceData,
  StudentActionWriteData,
  StudentWriteData,
} from "./schema";
import type { AttendanceClass, AttendanceRecord, Student, StudentAction } from "./types";

// Hand-written in-memory fake — no mocking framework, reusable across tests.
function fakeRepo(): AttendanceRepository {
  const students = new Map<number, Student>();
  const classes = new Map<number, AttendanceClass>();
  // classId -> the ids enrolled, insertion-ordered.
  const enrollments = new Map<number, Set<number>>();
  // Every saved register, insertion-ordered. At most one per class+date, which
  // `saveAttendance` below upholds the way the unique index does.
  const records: AttendanceRecord[] = [];
  const studentActions = new Map<number, StudentAction>();
  // The blob store, kept beside the catalog exactly as the real schema keeps it
  // in columns the normal reads never select.
  const actionIcons = new Map<number, { data: Buffer; mimeType: string }>();

  let nextStudentId = 1;
  let nextClassId = 1;
  let nextRecordId = 1;
  let nextActionId = 1;
  // Counts writes rather than records, so an update still advances the clock.
  let writeCount = 0;

  const rosterOrder = (a: Student, b: Student) =>
    a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName) || a.id - b.id;

  return {
    listStudents() {
      return [...students.values()].sort(rosterOrder);
    },
    getStudentById(id) {
      return students.get(id);
    },
    createStudent(input: StudentWriteData) {
      const student: Student = {
        id: nextStudentId++,
        ...input,
        createdAt: "2026-08-16T09:00:00Z",
        updatedAt: "2026-08-16T09:00:00Z",
      };
      students.set(student.id, student);
      return student;
    },
    updateStudent(id, input: StudentWriteData) {
      const existing = students.get(id)!;
      const updated = { ...existing, ...input, updatedAt: "2026-08-16T10:00:00Z" };
      students.set(id, updated);
      return updated;
    },
    deleteStudent(id) {
      students.delete(id);
      for (const enrolled of enrollments.values()) enrolled.delete(id);
    },
    deleteStudents(ids) {
      let deleted = 0;
      for (const id of ids) {
        // Counts rows actually removed, matching the real repository: a stale
        // id contributes nothing to the total.
        if (students.delete(id)) deleted++;
        for (const enrolled of enrollments.values()) enrolled.delete(id);
      }
      return deleted;
    },

    listClasses() {
      return [...classes.values()]
        .map((item) => ({ ...item, enrolledCount: enrollments.get(item.id)?.size ?? 0 }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    getClassById(id) {
      const found = classes.get(id);
      return found && { ...found, enrolledCount: enrollments.get(id)?.size ?? 0 };
    },
    getClassByName(name) {
      const found = [...classes.values()].find(
        (item) => item.name.toLowerCase() === name.toLowerCase(),
      );
      return found && { ...found, enrolledCount: enrollments.get(found.id)?.size ?? 0 };
    },
    createClass(input: ClassWriteData) {
      const created: AttendanceClass = {
        id: nextClassId++,
        ...input,
        enrolledCount: 0,
        createdAt: "2026-08-16T09:00:00Z",
        updatedAt: "2026-08-16T09:00:00Z",
      };
      classes.set(created.id, created);
      enrollments.set(created.id, new Set());
      return created;
    },
    updateClass(id, input: ClassWriteData) {
      const existing = classes.get(id)!;
      const updated = { ...existing, ...input, updatedAt: "2026-08-16T10:00:00Z" };
      classes.set(id, updated);
      return { ...updated, enrolledCount: enrollments.get(id)?.size ?? 0 };
    },
    deleteClass(id) {
      classes.delete(id);
      enrollments.delete(id);
    },

    listStudentsInClass(classId) {
      const enrolled = enrollments.get(classId) ?? new Set<number>();
      return [...enrolled]
        .map((studentId) => students.get(studentId))
        .filter((student): student is Student => Boolean(student))
        .sort(rosterOrder);
    },
    listClassesForStudent(studentId) {
      return [...classes.values()]
        .filter((entry) => enrollments.get(entry.id)?.has(studentId) ?? false)
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    enrollStudents(classId, studentIds) {
      const enrolled = enrollments.get(classId) ?? new Set<number>();
      let added = 0;
      for (const studentId of studentIds) {
        if (!enrolled.has(studentId)) {
          enrolled.add(studentId);
          added++;
        }
      }
      enrollments.set(classId, enrolled);
      return added;
    },
    removeStudentFromClass(classId, studentId) {
      enrollments.get(classId)?.delete(studentId);
    },

    listStudentActions(includeRetired) {
      return [...studentActions.values()]
        .filter((action) => includeRetired || action.isActive)
        .sort(
          (a, b) => a.sequence - b.sequence || a.name.localeCompare(b.name) || a.id - b.id,
        );
    },
    getStudentActionById(id) {
      return studentActions.get(id);
    },
    getStudentActionByCode(code) {
      // Case-insensitive, matching the real repository's NOCASE index.
      return [...studentActions.values()].find(
        (action) => action.code.toLowerCase() === code.toLowerCase(),
      );
    },
    createStudentAction(input: StudentActionWriteData) {
      const created: StudentAction = {
        id: nextActionId++,
        ...input,
        createdAt: "2026-08-16T09:00:00Z",
        updatedAt: "2026-08-16T09:00:00Z",
      };
      studentActions.set(created.id, created);
      return created;
    },
    updateStudentAction(id, input: StudentActionWriteData) {
      const existing = studentActions.get(id)!;
      const updated = { ...existing, ...input, updatedAt: "2026-08-16T10:00:00Z" };
      studentActions.set(id, updated);
      return updated;
    },
    countRecordedUsesOfAction(id) {
      return records
        .flatMap((record) => record.entries)
        .flatMap((entry) => entry.actions)
        .filter((action) => action.actionId === id).length;
    },
    deleteStudentAction(id) {
      studentActions.delete(id);
    },
    getStudentActionIcon(id) {
      return actionIcons.get(id);
    },
    setStudentActionIcon(id, icon) {
      const action = studentActions.get(id);
      if (icon) {
        actionIcons.set(id, icon);
        if (action) studentActions.set(id, { ...action, iconMimeType: icon.mimeType });
      } else {
        actionIcons.delete(id);
        if (action) studentActions.set(id, { ...action, iconMimeType: undefined });
      }
    },

    getAttendanceRecordById(recordId) {
      return records.find((record) => record.id === recordId);
    },
    listAttendanceRecords(classId, attendanceDate) {
      // Newest first, matching the real repository's ORDER BY.
      return records
        .filter(
          (record) => record.classId === classId && record.attendanceDate === attendanceDate,
        )
        .sort((a, b) => b.id - a.id);
    },
    findAttendanceRecordForDate(classId, attendanceDate) {
      return records.find(
        (record) => record.classId === classId && record.attendanceDate === attendanceDate,
      );
    },
    saveAttendance(input: SaveAttendanceData, className, studentNames, actionsById) {
      // A distinct minute per write, so a label change is observable when a
      // register is updated.
      const minute = String(30 + writeCount++).padStart(2, "0");
      const recordedAt = `2026-08-16T14:${minute}:00Z`;

      // Upsert, mirroring the real repository: one register per class per day, so
      // saving a day again updates that record and keeps its id (migration 0092).
      const existingIndex = records.findIndex(
        (record) =>
          record.classId === input.classId && record.attendanceDate === input.attendanceDate,
      );

      const record: AttendanceRecord = {
        id: existingIndex >= 0 ? records[existingIndex].id : nextRecordId++,
        classId: input.classId,
        className,
        attendanceDate: input.attendanceDate,
        recordedAt,
        // Local HH:MM in the real repository. The fixture's instants are UTC-noon
        // so the minute -- the part these tests assert on -- is offset-independent.
        sessionLabel: recordedAt.slice(11, 16),
        recordedByUserId: input.recordedByUserId,
        entries: input.entries.map((entry) => ({
          studentId: entry.studentId,
          studentName: studentNames.get(entry.studentId) ?? `Student ${entry.studentId}`,
          status: entry.status,
          // Code and name captured from the catalog at save time, the way the
          // real repository stores them on the row.
          actions: entry.actionIds.flatMap((actionId) => {
            const action = actionsById.get(actionId);
            return action ? [{ actionId: action.id, code: action.code, name: action.name }] : [];
          }),
        })),
      };

      // Replaces the entries wholesale rather than merging, which is what the real
      // repository's DELETE-then-INSERT does.
      if (existingIndex >= 0) records[existingIndex] = record;
      else records.push(record);

      return record;
    },
    deleteAttendanceRecords(recordIds) {
      // Splices rather than rebuilding the array, so the surrounding closure's
      // `records` reference stays the one every other method reads. Counts only
      // ids actually present, exactly as the real `changes` does.
      let deleted = 0;
      for (const id of recordIds) {
        const index = records.findIndex((record) => record.id === id);
        if (index < 0) continue;
        records.splice(index, 1);
        deleted += 1;
      }
      return deleted;
    },
    listSessionsForClass(classId) {
      return records
        .filter((record) => record.classId === classId)
        .sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate) || b.id - a.id)
        .map((record) => ({
          recordId: record.id,
          attendanceDate: record.attendanceDate,
          sessionLabel: record.sessionLabel,
          presentCount: record.entries.filter((e) => e.status === "present").length,
          absentCount: record.entries.filter((e) => e.status === "absent").length,
        }));
    },
    listAttendanceRecordsForClass(classId) {
      // Oldest first, matching the SQL repository — the detail report relies on
      // that order to let the last session of a day win.
      return records
        .filter((record) => record.classId === classId)
        .sort((a, b) => a.attendanceDate.localeCompare(b.attendanceDate) || a.id - b.id);
    },
  };
}

/** The two actions the migration seeds, for the tests that need a catalog. */
function seedActions(repo: AttendanceRepository) {
  const late = createStudentAction(repo, {
    name: "Late",
    code: "L",
    description: "Being late to class.",
    icon: "turtle",
    sequence: 1,
  });
  const extraCredit = createStudentAction(repo, {
    name: "Extra Credit",
    code: "EC",
    icon: "dollar-plus",
    sequence: 2,
  });
  return { late, extraCredit };
}

/** A repo with one class and three students already enrolled. */
function seededRepo() {
  const repo = fakeRepo();
  const mathClass = createClass(repo, { name: "Math 101", classWeekday: 1 });
  const ava = addStudent(repo, { firstName: "Ava", lastName: "Chen" });
  const ben = addStudent(repo, { firstName: "Ben", lastName: "Ortiz" });
  const chi = addStudent(repo, { firstName: "Chi", lastName: "Nguyen" });
  enrollStudents(repo, { classId: mathClass.id, studentIds: [ava.id, ben.id, chi.id] });
  return { repo, mathClass, ava, ben, chi };
}

describe("formatStudentName", () => {
  it("joins the first and last name", () => {
    const repo = fakeRepo();
    const student = addStudent(repo, { firstName: "Ava", lastName: "Chen" });
    expect(formatStudentName(student)).toBe("Ava Chen");
  });

  it("puts the last name first when asked", () => {
    const repo = fakeRepo();
    const student = addStudent(repo, { firstName: "Ava", lastName: "Chen" });
    expect(formatStudentName(student, true)).toBe("Chen, Ava");
  });

  // Built by hand rather than through addStudent, which requires both names.
  // The guard is for a Student that reached the formatter some other way — an
  // older row, or an import that predates the current schema.
  it("omits the comma when one of the names is missing", () => {
    const student: Student = {
      id: 1,
      firstName: "Ava",
      lastName: "",
      studentIdentifier: "",
      email: "",
      note: "",
      createdAt: "2026-08-15T09:00:00.000Z",
      updatedAt: "2026-08-15T09:00:00.000Z",
    };
    expect(formatStudentName(student, true)).toBe("Ava");
  });
});

describe("addStudent", () => {
  it("creates a student with the optional fields defaulted to blank", () => {
    const repo = fakeRepo();
    const student = addStudent(repo, { firstName: "Ava", lastName: "Chen" });

    expect(student.firstName).toBe("Ava");
    expect(student.studentIdentifier).toBe("");
    expect(student.email).toBe("");
    expect(student.note).toBe("");
  });

  it("keeps the optional fields when supplied", () => {
    const repo = fakeRepo();
    const student = addStudent(repo, {
      firstName: "Ava",
      lastName: "Chen",
      studentIdentifier: "S-1001",
      email: "ava@example.edu",
      note: "Front row",
    });

    expect(student.studentIdentifier).toBe("S-1001");
    expect(student.email).toBe("ava@example.edu");
  });

  it("rejects a blank name", () => {
    const repo = fakeRepo();
    expect(() => addStudent(repo, { firstName: "  ", lastName: "Chen" })).toThrow();
  });

  it("rejects a malformed email but allows a blank one", () => {
    const repo = fakeRepo();
    expect(() =>
      addStudent(repo, { firstName: "Ava", lastName: "Chen", email: "not-an-email" }),
    ).toThrow(/valid email/i);
    expect(() => addStudent(repo, { firstName: "Ben", lastName: "Ortiz", email: "" })).not.toThrow();
  });
});

describe("updateStudent", () => {
  it("rejects an unknown student", () => {
    const repo = fakeRepo();
    expect(() => updateStudent(repo, 99, { firstName: "Ghost", lastName: "User" })).toThrow(
      /No student with the id 99/,
    );
  });
});

describe("deleteStudents", () => {
  it("deletes a whole selection and reports how many went", () => {
    const { repo, ava, ben, chi } = seededRepo();

    expect(deleteStudents(repo, [ava.id, chi.id])).toBe(2);
    expect(repo.listStudents().map((student: Student) => student.id)).toEqual([ben.id]);
  });

  it("clears the deleted students' enrollments", () => {
    const { repo, mathClass, ava, ben, chi } = seededRepo();

    deleteStudents(repo, [ava.id, chi.id]);
    expect(listStudentsInClass(repo, mathClass.id).map((student) => student.id)).toEqual([
      ben.id,
    ]);
  });

  it("counts each student once when an id is listed twice", () => {
    const { repo, ava } = seededRepo();
    expect(deleteStudents(repo, [ava.id, ava.id])).toBe(1);
  });

  /**
   * The reason this isn't a loop over `deleteStudent`, which throws on a missing
   * id: a selection can go stale between rendering the grid and pressing Delete,
   * and that must not cost the rest of the batch.
   */
  it("ignores an id that no longer exists rather than failing the batch", () => {
    const { repo, ava } = seededRepo();

    expect(deleteStudents(repo, [ava.id, 9999])).toBe(1);
    expect(repo.getStudentById(ava.id)).toBeUndefined();
  });

  it("rejects an empty selection", () => {
    expect(() => deleteStudents(fakeRepo(), [])).toThrow(/at least one student/i);
  });

  it("rejects a non-positive id rather than passing it to the database", () => {
    expect(() => deleteStudents(fakeRepo(), [0])).toThrow();
    expect(() => deleteStudents(fakeRepo(), [-3])).toThrow();
  });
});

describe("createClass", () => {
  it("creates a class with no students", () => {
    const repo = fakeRepo();
    const created = createClass(repo, { name: "Math 101", description: "Period 1", classWeekday: 1 });

    expect(created.name).toBe("Math 101");
    expect(created.enrolledCount).toBe(0);
    expect(listClasses(repo)).toHaveLength(1);
  });

  it("rejects a duplicate name, case-insensitively", () => {
    const repo = fakeRepo();
    createClass(repo, { name: "Math 101", classWeekday: 1 });

    expect(() => createClass(repo, { name: "math 101", classWeekday: 1 })).toThrow(/already exists/);
  });

  it("rejects a blank name", () => {
    const repo = fakeRepo();
    expect(() => createClass(repo, { name: "   ", classWeekday: 1 })).toThrow();
  });

  it("stores the weekday the class meets on", () => {
    const repo = fakeRepo();
    const created = createClass(repo, { name: "Art 300", classWeekday: 4 });

    expect(created.classWeekday).toBe(4);
    expect(getClassById(repo, created.id)?.classWeekday).toBe(4);
  });

  it("accepts a weekday arriving as a string, as a form or the CLI sends it", () => {
    const repo = fakeRepo();
    expect(createClass(repo, { name: "Art 300", classWeekday: "4" }).classWeekday).toBe(4);
  });

  it("rejects a missing weekday", () => {
    const repo = fakeRepo();
    // @ts-expect-error -- the point of the test: the field is required, and an
    // adapter that forgets it must fail at the boundary rather than store a 0.
    expect(() => createClass(repo, { name: "Art 300" })).toThrow();
  });

  it("rejects a weekend, and anything outside Monday-to-Friday", () => {
    const repo = fakeRepo();

    // 0 is the stored "unset" marker and 6 is Saturday. Neither is choosable:
    // this is a school timetable, and a class the home screen can't recognise as
    // today's is what the field exists to prevent.
    expect(() => createClass(repo, { name: "Sat", classWeekday: 6 })).toThrow(/Monday/);
    expect(() => createClass(repo, { name: "Sun", classWeekday: 0 })).toThrow(/Monday/);
    expect(() => createClass(repo, { name: "Nope", classWeekday: 9 })).toThrow(/Monday/);
  });
});

describe("updateClass", () => {
  it("allows a class to keep its own name", () => {
    const repo = fakeRepo();
    const created = createClass(repo, { name: "Math 101", classWeekday: 1 });

    const updated = updateClass(repo, created.id, { name: "Math 101", description: "Period 2", classWeekday: 1 });
    expect(updated.description).toBe("Period 2");
  });

  it("changes which weekday the class meets on", () => {
    const repo = fakeRepo();
    const created = createClass(repo, { name: "Math 101", classWeekday: 1 });

    // Moving a class off Monday immediately changes which register the home
    // screen opens on that day — the whole point of storing it.
    const updated = updateClass(repo, created.id, { name: "Math 101", classWeekday: 3 });
    expect(updated.classWeekday).toBe(3);
  });

  it("rejects moving a class to the weekend", () => {
    const repo = fakeRepo();
    const created = createClass(repo, { name: "Math 101", classWeekday: 1 });

    expect(() =>
      updateClass(repo, created.id, { name: "Math 101", classWeekday: 6 }),
    ).toThrow(/Monday/);
  });

  it("rejects renaming onto another class's name", () => {
    const repo = fakeRepo();
    createClass(repo, { name: "Math 101", classWeekday: 1 });
    const science = createClass(repo, { name: "Science 202", classWeekday: 2 });

    expect(() => updateClass(repo, science.id, { name: "Math 101", classWeekday: 2 })).toThrow(/already exists/);
  });
});

describe("enrollStudents", () => {
  it("adds students to a class", () => {
    const repo = fakeRepo();
    const mathClass = createClass(repo, { name: "Math 101", classWeekday: 1 });
    const ava = addStudent(repo, { firstName: "Ava", lastName: "Chen" });
    const ben = addStudent(repo, { firstName: "Ben", lastName: "Ortiz" });

    const result = enrollStudents(repo, { classId: mathClass.id, studentIds: [ava.id, ben.id] });

    expect(result).toEqual({ addedCount: 2, skippedCount: 0 });
    expect(listStudentsInClass(repo, mathClass.id)).toHaveLength(2);
  });

  it("skips a student already enrolled rather than failing", () => {
    const { repo, mathClass, ava } = seededRepo();
    const dan = addStudent(repo, { firstName: "Dan", lastName: "Ruiz" });

    const result = enrollStudents(repo, { classId: mathClass.id, studentIds: [ava.id, dan.id] });

    expect(result).toEqual({ addedCount: 1, skippedCount: 1 });
    expect(listStudentsInClass(repo, mathClass.id)).toHaveLength(4);
  });

  it("counts a repeated id in one request once", () => {
    const repo = fakeRepo();
    const mathClass = createClass(repo, { name: "Math 101", classWeekday: 1 });
    const ava = addStudent(repo, { firstName: "Ava", lastName: "Chen" });

    const result = enrollStudents(repo, {
      classId: mathClass.id,
      studentIds: [ava.id, ava.id, ava.id],
    });

    expect(result).toEqual({ addedCount: 1, skippedCount: 0 });
  });

  it("lets a student belong to more than one class", () => {
    const { repo, ava } = seededRepo();
    const science = createClass(repo, { name: "Science 202", classWeekday: 2 });

    enrollStudents(repo, { classId: science.id, studentIds: [ava.id] });

    expect(listStudentsInClass(repo, science.id)).toHaveLength(1);
    expect(listClasses(repo).find((item) => item.name === "Math 101")?.enrolledCount).toBe(3);
  });

  it("rejects an unknown class", () => {
    const repo = fakeRepo();
    const ava = addStudent(repo, { firstName: "Ava", lastName: "Chen" });

    expect(() => enrollStudents(repo, { classId: 99, studentIds: [ava.id] })).toThrow(
      /No class with the id 99/,
    );
  });

  it("rejects an unknown student", () => {
    const repo = fakeRepo();
    const mathClass = createClass(repo, { name: "Math 101", classWeekday: 1 });

    expect(() => enrollStudents(repo, { classId: mathClass.id, studentIds: [99] })).toThrow(
      /No student with the id 99/,
    );
  });

  it("rejects an empty selection", () => {
    const repo = fakeRepo();
    const mathClass = createClass(repo, { name: "Math 101", classWeekday: 1 });

    expect(() => enrollStudents(repo, { classId: mathClass.id, studentIds: [] })).toThrow();
  });
});

describe("getAttendanceSheet", () => {
  it("returns the enrolled students and no register for a fresh day", () => {
    const { repo, mathClass } = seededRepo();

    const sheet = getAttendanceSheet(repo, mathClass.id, "2026-08-16");

    expect(sheet.className).toBe("Math 101");
    expect(sheet.students).toHaveLength(3);
    expect(sheet.session).toBeUndefined();
  });

  it("returns the day's register once attendance has been taken", () => {
    const { repo, mathClass, ava, ben, chi } = seededRepo();
    saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
      recordedByUserId: 1,
      entries: [
        { studentId: ava.id, status: "present" },
        { studentId: ben.id, status: "absent" },
        { studentId: chi.id, status: "present" },
      ],
    });

    const sheet = getAttendanceSheet(repo, mathClass.id, "2026-08-16");
    expect(sheet.session?.entries).toHaveLength(3);
  });

  it("carries the saved marks back, so re-opening a day is an edit", () => {
    // The behaviour the screen depends on: what was saved is what comes back, so
    // seeding the register from `session` shows the teacher their own marks.
    const { repo, mathClass, ava, ben, chi } = seededRepo();
    saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
      recordedByUserId: 1,
      entries: [
        { studentId: ava.id, status: "present" },
        { studentId: ben.id, status: "absent" },
        { studentId: chi.id, status: "present" },
      ],
    });

    const sheet = getAttendanceSheet(repo, mathClass.id, "2026-08-16");
    const present = sheet.session?.entries
      .filter((entry) => entry.status === "present")
      .map((entry) => entry.studentId);

    expect(present).toEqual([ava.id, chi.id]);
  });

  it("keeps one register when a day is saved repeatedly", () => {
    const { repo, mathClass, ava, ben, chi } = seededRepo();
    const everyone = [ava, ben, chi];

    for (let index = 0; index < 3; index += 1) {
      saveAttendance(repo, {
        classId: mathClass.id,
        attendanceDate: "2026-08-16",
        recordedByUserId: 1,
        entries: everyone.map((student) => ({
          studentId: student.id,
          status: "present" as const,
        })),
      });
    }

    const sheet = getAttendanceSheet(repo, mathClass.id, "2026-08-16");
    expect(sheet.session).toBeDefined();
    // One register, and the date is listed once rather than three times.
    expect(listRecordDatesForClass(repo, mathClass.id)).toEqual(["2026-08-16"]);
  });

  it("keeps the register of another date untouched", () => {
    const { repo, mathClass, ava } = seededRepo();

    for (const date of ["2026-08-16", "2026-08-17"]) {
      saveAttendance(repo, {
        classId: mathClass.id,
        attendanceDate: date,
        recordedByUserId: 1,
        entries: [{ studentId: ava.id, status: "present" }],
      });
    }

    expect(getAttendanceSheet(repo, mathClass.id, "2026-08-16").session).toBeDefined();
    expect(getAttendanceSheet(repo, mathClass.id, "2026-08-17").session).toBeDefined();
    expect(listRecordDatesForClass(repo, mathClass.id)).toHaveLength(2);
  });

  it("rejects an unknown class", () => {
    const repo = fakeRepo();
    expect(() => getAttendanceSheet(repo, 99, "2026-08-16")).toThrow(/No class with the id 99/);
  });
});

describe("saveAttendance", () => {
  it("saves a status for every student and stamps the class name", () => {
    const { repo, mathClass, ava, ben, chi } = seededRepo();

    const record = saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
      recordedByUserId: 7,
      entries: [
        { studentId: ava.id, status: "present" },
        { studentId: ben.id, status: "absent" },
        { studentId: chi.id, status: "present" },
      ],
    });

    expect(record.className).toBe("Math 101");
    expect(record.recordedByUserId).toBe(7);
    expect(record.entries).toHaveLength(3);
    expect(record.entries.find((entry) => entry.studentId === ava.id)?.studentName).toBe("Ava Chen");
  });

  it("updates the day's register in place instead of adding a second one", () => {
    const { repo, mathClass, ava, ben, chi } = seededRepo();
    const everyone = [ava, ben, chi];

    const first = saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
      recordedByUserId: 1,
      entries: everyone.map((student) => ({ studentId: student.id, status: "absent" as const })),
    });

    const corrected = saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
      recordedByUserId: 1,
      entries: everyone.map((student) => ({ studentId: student.id, status: "present" as const })),
    });

    // Same record, corrected -- not a second one alongside the first.
    expect(corrected.id).toBe(first.id);
    expect(listSessionsForClass(repo, mathClass.id)).toHaveLength(1);
    expect(listRecordDatesForClass(repo, mathClass.id)).toEqual(["2026-08-16"]);

    // And the correction is what the register now reads, with no trace of the
    // superseded save.
    const report = getAttendanceReportById(repo, first.id);
    expect(report?.presentCount).toBe(3);
    expect(report?.absentCount).toBe(0);
  });

  it("drops a mark that the edit removed", () => {
    // The un-tick case: a payload is the whole truth about the day, so someone
    // saved present and then left out must come back absent rather than keeping
    // their earlier mark.
    const { repo, mathClass, ava, ben, chi } = seededRepo();

    saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
      recordedByUserId: 1,
      entries: [
        { studentId: ava.id, status: "present" },
        { studentId: ben.id, status: "present" },
        { studentId: chi.id, status: "present" },
      ],
    });

    saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
      recordedByUserId: 1,
      entries: [
        { studentId: ava.id, status: "present" },
        { studentId: ben.id, status: "absent" },
        { studentId: chi.id, status: "present" },
      ],
    });

    const sheet = getAttendanceSheet(repo, mathClass.id, "2026-08-16");
    const benEntry = sheet.session?.entries.find((entry) => entry.studentId === ben.id);
    expect(benEntry?.status).toBe("absent");
  });

  it("re-labels the register with the time of the latest save", () => {
    const { repo, mathClass, ava, ben, chi } = seededRepo();
    const everyone = [ava, ben, chi];

    const first = saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
      recordedByUserId: 1,
      entries: everyone.map((student) => ({ studentId: student.id, status: "present" as const })),
    });
    const second = saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
      recordedByUserId: 1,
      entries: everyone.map((student) => ({ studentId: student.id, status: "present" as const })),
    });

    expect(first.sessionLabel).toMatch(/^\d{2}:\d{2}$/);
    // Same record, later label: it says when the day was last touched.
    expect(second.id).toBe(first.id);
    expect(second.sessionLabel).not.toBe(first.sessionLabel);
  });

  it("reports the day's register when asked by date alone", () => {
    const { repo, mathClass, ava, ben, chi } = seededRepo();
    const everyone = [ava, ben, chi];

    saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
      recordedByUserId: 1,
      entries: everyone.map((student) => ({ studentId: student.id, status: "absent" as const })),
    });
    saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
      recordedByUserId: 1,
      entries: everyone.map((student) => ({ studentId: student.id, status: "present" as const })),
    });

    // A date identifies one register, and it reads as the latest save left it.
    const report = getAttendanceReport(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
    });
    expect(report?.presentCount).toBe(3);
  });

  it("keeps a different date as its own record", () => {
    const { repo, mathClass, ava, ben, chi } = seededRepo();
    const everyone = [ava, ben, chi];

    for (const date of ["2026-08-16", "2026-08-17"]) {
      saveAttendance(repo, {
        classId: mathClass.id,
        attendanceDate: date,
        recordedByUserId: 1,
        entries: everyone.map((student) => ({ studentId: student.id, status: "present" as const })),
      });
    }

    expect(listRecordDatesForClass(repo, mathClass.id)).toEqual(["2026-08-17", "2026-08-16"]);
  });

  it("stores the name as it was, so a later rename doesn't rewrite history", () => {
    const { repo, mathClass, ava, ben, chi } = seededRepo();
    saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
      recordedByUserId: 1,
      entries: [
        { studentId: ava.id, status: "present" },
        { studentId: ben.id, status: "present" },
        { studentId: chi.id, status: "present" },
      ],
    });

    updateStudent(repo, ava.id, { firstName: "Ava-Marie", lastName: "Chen" });
    updateClass(repo, mathClass.id, { name: "Mathematics 101", classWeekday: 1 });

    const report = getAttendanceReport(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
    });
    expect(report?.className).toBe("Math 101");
    expect(report?.entries.find((entry) => entry.studentId === ava.id)?.studentName).toBe(
      "Ava Chen",
    );
  });

  it("rejects a student who isn't enrolled in the class", () => {
    const { repo, mathClass, ava } = seededRepo();
    const outsider = addStudent(repo, { firstName: "Eve", lastName: "Stone" });

    expect(() =>
      saveAttendance(repo, {
        classId: mathClass.id,
        attendanceDate: "2026-08-16",
        recordedByUserId: 1,
        entries: [
          { studentId: ava.id, status: "present" },
          { studentId: outsider.id, status: "present" },
        ],
      }),
    ).toThrow(/not enrolled in Math 101/);
  });

  it("rejects a student who has since been removed from the class", () => {
    const { repo, mathClass, ava, ben } = seededRepo();
    removeStudentFromClass(repo, mathClass.id, ben.id);

    expect(() =>
      saveAttendance(repo, {
        classId: mathClass.id,
        attendanceDate: "2026-08-16",
        recordedByUserId: 1,
        entries: [
          { studentId: ava.id, status: "present" },
          { studentId: ben.id, status: "present" },
        ],
      }),
    ).toThrow(/not enrolled/);
  });

  it("rejects the same student listed twice", () => {
    const { repo, mathClass, ava } = seededRepo();

    expect(() =>
      saveAttendance(repo, {
        classId: mathClass.id,
        attendanceDate: "2026-08-16",
        recordedByUserId: 1,
        entries: [
          { studentId: ava.id, status: "present" },
          { studentId: ava.id, status: "absent" },
        ],
      }),
    ).toThrow(/appears more than once/);
  });

  it("rejects a date that isn't YYYY-MM-DD", () => {
    const { repo, mathClass, ava } = seededRepo();

    expect(() =>
      saveAttendance(repo, {
        classId: mathClass.id,
        attendanceDate: "2026-08-16T09:00:00Z",
        recordedByUserId: 1,
        entries: [{ studentId: ava.id, status: "present" }],
      }),
    ).toThrow(/YYYY-MM-DD/);
  });

  it("rejects an empty class", () => {
    const repo = fakeRepo();
    const emptyClass = createClass(repo, { name: "Empty", classWeekday: 1 });

    expect(() =>
      saveAttendance(repo, {
        classId: emptyClass.id,
        attendanceDate: "2026-08-16",
        recordedByUserId: 1,
        entries: [],
      }),
    ).toThrow();
  });

  it("rejects an unknown class", () => {
    const { repo, ava } = seededRepo();

    expect(() =>
      saveAttendance(repo, {
        classId: 99,
        attendanceDate: "2026-08-16",
        recordedByUserId: 1,
        entries: [{ studentId: ava.id, status: "present" }],
      }),
    ).toThrow(/No class with the id 99/);
  });
});

describe("getAttendanceReport", () => {
  it("counts present and absent separately", () => {
    const { repo, mathClass, ava, ben, chi } = seededRepo();
    saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
      recordedByUserId: 1,
      entries: [
        { studentId: ava.id, status: "present" },
        { studentId: ben.id, status: "absent" },
        { studentId: chi.id, status: "present" },
      ],
    });

    const report = getAttendanceReport(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
    });

    expect(report?.presentCount).toBe(2);
    expect(report?.absentCount).toBe(1);
    expect(report?.entries).toHaveLength(3);
  });

  it("returns undefined when attendance was never taken, which is not the same as everyone absent", () => {
    const { repo, mathClass, ava, ben, chi } = seededRepo();

    expect(
      getAttendanceReport(repo, { classId: mathClass.id, attendanceDate: "2026-08-16" }),
    ).toBeUndefined();

    saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
      recordedByUserId: 1,
      entries: [ava, ben, chi].map((student) => ({
        studentId: student.id,
        status: "absent" as const,
      })),
    });

    const allAbsent = getAttendanceReport(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-16",
    });
    expect(allAbsent).toBeDefined();
    expect(allAbsent?.absentCount).toBe(3);
  });

  it("rejects a malformed date", () => {
    const { repo, mathClass } = seededRepo();

    expect(() =>
      getAttendanceReport(repo, { classId: mathClass.id, attendanceDate: "16/08/2026" }),
    ).toThrow(/YYYY-MM-DD/);
  });
});

describe("createStudentAction", () => {
  it("creates an action, uppercasing the code and defaulting the rest", () => {
    const repo = fakeRepo();
    const action = createStudentAction(repo, { name: "Late", code: " l ", icon: "turtle" });

    expect(action.code).toBe("L");
    expect(action.description).toBe("");
    expect(action.sequence).toBe(0);
    expect(action.isActive).toBe(true);
  });

  it("allows a blank icon — the code alone is a legitimate chip", () => {
    const repo = fakeRepo();
    expect(createStudentAction(repo, { name: "Note", code: "N" }).icon).toBe("");
  });

  it("rejects a blank name and a blank code", () => {
    const repo = fakeRepo();
    expect(() => createStudentAction(repo, { name: "  ", code: "L" })).toThrow();
    expect(() => createStudentAction(repo, { name: "Late", code: " " })).toThrow();
  });

  it("rejects a code longer than a code should be", () => {
    const repo = fakeRepo();
    expect(() => createStudentAction(repo, { name: "Late", code: "VERYLONG" })).toThrow();
  });

  it("rejects an icon that is not in the menu", () => {
    const repo = fakeRepo();
    expect(() =>
      createStudentAction(repo, { name: "Late", code: "L", icon: "rocket" as never }),
    ).toThrow();
  });

  it("rejects a duplicate code, case-insensitively", () => {
    const repo = fakeRepo();
    createStudentAction(repo, { name: "Late", code: "L" });

    expect(() => createStudentAction(repo, { name: "Left early", code: "l" })).toThrow(
      /already used by "Late"/,
    );
  });
});

describe("listStudentActions", () => {
  it("returns the catalog in picker order and hides retired actions by default", () => {
    const repo = fakeRepo();
    const { late } = seedActions(repo);
    setStudentActionActive(repo, late.id, false);

    expect(listStudentActions(repo).map((action) => action.code)).toEqual(["EC"]);
    expect(listStudentActions(repo, { includeRetired: true }).map((a) => a.code)).toEqual([
      "L",
      "EC",
    ]);
  });
});

describe("updateStudentAction", () => {
  it("lets an action keep its own code", () => {
    const repo = fakeRepo();
    const { late } = seedActions(repo);

    const renamed = updateStudentAction(repo, late.id, { name: "Tardy", code: "L" });
    expect(renamed.name).toBe("Tardy");
  });

  it("rejects taking another action's code", () => {
    const repo = fakeRepo();
    const { late } = seedActions(repo);

    expect(() => updateStudentAction(repo, late.id, { name: "Late", code: "EC" })).toThrow(
      /already used by "Extra Credit"/,
    );
  });

  it("rejects an unknown id", () => {
    const repo = fakeRepo();
    expect(() => updateStudentAction(repo, 99, { name: "Late", code: "L" })).toThrow(
      /No student action with the id 99/,
    );
  });
});

describe("setStudentActionIcon / clearStudentActionIcon / getStudentActionIcon", () => {
  const tinyPngBase64 = Buffer.from("fake png bytes").toString("base64");

  it("stores an upload and reports its mime type on the catalog row", () => {
    const repo = fakeRepo();
    const { late } = seedActions(repo);

    setStudentActionIcon(repo, late.id, { mimeType: "image/png", base64Data: tinyPngBase64 });

    expect(getStudentActionIcon(repo, late.id)?.mimeType).toBe("image/png");
    expect(getStudentActionById(repo, late.id)?.iconMimeType).toBe("image/png");
  });

  it("leaves the built-in glyph in place, so removing the upload falls back to it", () => {
    const repo = fakeRepo();
    const { late } = seedActions(repo);

    setStudentActionIcon(repo, late.id, { mimeType: "image/png", base64Data: tinyPngBase64 });
    // The glyph key survives the upload — that is what makes the fallback work.
    expect(getStudentActionById(repo, late.id)?.icon).toBe("turtle");

    clearStudentActionIcon(repo, late.id);

    expect(getStudentActionIcon(repo, late.id)).toBeUndefined();
    expect(getStudentActionById(repo, late.id)?.iconMimeType).toBeUndefined();
    expect(getStudentActionById(repo, late.id)?.icon).toBe("turtle");
  });

  it("refuses a type that isn't an allowed image", () => {
    const repo = fakeRepo();
    const { late } = seedActions(repo);

    expect(() =>
      // SVG is excluded on purpose: it can carry script and would be served from
      // this app's own origin.
      setStudentActionIcon(repo, late.id, {
        mimeType: "image/svg+xml" as "image/png",
        base64Data: tinyPngBase64,
      }),
    ).toThrow();
    expect(getStudentActionIcon(repo, late.id)).toBeUndefined();
  });

  it("refuses an upload over the size cap", () => {
    const repo = fakeRepo();
    const { late } = seedActions(repo);
    const tooBig = Buffer.alloc(MAX_ATTENDANCE_ACTION_ICON_BYTES + 1).toString("base64");

    expect(() =>
      setStudentActionIcon(repo, late.id, { mimeType: "image/png", base64Data: tooBig }),
    ).toThrow(/too large/);
    expect(getStudentActionIcon(repo, late.id)).toBeUndefined();
  });

  it("refuses to store against an action that doesn't exist", () => {
    const repo = fakeRepo();

    expect(() =>
      setStudentActionIcon(repo, 99, { mimeType: "image/png", base64Data: tinyPngBase64 }),
    ).toThrow(/No student action with the id 99/);
    expect(() => clearStudentActionIcon(repo, 99)).toThrow(/No student action with the id 99/);
  });
});

describe("setStudentActionActive", () => {
  it("retires an action and brings it back without touching its other fields", () => {
    const repo = fakeRepo();
    const { late } = seedActions(repo);

    const retired = setStudentActionActive(repo, late.id, false);
    expect(retired.isActive).toBe(false);
    expect(retired.icon).toBe("turtle");
    expect(retired.description).toBe("Being late to class.");

    expect(setStudentActionActive(repo, late.id, true).isActive).toBe(true);
  });
});

describe("deleteStudentAction", () => {
  it("deletes an action that has never been recorded", () => {
    const repo = fakeRepo();
    const { late } = seedActions(repo);

    expect(deleteStudentAction(repo, late.id)).toEqual({ deleted: true, recordedUses: 0 });
    expect(listStudentActions(repo).map((action) => action.code)).toEqual(["EC"]);
  });

  it("refuses to delete one that a session has recorded, and leaves it in place", () => {
    const { repo, mathClass, ava } = seededRepo();
    const { late } = seedActions(repo);

    saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-17",
      recordedByUserId: 1,
      entries: [{ studentId: ava.id, status: "present", actionIds: [late.id] }],
    });

    expect(deleteStudentAction(repo, late.id)).toEqual({ deleted: false, recordedUses: 1 });
    expect(getStudentActionById(repo, late.id)?.code).toBe("L");
  });

  it("rejects an unknown id", () => {
    const repo = fakeRepo();
    expect(() => deleteStudentAction(repo, 99)).toThrow(/No student action with the id 99/);
  });
});

describe("saveAttendance with student actions", () => {
  it("records the actions against the student, capturing the code and name", () => {
    const { repo, mathClass, ava, ben } = seededRepo();
    const { late, extraCredit } = seedActions(repo);

    const record = saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-17",
      recordedByUserId: 1,
      entries: [
        { studentId: ava.id, status: "present", actionIds: [late.id, extraCredit.id] },
        { studentId: ben.id, status: "present" },
      ],
    });

    const avaEntry = record.entries.find((entry) => entry.studentId === ava.id)!;
    expect(avaEntry.actions.map((action) => action.code)).toEqual(["L", "EC"]);
    expect(avaEntry.actions[0].name).toBe("Late");

    // Nobody else picked anything up, and the field is an empty list rather than
    // missing, so every screen can map over it without a guard.
    expect(record.entries.find((entry) => entry.studentId === ben.id)!.actions).toEqual([]);
  });

  it("defaults to no actions, so the simplest payload still saves", () => {
    const { repo, mathClass, ava } = seededRepo();

    const record = saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-17",
      recordedByUserId: 1,
      entries: [{ studentId: ava.id, status: "absent" }],
    });

    expect(record.entries[0].actions).toEqual([]);
  });

  it("rejects an unknown action id", () => {
    const { repo, mathClass, ava } = seededRepo();
    seedActions(repo);

    expect(() =>
      saveAttendance(repo, {
        classId: mathClass.id,
        attendanceDate: "2026-08-17",
        recordedByUserId: 1,
        entries: [{ studentId: ava.id, status: "present", actionIds: [99] }],
      }),
    ).toThrow(/No student action with the id 99/);
  });

  it("rejects a retired action, so a stale tab cannot record a withdrawn one", () => {
    const { repo, mathClass, ava } = seededRepo();
    const { late } = seedActions(repo);
    setStudentActionActive(repo, late.id, false);

    expect(() =>
      saveAttendance(repo, {
        classId: mathClass.id,
        attendanceDate: "2026-08-17",
        recordedByUserId: 1,
        entries: [{ studentId: ava.id, status: "present", actionIds: [late.id] }],
      }),
    ).toThrow(/has been retired/);
  });

  it("rejects the same action listed twice for one student", () => {
    const { repo, mathClass, ava } = seededRepo();
    const { late } = seedActions(repo);

    expect(() =>
      saveAttendance(repo, {
        classId: mathClass.id,
        attendanceDate: "2026-08-17",
        recordedByUserId: 1,
        entries: [{ studentId: ava.id, status: "present", actionIds: [late.id, late.id] }],
      }),
    ).toThrow(/listed twice/);
  });

  it("records actions against an absent student, since the two facts are independent", () => {
    const { repo, mathClass, ava } = seededRepo();
    const { late } = seedActions(repo);

    const record = saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-17",
      recordedByUserId: 1,
      entries: [{ studentId: ava.id, status: "absent", actionIds: [late.id] }],
    });

    expect(record.entries[0].status).toBe("absent");
    expect(record.entries[0].actions).toHaveLength(1);
  });
});

describe("getAttendanceReportById action tallies", () => {
  it("counts each action once per student and omits actions nobody got", () => {
    const { repo, mathClass, ava, ben, chi } = seededRepo();
    const { late, extraCredit } = seedActions(repo);

    const record = saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-17",
      recordedByUserId: 1,
      entries: [
        { studentId: ava.id, status: "present", actionIds: [late.id, extraCredit.id] },
        { studentId: ben.id, status: "present", actionIds: [late.id] },
        { studentId: chi.id, status: "absent" },
      ],
    });

    const report = getAttendanceReportById(repo, record.id)!;
    expect(report.actionTallies).toEqual([
      { actionId: late.id, code: "L", name: "Late", count: 2 },
      { actionId: extraCredit.id, code: "EC", name: "Extra Credit", count: 1 },
    ]);
  });

  it("has no tallies when the session recorded no actions", () => {
    const { repo, mathClass, ava } = seededRepo();

    const record = saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-17",
      recordedByUserId: 1,
      entries: [{ studentId: ava.id, status: "present" }],
    });

    expect(getAttendanceReportById(repo, record.id)!.actionTallies).toEqual([]);
  });
});

describe("arrangeAttendanceDetailReport", () => {
  /** Two days: Ben earns credit on both, Ava is late on one and earns credit on one. */
  function twoDays() {
    const seeded = seededRepo();
    const { late, extraCredit } = seedActions(seeded.repo);
    const { mathClass, ava, ben, chi } = seeded;

    saveAttendance(seeded.repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-17",
      recordedByUserId: 1,
      entries: [
        { studentId: ava.id, status: "present", actionIds: [late.id, extraCredit.id] },
        { studentId: ben.id, status: "present", actionIds: [extraCredit.id] },
        { studentId: chi.id, status: "absent" },
      ],
    });
    saveAttendance(seeded.repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-24",
      recordedByUserId: 1,
      entries: [
        { studentId: ava.id, status: "present" },
        { studentId: ben.id, status: "present", actionIds: [extraCredit.id] },
        { studentId: chi.id, status: "present" },
      ],
    });
    return seeded;
  }

  it("defaults to sorting and showing last name first, tallying EC", () => {
    const { repo, mathClass } = twoDays();

    const grid = arrangeAttendanceDetailReport(buildAttendanceDetailReport(repo, mathClass.id));

    expect(grid.rows.map((row) => row.displayName)).toEqual([
      "Chen, Ava",
      "Nguyen, Chi",
      "Ortiz, Ben",
    ]);
    expect(grid.tallyCodes).toEqual(["EC"]);
    expect(grid.rows.map((row) => row.tallyCounts)).toEqual([[1], [0], [2]]);
  });

  it("sorts and displays by first name when asked, independently", () => {
    const { repo, mathClass } = twoDays();
    const report = buildAttendanceDetailReport(repo, mathClass.id);

    const byFirst = arrangeAttendanceDetailReport(report, { sortBy: "first", nameOrder: "first" });
    expect(byFirst.rows.map((row) => row.displayName)).toEqual([
      "Ava Chen",
      "Ben Ortiz",
      "Chi Nguyen",
    ]);

    // Sorted by last name, shown first name first.
    const mixed = arrangeAttendanceDetailReport(report, { sortBy: "last", nameOrder: "first" });
    expect(mixed.rows.map((row) => row.displayName)).toEqual([
      "Ava Chen",
      "Chi Nguyen",
      "Ben Ortiz",
    ]);
  });

  it("tallies several codes, case-insensitively and once each, counting days", () => {
    const { repo, mathClass } = twoDays();

    const grid = arrangeAttendanceDetailReport(buildAttendanceDetailReport(repo, mathClass.id), {
      sortBy: "first",
      tallyCodes: ["ec", "L", "EC", "ZZ"],
    });

    expect(grid.tallyCodes).toEqual(["ec", "L", "ZZ"]);
    // Ava, Ben, Chi. An unused code still gets its column, at zero.
    expect(grid.rows.map((row) => row.tallyCounts)).toEqual([
      [1, 1, 0],
      [2, 0, 0],
      [0, 0, 0],
    ]);
  });

  it("drops the tally when no code is chosen", () => {
    const { repo, mathClass } = twoDays();

    const grid = arrangeAttendanceDetailReport(buildAttendanceDetailReport(repo, mathClass.id), {
      tallyCodes: [],
    });

    expect(grid.tallyCodes).toEqual([]);
    expect(grid.rows.every((row) => row.tallyCounts.length === 0)).toBe(true);
  });

  it("rejects an unknown sort", () => {
    const { repo, mathClass } = twoDays();
    const report = buildAttendanceDetailReport(repo, mathClass.id);

    expect(() =>
      arrangeAttendanceDetailReport(report, { sortBy: "middle" as unknown as "first" }),
    ).toThrow();
  });

  it("sorts a renamed student by the name the sheet prints, split off the snapshot", () => {
    const { repo, mathClass, ben } = twoDays();
    // After the registers were taken: the snapshot still says "Ben Ortiz".
    updateStudent(repo, ben.id, { firstName: "Ben", lastName: "Abbott" });

    const grid = arrangeAttendanceDetailReport(buildAttendanceDetailReport(repo, mathClass.id));

    expect(grid.rows.map((row) => row.displayName)).toEqual([
      "Chen, Ava",
      "Nguyen, Chi",
      "Ortiz, Ben",
    ]);
  });

  it("offers the active catalog's codes as tally choices", () => {
    const { repo, mathClass } = twoDays();

    expect(
      buildAttendanceDetailReport(repo, mathClass.id).tallyChoices.map((choice) => choice.code),
    ).toEqual(["L", "EC"]);
  });
});

describe("buildAttendanceDetailReport action legend", () => {
  /** A term where Ava is late once and Ben earns credit once. */
  function withActions() {
    const seeded = seededRepo();
    const { late, extraCredit } = seedActions(seeded.repo);

    saveAttendance(seeded.repo, {
      classId: seeded.mathClass.id,
      attendanceDate: "2026-08-17",
      recordedByUserId: 1,
      entries: [
        { studentId: seeded.ava.id, status: "present", actionIds: [late.id] },
        { studentId: seeded.ben.id, status: "present", actionIds: [extraCredit.id] },
        { studentId: seeded.chi.id, status: "present" },
      ],
    });

    return { ...seeded, late, extraCredit };
  }

  it("lists every action the grid shows, with its catalog description", () => {
    const { repo, mathClass, late } = withActions();

    const { actionLegend } = buildAttendanceDetailReport(repo, mathClass.id);

    expect(actionLegend).toHaveLength(2);
    expect(actionLegend[0]).toMatchObject({
      actionId: late.id,
      code: "L",
      name: "Late",
      description: "Being late to class.",
    });
  });

  it("leaves the description empty for an action that has none", () => {
    const { repo, mathClass } = withActions();

    const entry = buildAttendanceDetailReport(repo, mathClass.id).actionLegend.find(
      (candidate) => candidate.code === "EC",
    );
    // Empty, not undefined and not the name repeated -- the view drops the
    // dash and prints the name alone.
    expect(entry?.description).toBe("");
  });

  it("orders by catalog sequence, so the legend reads like the picker", () => {
    const { repo, mathClass } = withActions();

    expect(
      buildAttendanceDetailReport(repo, mathClass.id).actionLegend.map((e) => e.code),
    ).toEqual(["L", "EC"]);
  });

  it("omits an action the catalog holds but no one was given", () => {
    const { repo, mathClass, ava } = seededRepo();
    seedActions(repo);

    saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-17",
      recordedByUserId: 1,
      entries: [{ studentId: ava.id, status: "present" }],
    });

    // A line explaining a code that appears nowhere on the sheet is noise --
    // the same rule actionTallies follows.
    expect(buildAttendanceDetailReport(repo, mathClass.id).actionLegend).toEqual([]);
  });

  it("still explains a retired action, since the term's grid still shows it", () => {
    const { repo, mathClass, late } = withActions();

    setStudentActionActive(repo, late.id, false);

    // Retiring an action takes it out of the picker, not out of the days that
    // already recorded it -- so its code is still printed and still needs a key.
    const entry = buildAttendanceDetailReport(repo, mathClass.id).actionLegend.find(
      (candidate) => candidate.code === "L",
    );
    expect(entry?.description).toBe("Being late to class.");
  });

  it("keeps the recorded code and name when the catalog row has gone", () => {
    const { repo, mathClass, late } = withActions();

    // Through the port, not `deleteStudentAction` -- that use-case deliberately
    // refuses once a session has recorded the action. This is the state a direct
    // SQL delete or a restored-from-older-backup catalog leaves behind, and the
    // legend has to stay readable in it rather than throw.
    repo.deleteStudentAction(late.id);

    const entry = buildAttendanceDetailReport(repo, mathClass.id).actionLegend.find(
      (candidate) => candidate.actionId === late.id,
    );
    // The cells still print "L", so the legend must still explain "L". Only the
    // description is lost with the catalog row.
    expect(entry).toMatchObject({ code: "L", name: "Late", description: "" });
  });

  it("is empty for a class with no attendance at all", () => {
    const { repo, mathClass } = seededRepo();

    expect(buildAttendanceDetailReport(repo, mathClass.id).actionLegend).toEqual([]);
  });
});

describe("deleteAttendanceRecords", () => {
  /** Three registers on consecutive days, for the batch cases below. */
  function withThreeRegisters() {
    const seeded = seededRepo();
    const { repo, mathClass, ava, ben } = seeded;

    const records = ["2026-08-17", "2026-08-18", "2026-08-19"].map((attendanceDate) =>
      saveAttendance(repo, {
        classId: mathClass.id,
        attendanceDate,
        recordedByUserId: 1,
        entries: [
          { studentId: ava.id, status: "present" as const },
          { studentId: ben.id, status: "absent" as const },
        ],
      }),
    );

    return { ...seeded, records };
  }

  it("deletes one register and leaves the rest of the class alone", () => {
    const { repo, mathClass, records } = withThreeRegisters();

    expect(deleteAttendanceRecords(repo, [records[1].id])).toBe(1);

    expect(listRecordDatesForClass(repo, mathClass.id)).toEqual(["2026-08-19", "2026-08-17"]);
    expect(getAttendanceReportById(repo, records[1].id)).toBeUndefined();
    // The neighbours are untouched -- a delete must not disturb the days around it.
    expect(getAttendanceReportById(repo, records[0].id)).toBeDefined();
    expect(getAttendanceReportById(repo, records[2].id)).toBeDefined();
  });

  it("deletes a whole selection at once", () => {
    const { repo, mathClass, records } = withThreeRegisters();

    expect(deleteAttendanceRecords(repo, [records[0].id, records[2].id])).toBe(2);
    expect(listRecordDatesForClass(repo, mathClass.id)).toEqual(["2026-08-18"]);
  });

  it("counts rows removed rather than ids submitted, so a stale selection still works", () => {
    const { repo, mathClass, records } = withThreeRegisters();

    // 9999 was deleted in another tab. The rest of the batch must still go
    // through -- the same tolerance `deleteStudents` has.
    expect(deleteAttendanceRecords(repo, [records[0].id, 9999])).toBe(1);
    expect(listRecordDatesForClass(repo, mathClass.id)).toEqual(["2026-08-19", "2026-08-18"]);
  });

  it("de-duplicates ids so a repeated one is not counted twice", () => {
    const { repo, records } = withThreeRegisters();

    expect(deleteAttendanceRecords(repo, [records[0].id, records[0].id])).toBe(1);
  });

  it("frees the class and date, so the day can be taken again", () => {
    const { repo, mathClass, ava, ben, records } = withThreeRegisters();

    deleteAttendanceRecords(repo, [records[0].id]);

    // The unique index on (class, date) is what makes this worth asserting: a
    // delete that left the record behind would turn this save into an update.
    const retaken = saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-17",
      recordedByUserId: 1,
      entries: [
        { studentId: ava.id, status: "present" },
        { studentId: ben.id, status: "present" },
      ],
    });

    expect(retaken.id).not.toBe(records[0].id);
    expect(getAttendanceSheet(repo, mathClass.id, "2026-08-17").session?.id).toBe(retaken.id);
  });

  it("drops the deleted day out of the detail grid entirely", () => {
    const { repo, mathClass, records } = withThreeRegisters();

    deleteAttendanceRecords(repo, [records[1].id]);

    // Not "present with no marks" -- the column goes. A register that was
    // deleted never happened, which is the distinction this use-case exists for.
    const grid = buildAttendanceDetailReport(repo, mathClass.id);
    expect(grid.dates).toEqual(["2026-08-17", "2026-08-19"]);
    expect(grid.rows[0].cells).toHaveLength(2);
  });

  it("takes the recorded actions with the register", () => {
    const { repo, mathClass, ava } = seededRepo();
    const { late } = seedActions(repo);

    const record = saveAttendance(repo, {
      classId: mathClass.id,
      attendanceDate: "2026-08-20",
      recordedByUserId: 1,
      entries: [{ studentId: ava.id, status: "present", actionIds: [late.id] }],
    });
    expect(getAttendanceReportById(repo, record.id)!.actionTallies).toHaveLength(1);

    deleteAttendanceRecords(repo, [record.id]);

    expect(getAttendanceReportById(repo, record.id)).toBeUndefined();
    // The catalog row itself survives -- deleting a day must not retire an action.
    expect(getStudentActionById(repo, late.id)).toBeDefined();
  });

  it("rejects an empty selection", () => {
    const { repo } = withThreeRegisters();

    expect(() => deleteAttendanceRecords(repo, [])).toThrow(/at least one register/);
  });

  it("rejects an id that is not a positive integer", () => {
    const { repo } = withThreeRegisters();

    expect(() => deleteAttendanceRecords(repo, [0])).toThrow();
    expect(() => deleteAttendanceRecords(repo, [-3])).toThrow();
    expect(() => deleteAttendanceRecords(repo, [1.5])).toThrow();
  });
});
