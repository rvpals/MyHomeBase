import { decodeImageUpload, type ImageUploadInput } from "@/lib/shared/image-upload";
import type { AttendanceRepository } from "./ports";
import {
  MAX_ATTENDANCE_ACTION_ICON_BYTES,
  attendanceRecordIdsSchema,
  attendanceReportQuerySchema,
  createClassSchema,
  createStudentActionSchema,
  createStudentSchema,
  enrollStudentsSchema,
  saveAttendanceSchema,
  studentIdsSchema,
  updateClassSchema,
  updateStudentActionSchema,
  updateStudentSchema,
  type AttendanceReportQuery,
  type CreateClassInput,
  type CreateStudentActionInput,
  type CreateStudentInput,
  type EnrollStudentsInput,
  type SaveAttendanceInput,
  type UpdateClassInput,
  type UpdateStudentActionInput,
  type UpdateStudentInput,
} from "./schema";
import type {
  AttendanceActionIconRef,
  AttendanceActionTally,
  AttendanceClass,
  AttendanceDetailCell,
  AttendanceActionLegendEntry,
  AttendanceDetailReport,
  AttendanceDetailRow,
  AttendanceEntry,
  AttendanceRecord,
  AttendanceReport,
  AttendanceSessionSummary,
  AttendanceSheet,
  AttendanceTallyChoice,
  Student,
  StudentAction,
} from "./types";

/**
 * A student's display name. One definition, so every screen agrees.
 *
 * `lastNameFirst` gives "Lovelace, Ada" — the order a paper register is usually
 * in. It is a display choice only: nothing stored ever changes shape, and the
 * names captured into a saved session keep whatever form they had when written.
 *
 * A student with only one of the two names still reads sensibly either way: the
 * comma is only placed when there is something on both sides of it.
 */
export function formatStudentName(
  student: Pick<Student, "firstName" | "lastName">,
  lastNameFirst = false,
): string {
  const first = student.firstName.trim();
  const last = student.lastName.trim();

  if (!lastNameFirst) return `${first} ${last}`.trim();
  if (!first || !last) return `${last}${first}`.trim();
  return `${last}, ${first}`;
}

// ---------------------------------------------------------------------------
// Roster
// ---------------------------------------------------------------------------

export function listStudents(repo: AttendanceRepository): Student[] {
  return repo.listStudents();
}

export function getStudentById(repo: AttendanceRepository, id: number): Student | undefined {
  return repo.getStudentById(id);
}

export function addStudent(repo: AttendanceRepository, input: CreateStudentInput): Student {
  const validated = createStudentSchema.parse(input);
  return repo.createStudent(validated);
}

export function updateStudent(
  repo: AttendanceRepository,
  id: number,
  input: UpdateStudentInput,
): Student {
  const validated = updateStudentSchema.parse(input);
  requireStudent(repo, id);
  return repo.updateStudent(id, validated);
}

export function deleteStudent(repo: AttendanceRepository, id: number): void {
  requireStudent(repo, id);
  repo.deleteStudent(id);
}

/**
 * Deletes a whole selection of students at once, returning how many rows went.
 *
 * Unlike `deleteStudent`, a missing id is **not** an error: a stale selection
 * (the row was deleted in another tab first) shouldn't fail the rest of the
 * batch. Ids are de-duplicated so the count reflects rows removed rather than
 * ids submitted. Enrollments go with each student; saved attendance entries stay,
 * for the same reason single deletion leaves them — a past register must keep
 * reading the way it did when it was taken.
 */
export function deleteStudents(repo: AttendanceRepository, ids: number[]): number {
  const validated = studentIdsSchema.parse(ids);
  return repo.deleteStudents([...new Set(validated)]);
}

// ---------------------------------------------------------------------------
// Classes
// ---------------------------------------------------------------------------

export function listClasses(repo: AttendanceRepository): AttendanceClass[] {
  return repo.listClasses();
}

