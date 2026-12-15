/**
 * Whether a student was there.
 *
 * Two stored states, and no "unmarked": the register **starts with nobody
 * marked**, but that is a screen state rather than a stored one — at save time
 * anyone not marked present is written `absent`. So a saved session still
 * accounts for every enrolled student, and "left blank" and "explicitly absent"
 * are deliberately the same fact.
 */
export const ATTENDANCE_STATUSES = ["present", "absent"] as const;

export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

/** A student on the roster, independent of any class. */
export interface Student {
  id: number;
  firstName: string;
  lastName: string;
  /** School-assigned ID. Empty when unrecorded. */
  studentIdentifier: string;
  /** Empty when unrecorded. */
  email: string;
  /** Empty when unrecorded. */
  note: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * One entry in the teacher-editable catalog of things that can be noted about a
 * student on the day — "Late", "Extra Credit".
 *
 * Separate from `AttendanceStatus`, which answers the one question the register
 * exists to answer. An action is orthogonal to it: a student can be present and
 * late, present and earning credit, or present and neither.
 */
export interface StudentAction {
  id: number;
  /** What it is called in the picker. */
  name: string;
  /** The short form a report shows — `L`, `EC`. Unique, case-insensitively. */
  code: string;
  /** Empty when unrecorded. */
  description: string;
  /**
   * A key into `ATTENDANCE_ACTION_ICONS`. Empty, or a key the current set
   * doesn't know, draws nothing — a catalog row can outlive a glyph.
   */
  icon: string;
  /**
   * The mime type of the teacher's uploaded icon, when there is one. Present
   * without the bytes on purpose: the image itself is fetched from
   * `/api/attendance/actions/[id]/icon` (see `AttendanceActionIconRef`) so it
   * never travels with a catalog list. An upload wins over `icon` while it is
   * set; removing it falls back to the built-in glyph.
   */
  iconMimeType?: string;
  /** Order in the picker. Ties break on name. */
  sequence: number;
  /**
   * Whether it appears in the picker. A retired action stays readable in the
   * sessions that already recorded it.
   */
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * One action as it was recorded against a student in a saved session.
 *
 * `code` and `name` are the values captured at save time, not a live lookup —
 * same reasoning as `studentName` below. `actionId` is kept alongside them so a
 * tally across sessions can count the current catalog row even after a rename.
 */
/** An uploaded action icon's bytes. Only the icon-serving route needs these. */
export interface AttendanceActionIconRef {
  data: Buffer;
  mimeType: string;
}

export interface RecordedStudentAction {
  actionId: number;
  code: string;
  name: string;
}

/**
 * The weekdays a class can meet on, as `Date.getDay()` numbers.
 *
 * Monday to Friday only — this is a school timetable, so the picker never offers
 * a weekend. The numbers match `Date.getDay()` (0 = Sunday) so "is this today's
 * class?" is a comparison rather than a lookup.
 */
export const CLASS_WEEKDAYS = [1, 2, 3, 4, 5] as const;

export type ClassWeekday = (typeof CLASS_WEEKDAYS)[number];

/** What the picker and the grid call each weekday, keyed by its number. */
export const CLASS_WEEKDAY_LABELS: Record<ClassWeekday, string> = {
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
};

/**
 * The stored value meaning "no weekday set".
 *
 * Every class predating migration 0080 carries it, and so does one created by
 * the CSV roster importer — an import names a class but says nothing about when
 * it meets. Readable but never writable: `createClassSchema` requires a real
 * 1-5, so a class saved through the form always has a day. A class sitting here
 * is simply never today's class.
 */
export const CLASS_WEEKDAY_UNSET = 0;

/** A class a teacher takes attendance for. */
export interface AttendanceClass {
  id: number;
  name: string;
  /** Empty when unrecorded. */
  description: string;
  /**
   * The weekday it meets on, 1 = Monday to 5 = Friday, or
   * `CLASS_WEEKDAY_UNSET` when never chosen.
   *
   * Not narrowed to `ClassWeekday`, deliberately: the column can hold `0` for
   * any class predating migration 0080, and a type that excluded it would make
   * every such class unrepresentable.
   */
  classWeekday: number;
  /** How many students are enrolled. Derived in SQL, not stored. */
  enrolledCount: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * One student's status within a saved session.
 *
 * `studentName` is the name as it was when attendance was taken, not a live
 * lookup — a report printed last term must keep reading the way it did then.
 */
export interface AttendanceEntry {
  studentId: number;
  studentName: string;
  status: AttendanceStatus;
  /**
   * The actions noted for this student in this session, in catalog order. Empty
   * for most students in most sessions — being late is the exception, not the
   * rule.
   */
  actions: RecordedStudentAction[];
}

/**
 * One saved attendance register: a class, on a date, with a status for every
 * student enrolled at the time.
 *
 * At most one exists per class per date — a unique index enforces it — so saving
 * a day twice updates this record rather than adding another.
 *
 * `className` is denormalized for the same reason as `studentName` above.
 */
export interface AttendanceRecord {
  id: number;
  classId: number;
  className: string;
  /** YYYY-MM-DD. */
  attendanceDate: string;
  /** Full ISO timestamp of the save. */
  recordedAt: string;
  /**
   * `HH:MM` on the **local** clock, from when the register was last saved.
   *
   * Local, not UTC. `attendanceDate` is a local-calendar date, and before
   * migration 0092 this was sliced straight out of the UTC ISO timestamp — which
   * put the two on different clocks and labelled an 11pm register "03:01". See
   * `toLocalTimeLabel`.
   *
   * Stored rather than re-derived so a reader can see when the day's register was
   * last touched without re-parsing a timestamp at every call site.
   */
  sessionLabel: string;
  recordedByUserId: number;
  entries: AttendanceEntry[];
}

/**
 * A class's roster prepared for taking attendance: who is enrolled, and how
 * they were last marked if attendance has already been taken for the date.
 */
export interface AttendanceSheet {
  classId: number;
  className: string;
  attendanceDate: string;
  students: Student[];
  /**
   * The register already saved for this class and date, or `undefined` on a day
   * not yet taken.
   *
   * Not history but **the thing being edited**: the register screen seeds its
   * marks from this, so re-opening a class shows what was saved last time and
   * saving again updates that same record.
   */
  session?: AttendanceRecord;
}

/** The roll-up a report shows for one saved session. */
export interface AttendanceReport {
  /** The register this reports on. One per class per date. */
  recordId: number;
  classId: number;
  className: string;
  attendanceDate: string;
  recordedAt: string;
  sessionLabel: string;
  presentCount: number;
  absentCount: number;
  /** Every student's line, present and absent alike, in roster order. */
  entries: AttendanceEntry[];
  /**
   * How many students picked up each action in this session, in catalog order.
   *
   * Derived from `entries` rather than queried, so it can never disagree with the
   * lines printed underneath it. Only actions that actually occurred appear — a
   * tally of zeroes for every action the catalog holds is noise on a report.
   */
  actionTallies: AttendanceActionTally[];
}

/** One action's count within a session. */
export interface AttendanceActionTally {
  actionId: number;
  code: string;
  name: string;
  count: number;
}

/**
 * The two shapes the report screen can render.
 *
 * `brief` is the printable per-session sheet — present/absent name lists for one
 * day. `detail` is the whole-term grid: a row per student, a column per date.
 * A named union rather than a boolean so a third format doesn't have to reshape
 * the URL, and so the value can be validated at the boundary.
 */
export const ATTENDANCE_REPORT_FORMATS = ["brief", "detail"] as const;

export type AttendanceReportFormat = (typeof ATTENDANCE_REPORT_FORMATS)[number];

/**
 * One student's mark on one date in the detail grid.
 *
 * `status` is `undefined` when that student has **no entry** in that date's
 * session — they weren't enrolled yet, or joined later in the term. That is
 * deliberately distinct from `absent`: `AttendanceRecord` writes a row for every
 * enrolled student precisely so "never taken" and "marked absent" stay different
 * facts, and the grid must not collapse them back together.
 */
export interface AttendanceDetailCell {
  status?: AttendanceStatus;
  /** Codes noted that day, in catalog order. Empty for most cells. */
  actions: RecordedStudentAction[];
}

/** One row of the detail grid: a student, and their mark on every date. */
export interface AttendanceDetailRow {
  studentId: number;
  studentName: string;
  /**
   * The two halves of `studentName`, for sorting and for "Last, First".
   *
   * From the roster when the student's current name still matches the stored
   * snapshot; otherwise (deleted or renamed since) split off the snapshot, the
   * last word being the last name.
   */
  firstName: string;
  lastName: string;
  /** One cell per date in `AttendanceDetailReport.dates`, same order. */
  cells: AttendanceDetailCell[];
  /** Totals across the row, so a reader can scan a term without counting. */
  presentCount: number;
  absentCount: number;
}

/**
 * One action explained under the detail grid, so a reader can decode a column
 * of bare codes without the app in front of them.
 *
 * `code` and `name` are the values the cells themselves carry -- the snapshot
 * taken when the action was recorded, not a live catalog read. A legend built
 * from the current catalog could print a renamed action under a code the grid
 * above shows differently, and a printed sheet has no way to resolve that
 * disagreement.
 *
 * `description` has no snapshot to fall back on: `RecordedStudentAction` never
 * stored one. It is therefore the one field read live from the catalog, and is
 * **empty** both when the action carries no description and when its catalog row
 * has since been deleted. Those collapse together on purpose -- neither gives a
 * reader anything to print.
 */
export interface AttendanceActionLegendEntry {
  actionId: number;
  code: string;
  name: string;
  /** Empty when unrecorded, or when the catalog row is gone. */
  description: string;
}

/**
 * The whole-term grid for one class.
 *
 * One column per date the class was taken. Since migration 0092 a date holds at
 * most one register, so a column is a register rather than a pick among several.
 */
export interface AttendanceDetailReport {
  classId: number;
  className: string;
  /** Every date this class has attendance for, **oldest first** — left to right. */
  dates: string[];
  /**
   * Every student who appears in any session, sorted by name.
   *
   * Built from the sessions rather than from the current roster, so a student who
   * has since been unenrolled still shows the days they attended — the same
   * reasoning that makes `studentName` a stored value rather than a live lookup.
   */
  rows: AttendanceDetailRow[];
  /**
   * The actions that actually appear in `rows`, in catalog order, each with its
   * description -- the legend printed under the grid.
   *
   * Only actions the grid uses are listed. An unused action in the catalog would
   * be a line explaining a code that appears nowhere on the sheet, the same
   * reasoning that keeps `actionTallies` to what occurred.
   */
  actionLegend: AttendanceActionLegendEntry[];
  /**
   * The codes a reader can choose to tally per student: every active catalog
   * action, then any code the grid shows that has since been retired or
   * deleted. Catalog order.
   */
  tallyChoices: AttendanceTallyChoice[];
}

/** One action code offered by "Tally the following additional action code". */
export interface AttendanceTallyChoice {
  code: string;
  name: string;
}

/** Which half of a student's name leads — for sorting, and separately for display. */
export const ATTENDANCE_NAME_ORDERS = ["first", "last"] as const;
export type AttendanceNameOrder = (typeof ATTENDANCE_NAME_ORDERS)[number];

/**
 * How the reader has asked to see the detail grid. A display choice only:
 * nothing about the stored registers changes.
 */
export interface AttendanceDetailViewOptions {
  /** Sort rows by first name (then last) or by last name (then first). */
  sortBy: AttendanceNameOrder;
  /** "Ava Chen" (`first`) or "Chen, Ava" (`last`). */
  nameOrder: AttendanceNameOrder;
  /** Action codes counted per student beside P / A. Matched case-insensitively. */
  tallyCodes: string[];
}

/** One row of the arranged grid: the name as asked for, and a count per tally code. */
export interface ArrangedAttendanceDetailRow extends AttendanceDetailRow {
  displayName: string;
  /** Days carrying each `ArrangedAttendanceDetailReport.tallyCodes` entry, same order. */
  tallyCounts: number[];
}

/** The detail grid after `arrangeAttendanceDetailReport` has applied the view options. */
export interface ArrangedAttendanceDetailReport extends AttendanceDetailReport {
  rows: ArrangedAttendanceDetailRow[];
  /** The tallied codes, de-duplicated, in the order the totals columns show them. */
  tallyCodes: string[];
}

/** One session in a picker: enough to label it, without its entries. */
export interface AttendanceSessionSummary {
  recordId: number;
  attendanceDate: string;
  sessionLabel: string;
  presentCount: number;
  absentCount: number;
}

/**
 * One day of one class, as it reads on a single student's record.
 *
 * Only days the student actually has an entry for are built into this shape --
 * see `StudentClassRecord.days`. So `status` is required here, unlike
 * `AttendanceDetailCell.status`, which is optional precisely because that grid
 * must show a cell for every column whether the student was enrolled or not.
 */
export interface StudentAttendanceDay {
  /** YYYY-MM-DD. */
  attendanceDate: string;
  /** `HH:MM` local, from when the register was last saved. */
  sessionLabel: string;
  status: AttendanceStatus;
  /** Codes noted that day, in catalog order. Empty for most days. */
  actions: RecordedStudentAction[];
}

/**
 * One student's attendance within one class: every day that class took a
 * register and carried this student, plus the totals across them.
 *
 * `className` is read live from the class rather than from the sessions'
 * denormalized `className`. The two can disagree after a rename, and this
 * record is a *current* view of a student rather than a reprint of a past
 * sheet -- the opposite call from `AttendanceRecord`, whose stored names exist
 * so an old report keeps reading the way it did.
 */
export interface StudentClassRecord {
  classId: number;
  className: string;
  /** 1 = Monday to 5 = Friday, or `CLASS_WEEKDAY_UNSET` when never chosen. */
  classWeekday: number;
  /** The days this student has an entry for, newest first. */
  days: StudentAttendanceDay[];
  presentCount: number;
  absentCount: number;
  /**
   * Days present as a share of days recorded, 0-1, or `undefined` when the
   * class has no days for this student.
   *
   * Undefined rather than 0 on purpose: "attended none of the sessions" and
   * "has no sessions yet" are different facts, and a bare 0% would report the
   * second as the first.
   */
  attendanceRate?: number;
}

/**
 * Everything the Individual Student Record shows: who the student is, and one
 * section per class they are enrolled in.
 *
 * Built from **current enrollment**, so a class the student has since left
 * drops off the record even if they have attendance days in it. That is the
 * deliberate counterpart to `AttendanceDetailReport.rows`, which is built from
 * the sessions instead so an unenrolled student still shows on their old
 * class's grid. One answers "what is this class's history", the other "where
 * does this student stand now".
 */
export interface IndividualStudentRecord {
  student: Student;
  /** One per enrolled class, ordered by class name. Empty when enrolled in none. */
  classes: StudentClassRecord[];
  /** Totals across every class in `classes`. */
  presentCount: number;
  absentCount: number;
}
