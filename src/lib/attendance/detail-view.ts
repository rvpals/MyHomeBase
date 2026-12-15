import { formatStudentName } from "./attendance";
import { attendanceDetailViewOptionsSchema, type AttendanceDetailViewOptionsInput } from "./schema";
import type {
  ArrangedAttendanceDetailReport,
  ArrangedAttendanceDetailRow,
  AttendanceDetailReport,
  AttendanceDetailRow,
  AttendanceNameOrder,
} from "./types";

/**
 * Applies the reader's view options to a detail grid: the sort, how names
 * read, and which action codes are counted per student.
 *
 * Pure, so the screen, its CSV export and the CLI all arrange a grid the same
 * way. `{}` is the default view: last name first for both sort and display,
 * tallying `EC`.
 *
 * A tally counts **days**, not marks: a day carrying the code counts once. Codes
 * match case-insensitively and a repeated code is tallied once; a code the grid
 * never shows still gets its column, at zero, so the sheet says "none" rather
 * than silently dropping what was asked for.
 */
export function arrangeAttendanceDetailReport(
  report: AttendanceDetailReport,
  options: AttendanceDetailViewOptionsInput = {},
): ArrangedAttendanceDetailReport {
  const { sortBy, nameOrder, tallyCodes } = attendanceDetailViewOptionsSchema.parse(options);

  const codes: string[] = [];
  for (const code of tallyCodes) {
    if (!codes.some((kept) => kept.toUpperCase() === code.toUpperCase())) codes.push(code);
  }

  const rows: ArrangedAttendanceDetailRow[] = report.rows
    .map((row) => ({
      ...row,
      displayName: displayNameOf(row, nameOrder),
      tallyCounts: codes.map(
        (code) =>
          row.cells.filter((cell) =>
            cell.actions.some((action) => action.code.toUpperCase() === code.toUpperCase()),
          ).length,
      ),
    }))
    .sort((a, b) => compareRows(a, b, sortBy));

  return { ...report, rows, tallyCodes: codes };
}

function displayNameOf(row: AttendanceDetailRow, nameOrder: AttendanceNameOrder): string {
  // First-name order is the stored snapshot itself, so it prints exactly as
  // recorded; only the last-name form needs rebuilding from the parts.
  if (nameOrder === "first") return row.studentName;
  return formatStudentName({ firstName: row.firstName, lastName: row.lastName }, true);
}

/** Primary name, then the other, then id -- so equal names never swap between runs. */
function compareRows(
  a: AttendanceDetailRow,
  b: AttendanceDetailRow,
  sortBy: AttendanceNameOrder,
): number {
  const keys = (row: AttendanceDetailRow) =>
    sortBy === "last" ? [row.lastName, row.firstName] : [row.firstName, row.lastName];
  const [a1, a2] = keys(a);
  const [b1, b2] = keys(b);
  return (
    a1.localeCompare(b1, undefined, { sensitivity: "base" }) ||
    a2.localeCompare(b2, undefined, { sensitivity: "base" }) ||
    a.studentId - b.studentId
  );
}