export function getClassById(
  repo: AttendanceRepository,
  id: number,
): AttendanceClass | undefined {
  return repo.getClassById(id);
}

/**
 * Creates a class.
 *
 * The name is checked here as well as by the unique index, so a duplicate comes
 * back as a readable message rather than a raw SQLite constraint error.
 */
export function createClass(
  repo: AttendanceRepository,
  input: CreateClassInput,
): AttendanceClass {
  const validated = createClassSchema.parse(input);

  if (repo.getClassByName(validated.name)) {
    throw new Error(`A class named "${validated.name}" already exists.`);
  }

  return repo.createClass(validated);
}

export function updateClass(
  repo: AttendanceRepository,
  id: number,
  input: UpdateClassInput,
): AttendanceClass {
  const validated = updateClassSchema.parse(input);
  requireClass(repo, id);

  // A rename onto another class's name collides; renaming a class to what it
  // is already called is fine.
  const existing = repo.getClassByName(validated.name);
  if (existing && existing.id !== id) {
    throw new Error(`A class named "${validated.name}" already exists.`);
  }

  return repo.updateClass(id, validated);
}

export function deleteClass(repo: AttendanceRepository, id: number): void {
  requireClass(repo, id);
  repo.deleteClass(id);
}

// ---------------------------------------------------------------------------
// Enrollment
// ---------------------------------------------------------------------------

export function listStudentsInClass(repo: AttendanceRepository, classId: number): Student[] {
  requireClass(repo, classId);
  return repo.listStudentsInClass(classId);
}

/**
 * Adds the selected students to a class.
 *
 * Returns how many were actually added — re-adding someone already enrolled is
 * a no-op rather than an error, because selecting a few extra names in a grid
 * and pressing Add is a normal thing to do.
 */
export function enrollStudents(
  repo: AttendanceRepository,
  input: EnrollStudentsInput,
): { addedCount: number; skippedCount: number } {
  const validated = enrollStudentsSchema.parse(input);
  requireClass(repo, validated.classId);

  // Deduplicate before hitting the repository so "skipped" counts students who
  // were already enrolled, not the same id listed twice in one request.
  const uniqueIds = [...new Set(validated.studentIds)];

  for (const studentId of uniqueIds) {
    requireStudent(repo, studentId);
  }

  const addedCount = repo.enrollStudents(validated.classId, uniqueIds);
  return { addedCount, skippedCount: uniqueIds.length - addedCount };
}

export function removeStudentFromClass(
  repo: AttendanceRepository,
  classId: number,
  studentId: number,
): void {
  requireClass(repo, classId);
  repo.removeStudentFromClass(classId, studentId);
}

// ---------------------------------------------------------------------------
// Student actions (the catalog)
// ---------------------------------------------------------------------------

/**
 * The actions a teacher can pick from.
 *
 * Retired actions are excluded unless asked for: the register's picker wants only
 * what is current, while the management screen has to show a retired one so it
 * can be brought back.
 */
export function listStudentActions(
  repo: AttendanceRepository,
  options: { includeRetired?: boolean } = {},
): StudentAction[] {
  return repo.listStudentActions(options.includeRetired ?? false);
}

export function getStudentActionById(
  repo: AttendanceRepository,
  id: number,
): StudentAction | undefined {
  return repo.getStudentActionById(id);
}

/**
 * Creates an action.
 *
 * The code is checked here as well as by the unique index, so a duplicate reads
 * as a sentence rather than a SQLite constraint error — the same reasoning
 * `createClass` uses for a class name.
 */
export function createStudentAction(
  repo: AttendanceRepository,
  input: CreateStudentActionInput,
): StudentAction {
  const validated = createStudentActionSchema.parse(input);

  const existing = repo.getStudentActionByCode(validated.code);
  if (existing) {
    throw new Error(`The code "${validated.code}" is already used by "${existing.name}".`);
  }

  return repo.createStudentAction(validated);
}

export function updateStudentAction(
  repo: AttendanceRepository,
  id: number,
  input: UpdateStudentActionInput,
): StudentAction {
  const validated = updateStudentActionSchema.parse(input);
  requireStudentAction(repo, id);

  // Re-using an action's own code is fine; taking another action's is not.
  const existing = repo.getStudentActionByCode(validated.code);
  if (existing && existing.id !== id) {
    throw new Error(`The code "${validated.code}" is already used by "${existing.name}".`);
  }

  return repo.updateStudentAction(id, validated);
}

/**
 * Removes an action, or refuses to.
 *
 * An action that has never been recorded is deleted outright — one created by a
 * typo shouldn't linger as a tombstone. Once it has been recorded against a
 * session, deleting is refused with an instruction to retire it instead: the
 * recorded rows carry only the code and the name, so the catalog row is the sole
 * place the icon and description live, and dropping it would leave past sessions
 * half-described.
 *
 * Returns what actually happened, so the caller can say which it was.
 */
export function deleteStudentAction(
  repo: AttendanceRepository,
  id: number,
): { deleted: boolean; recordedUses: number } {
  requireStudentAction(repo, id);

  const recordedUses = repo.countRecordedUsesOfAction(id);
  if (recordedUses > 0) return { deleted: false, recordedUses };

  repo.deleteStudentAction(id);
  return { deleted: true, recordedUses: 0 };
}

/**
 * Stores a teacher's own artwork for an action, so it isn't limited to the ten
 * built-in glyphs in `action-icons.ts`.
 *
 * The action must already exist — creating one as a side effect of an upload
 * would let a stale id add an action nobody asked for. The built-in `icon` key is
 * deliberately left alone: an upload wins while it is set, so keeping the glyph
 * means removing the upload falls back to it instead of to nothing.
 */
export function setStudentActionIcon(
  repo: AttendanceRepository,
  id: number,
  input: ImageUploadInput,
): void {
  requireStudentAction(repo, id);
  repo.setStudentActionIcon(id, decodeImageUpload(input, MAX_ATTENDANCE_ACTION_ICON_BYTES));
}

/** Removes an action's upload, leaving the action and its built-in glyph intact. */
export function clearStudentActionIcon(repo: AttendanceRepository, id: number): void {
  requireStudentAction(repo, id);
  repo.setStudentActionIcon(id, undefined);
}

/** Used only by the icon-serving route — never by anything rendering a list. */
export function getStudentActionIcon(
  repo: AttendanceRepository,
  id: number,
): AttendanceActionIconRef | undefined {
  return repo.getStudentActionIcon(id);
}

/**
 * Retires an action, or brings it back.
 *
 * Separate from `updateStudentAction` so a screen can flip one field without
 * re-posting the whole row — and so "retire" reads as its own intent at the call
 * site rather than as an edit that happens to set a flag.
 */
export function setStudentActionActive(
  repo: AttendanceRepository,
  id: number,
  isActive: boolean,
): StudentAction {
  const action = requireStudentAction(repo, id);

  return repo.updateStudentAction(id, {
    name: action.name,
    code: action.code,
    description: action.description,
    icon: action.icon as never,
    sequence: action.sequence,
    isActive,
  });
}

// ---------------------------------------------------------------------------
// Taking attendance
// ---------------------------------------------------------------------------

/**
 * Everything the home screen needs to take attendance for one class on one date:
 * who is enrolled, and the register already saved that day if there is one.
 *
 * `session` is what makes re-opening a class an *edit*: the screen seeds its
 * marks from it, so the second visit shows what was saved on the first rather
 * than a blank sheet.
 *
 * The caller supplies the date rather than this reading the clock — a use-case
 * that depends on the current time isn't testable without freezing it, and both
 * adapters already know their own "today".
 */
export function getAttendanceSheet(
  repo: AttendanceRepository,
  classId: number,
  attendanceDate: string,
): AttendanceSheet {
  const attendanceClass = requireClass(repo, classId);

  return {
    classId,
    className: attendanceClass.name,
    attendanceDate,
    students: repo.listStudentsInClass(classId),
    session: repo.findAttendanceRecordForDate(classId, attendanceDate),
  };
}

/**
 * Saves the class's register for the date — one record per class per day.
 *
 * Saving a day that already has a register **updates it in place**, keeping its
 * id: re-registering a class is a correction of the day, not a second fact about
 * it. So a teacher can re-open a class, adjust who was there, and save again
 * without leaving two versions of the same afternoon behind.
 *
 * The payload is the whole truth about the day, not a patch — a student left
 * un-ticked in an edit ends up `absent`, and an un-noted action disappears.
 *
 * The caller sends only the students it marked present; everyone else enrolled
 * is written `absent`. That is what lets the screen start with nobody marked
 * while a saved session still accounts for every enrolled student — see
 * `ATTENDANCE_STATUSES`.
 *
 * Every entry must name a student actually enrolled in the class. Without that
 * check a stale browser tab could write attendance for someone who has since
 * been removed, and the saved record would disagree with the roster it claims
 * to describe.
 */
export function saveAttendance(repo: AttendanceRepository, input: SaveAttendanceInput) {
  const validated = saveAttendanceSchema.parse(input);
  const attendanceClass = requireClass(repo, validated.classId);

  const enrolled = repo.listStudentsInClass(validated.classId);
  const enrolledById = new Map(enrolled.map((student) => [student.id, student]));

  for (const entry of validated.entries) {
    if (!enrolledById.has(entry.studentId)) {
      throw new Error(`Student ${entry.studentId} is not enrolled in ${attendanceClass.name}.`);
    }
  }

  // One status per student. A payload listing someone twice is a bug in the
  // caller, and silently keeping the last one would hide it.
  const seen = new Set<number>();
  for (const entry of validated.entries) {
    if (seen.has(entry.studentId)) {
      throw new Error(`Student ${entry.studentId} appears more than once.`);
    }
    seen.add(entry.studentId);
  }

  // Every action named must exist and still be pickable. A retired one is
  // rejected rather than accepted quietly: a browser tab left open across a
  // retirement would otherwise keep writing an action the teacher has withdrawn.
  //
  // Read once for the whole payload rather than per id — a register of 30 that
  // each named an action would otherwise cost 30 catalog reads.
  const actionsById = new Map(
    repo.listStudentActions(true).map((action) => [action.id, action]),
  );

  for (const entry of validated.entries) {
    // Duplicates within one student's list are a caller bug, and the unique index
    // would reject them mid-transaction with a constraint error rather than a
    // sentence.
    const seenActionIds = new Set<number>();

    for (const actionId of entry.actionIds) {
      const action = actionsById.get(actionId);
      if (!action) throw new Error(`No student action with the id ${actionId}.`);
      if (!action.isActive) {
        throw new Error(`The action "${action.name}" has been retired and can't be recorded.`);
      }
      if (seenActionIds.has(actionId)) {
        throw new Error(
          `The action "${action.name}" is listed twice for student ${entry.studentId}.`,
        );
      }
      seenActionIds.add(actionId);
    }
  }

  // Names are captured at save time and stored on the record, so a later rename
  // doesn't rewrite a report that has already been printed.
  const studentNames = new Map(
    validated.entries.map((entry) => [
      entry.studentId,
      formatStudentName(enrolledById.get(entry.studentId)!),
    ]),
  );

  return repo.saveAttendance(validated, attendanceClass.name, studentNames, actionsById);
}

/**
 * Deletes whole registers — the days themselves, not the marks on them.
 *
 * The destructive counterpart to `saveAttendance`, and deliberately a separate
 * use-case rather than a flag on it: editing a day to all-absent and removing
 * the day are different facts. "Nobody came" is a register; "this class never
 * met" is the absence of one, and the detail grid draws them differently — see
 * `AttendanceDetailCell.status`, where `undefined` and `absent` are kept apart
 * on purpose. Without a delete, a register taken by mistake could only be
 * blanked, which writes the wrong one of those two.
 *
 * **Irreversible, and it discards the entries and noted actions with the
 * record.** There is no soft-delete column and no undo; the caller is expected
 * to have confirmed with the reader first.
 *
 * A missing id is not an error — a stale selection must not fail the rest of
 * the batch — so the return value is how many registers actually went, which
 * can be fewer than the ids passed. Ids are de-duplicated for the same reason
 * `deleteStudents` de-duplicates: the count should mean rows removed, not ids
 * submitted.
 */
export function deleteAttendanceRecords(repo: AttendanceRepository, recordIds: number[]): number {
  const validated = attendanceRecordIdsSchema.parse(recordIds);
  return repo.deleteAttendanceRecords([...new Set(validated)]);
}

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------

/**
 * How many students picked up each action in a session.
 *
 * Counted off the entries rather than queried, so the tally can never disagree
 * with the lines printed beneath it. Only actions that actually occurred appear:
 * a row of zeroes for every action the catalog holds is noise on a report, and it
 * would grow every time a teacher added one.
 *
 * First-seen order, which is the entries' order — and the entries carry their
 * actions in catalog order, so the tally reads the same way the chips do.
 */
function tallyActions(entries: AttendanceEntry[]): AttendanceActionTally[] {
  const byActionId = new Map<number, AttendanceActionTally>();

  for (const entry of entries) {
    for (const action of entry.actions) {
      const existing = byActionId.get(action.actionId);
      if (existing) {
        existing.count += 1;
        continue;
      }
      byActionId.set(action.actionId, {
        actionId: action.actionId,
        code: action.code,
        name: action.name,
        count: 1,
      });
    }
  }

  return [...byActionId.values()];
}

/** Rolls a saved register up into its report shape. */
function toReport(record: AttendanceRecord): AttendanceReport {
  return {
    recordId: record.id,
    classId: record.classId,
    className: record.className,
    attendanceDate: record.attendanceDate,
    recordedAt: record.recordedAt,
    sessionLabel: record.sessionLabel,
    presentCount: record.entries.filter((entry) => entry.status === "present").length,
    absentCount: record.entries.filter((entry) => entry.status === "absent").length,
    entries: record.entries,
    actionTallies: tallyActions(record.entries),
  };
}

/**
 * The report for one saved register by id, or undefined when there is no such
 * record. Still used by the CLI, which takes a record id directly.
 *
 * "Never taken" is deliberately distinct from "everyone absent" — a teacher
 * needs to be able to tell those apart, which is why a save writes a row for
 * every student rather than only the present ones.
 */
export function getAttendanceReportById(
  repo: AttendanceRepository,
  recordId: number,
): AttendanceReport | undefined {
  const record = repo.getAttendanceRecordById(recordId);
  return record ? toReport(record) : undefined;
}

/**
 * The report for a class on a date.
 *
 * A date identifies one register since migration 0092, so there is nothing to
 * disambiguate — `findAttendanceRecordForDate` returns it or nothing.
 */
export function getAttendanceReport(
  repo: AttendanceRepository,
  query: AttendanceReportQuery,
): AttendanceReport | undefined {
  const validated = attendanceReportQuerySchema.parse(query);
  const record = repo.findAttendanceRecordForDate(
    validated.classId,
    validated.attendanceDate,
  );
  return record ? toReport(record) : undefined;
}

/** Every register a class has, newest first — one per date it was taken. */
export function listSessionsForClass(
  repo: AttendanceRepository,
  classId: number,
): AttendanceSessionSummary[] {
  requireClass(repo, classId);
  return repo.listSessionsForClass(classId);
}

/**
 * The distinct dates a class has attendance for, newest first.
 *
 * Derived from the session list rather than queried separately, so a day with
 * two sessions still appears once.
 */
export function listRecordDatesForClass(repo: AttendanceRepository, classId: number): string[] {
  return [...new Set(listSessionsForClass(repo, classId).map((s) => s.attendanceDate))];
}

/**
 * The whole-term grid for one class: a row per student, a column per date.
 *
 * Two decisions worth knowing, both of which the shape depends on:
 *
 * 1. **One column per date.** Since migration 0092 a unique index makes that the
 *    stored shape too, so a column is simply the day's register.
 *
 * 2. **Rows come from the registers, not the current roster.** A student who has
 *    since been unenrolled still attended the days they attended, and a report
 *    must keep reading the way it did when it was printed — the same reasoning
 *    that makes `studentName` a stored value rather than a live lookup.
 *
 * A student with no entry in a given session gets a cell with **no status**, not
 * `absent`: `saveAttendance` writes a row for every enrolled student precisely so
 * those two stay distinguishable.
 */
export function buildAttendanceDetailReport(
  repo: AttendanceRepository,
  classId: number,
): AttendanceDetailReport {
  const attendanceClass = requireClass(repo, classId);
  const records = repo.listAttendanceRecordsForClass(classId);

  // Keyed by date. At most one record per date exists (migration 0092's unique
  // index), so this is a straight index rather than a collapse -- the overwrite
  // it would do is retained only as a safety net for a database predating the
  // migration.
  const latestByDate = new Map<string, AttendanceRecord>();
  for (const record of records) latestByDate.set(record.attendanceDate, record);

  const dates = [...latestByDate.keys()].sort();

  // Every student seen in any of the reported sessions, with the name from the
  // most recent session that carried them -- a renamed student reads as their
  // current name rather than flipping between spellings across the row.
  const namesByStudentId = new Map<number, string>();
  for (const date of dates) {
    for (const entry of latestByDate.get(date)?.entries ?? []) {
      namesByStudentId.set(entry.studentId, entry.studentName);
    }
  }

  const rosterById = new Map(repo.listStudents().map((student) => [student.id, student]));

  const rows: AttendanceDetailRow[] = [...namesByStudentId.entries()]
    .map(([studentId, studentName]) => {
      const { firstName, lastName } = nameParts(studentName, rosterById.get(studentId));
      const cells: AttendanceDetailCell[] = dates.map((date) => {
        const entry = latestByDate
          .get(date)
          ?.entries.find((candidate) => candidate.studentId === studentId);
        // No entry -> no status. Not enrolled that day, which is not absence.
        return entry === undefined
          ? { actions: [] }
          : { status: entry.status, actions: entry.actions };
      });

      return {
        studentId,
        studentName,
        firstName,
        lastName,
        cells,
        presentCount: cells.filter((cell) => cell.status === "present").length,
        absentCount: cells.filter((cell) => cell.status === "absent").length,
      };
    })
    // A stable base order. The reader's chosen sort is applied on top by
    // `arrangeAttendanceDetailReport`.
    .sort((a, b) => a.studentName.localeCompare(b.studentName, undefined, { sensitivity: "base" }));

  const actionLegend = buildActionLegend(repo, rows);

  return {
    classId,
    className: attendanceClass.name,
    dates,
    rows,
    actionLegend,
    tallyChoices: buildTallyChoices(repo, actionLegend),
  };
}

/**
 * Splits a stored snapshot name into first and last.
 *
 * The roster's own fields are used only when they still produce the snapshot,
 * so a renamed student keeps sorting under the name the sheet prints. Otherwise
 * the last word is taken as the last name: right for "Ava Chen", and the only
 * reasonable guess for a student whose roster row is gone.
 */
function nameParts(
  snapshot: string,
  rosterStudent: Student | undefined,
): { firstName: string; lastName: string } {
  if (rosterStudent && formatStudentName(rosterStudent) === snapshot.trim()) {
    return { firstName: rosterStudent.firstName.trim(), lastName: rosterStudent.lastName.trim() };
  }
  const trimmed = snapshot.trim();
  const split = trimmed.lastIndexOf(" ");
  if (split === -1) return { firstName: "", lastName: trimmed };
  return { firstName: trimmed.slice(0, split).trim(), lastName: trimmed.slice(split + 1) };
}

/**
 * The codes the tally picker offers: every active catalog action in picker
 * order, then any code the grid shows that is no longer active -- a retired
 * action can still have history worth counting.
 */
function buildTallyChoices(
  repo: AttendanceRepository,
  legend: AttendanceActionLegendEntry[],
): AttendanceTallyChoice[] {
  const choices: AttendanceTallyChoice[] = repo
    .listStudentActions(false)
    .map((action) => ({ code: action.code, name: action.name }));
  const seen = new Set(choices.map((choice) => choice.code.toUpperCase()));
  for (const entry of legend) {
    if (seen.has(entry.code.toUpperCase())) continue;
    seen.add(entry.code.toUpperCase());
    choices.push({ code: entry.code, name: entry.name });
  }
  return choices;
}

/**
 * The legend under the detail grid: every action the grid actually shows, with
 * its description.
 *
 * `code` and `name` come from the cells, not the catalog, so the legend can
 * never explain a code under a different name than the one printed above it --
 * both are the snapshot taken when the action was recorded. Only `description`
 * is read live, because `RecordedStudentAction` never stored one; an action
 * whose catalog row has since been deleted simply has none.
 *
 * Retired actions are included (`listStudentActions(true)`): a term's grid can
 * legitimately contain a code that has since left the picker, and dropping its
 * description would leave the one code a reader is most likely to query
 * unexplained.
 *
 * Ordered by the catalog's `sequence` so the legend reads in the same order as
 * the picker that produced it. An action missing from the catalog sorts last --
 * it has no sequence to sort on, and it is the least informative line.
 */
function buildActionLegend(
  repo: AttendanceRepository,
  rows: AttendanceDetailRow[],
): AttendanceActionLegendEntry[] {
  // First sighting wins. Every sighting carries the same snapshot, so this
  // picks a representative rather than resolving a conflict.
  const byActionId = new Map<number, AttendanceActionLegendEntry>();
  for (const row of rows) {
    for (const cell of row.cells) {
      for (const action of cell.actions) {
        if (byActionId.has(action.actionId)) continue;
        byActionId.set(action.actionId, {
          actionId: action.actionId,
          code: action.code,
          name: action.name,
          description: "",
        });
      }
    }
  }

  if (byActionId.size === 0) return [];

  const catalog = new Map(repo.listStudentActions(true).map((action) => [action.id, action]));

  for (const entry of byActionId.values()) {
    entry.description = catalog.get(entry.actionId)?.description ?? "";
  }

  // A deleted catalog row sorts after everything present, rather than ahead of
  // it the way a 0 would.
  const sequenceOf = (actionId: number) =>
    catalog.get(actionId)?.sequence ?? Number.MAX_SAFE_INTEGER;

  return [...byActionId.values()].sort(
    (a, b) =>
      sequenceOf(a.actionId) - sequenceOf(b.actionId) ||
      a.code.localeCompare(b.code, undefined, { sensitivity: "base" }),
  );
}

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

/**
 * Rejects an unknown class before reading or writing.
 *
 * Several of the writes below are UPDATEs or INSERTs keyed on `class_id`, so
 * without this a stale id would affect zero rows and report success.
 */
function requireClass(repo: AttendanceRepository, id: number): AttendanceClass {
  const attendanceClass = repo.getClassById(id);
  if (!attendanceClass) throw new Error(`No class with the id ${id}.`);
  return attendanceClass;
}

function requireStudent(repo: AttendanceRepository, id: number): Student {
  const student = repo.getStudentById(id);
  if (!student) throw new Error(`No student with the id ${id}.`);
  return student;
}

function requireStudentAction(repo: AttendanceRepository, id: number): StudentAction {
  const action = repo.getStudentActionById(id);
  if (!action) throw new Error(`No student action with the id ${id}.`);
  return action;
}
