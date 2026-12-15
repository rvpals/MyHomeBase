"use client";

// The printable attendance report: pick a class and a date, print the sheet.
//
// Printing goes through the `print-sheet` / `no-print` classes defined in the
// @media print block in globals.css — no per-view print CSS. See design.md.

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import {
  arrangeAttendanceDetailReport,
  attendanceDetailReportToCsv,
  attendanceReportCsvFileName,
  attendanceReportToCsv,
} from "@/lib/attendance";
import type {
  ArrangedAttendanceDetailReport,
  ArrangedAttendanceDetailRow,
  AttendanceActionLegendEntry,
  AttendanceClass,
  AttendanceDetailReport,
  AttendanceDetailViewOptions,
  AttendanceEntry,
  AttendanceNameOrder,
  AttendanceReport,
  AttendanceReportFormat,
} from "@/lib/attendance";
import { EmptyState } from "@/components/empty-state";

const INPUT_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

const LABEL_CLASS = "text-xs font-medium uppercase tracking-wide text-muted";

export function AttendanceReportView({
  classes,
  format,
  report,
  detailReport,
  selectedClassId,
  selectedDate,
  recordedDates,
}: {
  classes: AttendanceClass[];
  /** Which shape to render. The date picker only applies to "brief". */
  format: AttendanceReportFormat;
  /** Undefined when the class/date pair has no saved attendance, or on "detail". */
  report?: AttendanceReport;
  /** The whole-term grid. Only loaded for the "detail" format. */
  detailReport?: AttendanceDetailReport;
  selectedClassId?: number;
  selectedDate: string;
  /** The dates this class has records for, newest first. */
  recordedDates: string[];
}) {
  const router = useRouter();

  // The detail grid's view options. Held here rather than in the URL: they only
  // re-cut a grid already on screen, and they survive switching class because
  // this view stays mounted across the soft navigation.
  const [viewOptions, setViewOptions] = useState<AttendanceDetailViewOptions>({
    sortBy: "last",
    nameOrder: "last",
    tallyCodes: ["EC"],
  });

  const arrangedDetail = useMemo(
    () => (detailReport ? arrangeAttendanceDetailReport(detailReport, viewOptions) : undefined),
    [detailReport, viewOptions],
  );

  function toggleTallyCode(code: string) {
    setViewOptions((current) => {
      const has = current.tallyCodes.some((kept) => kept.toUpperCase() === code.toUpperCase());
      return {
        ...current,
        tallyCodes: has
          ? current.tallyCodes.filter((kept) => kept.toUpperCase() !== code.toUpperCase())
          : [...current.tallyCodes, code],
      };
    });
  }

  // The selection lives in the URL so a report is linkable and survives a
  // refresh — the same reasoning the journal's ?filter= uses.
  function go(
    nextClassId: number | undefined,
    nextDate: string,
    nextFormat: AttendanceReportFormat = format,
  ) {
    const params = new URLSearchParams();
    if (nextClassId) params.set("classId", String(nextClassId));
    params.set("date", nextDate);
    // Omitted when brief so the default shape keeps a clean, shareable URL —
    // ?format=brief and no param at all mean the same thing.
    if (nextFormat !== "brief") params.set("format", nextFormat);
    router.push(`/modules/classroom/report?${params.toString()}`);
  }

  /**
   * Downloads what is on screen. Which report is loaded already encodes the
   * format, so this follows the render rather than re-reading `format` — the
   * two can't disagree that way.
   */
  function handleExport() {
    const file = detailReport
      ? {
          csv: attendanceDetailReportToCsv(detailReport, viewOptions),
          name: attendanceReportCsvFileName(detailReport.className),
        }
      : report
        ? {
            csv: attendanceReportToCsv(report),
            name: attendanceReportCsvFileName(report.className, report.attendanceDate),
          }
        : undefined;
    if (!file) return;

    // Same blob-and-anchor download DataGrid's Export CSV uses.
    const blob = new Blob([file.csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${file.name}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="no-print flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1">
          <span className={LABEL_CLASS}>Class</span>
          <select
            value={selectedClassId ?? ""}
            onChange={(event) =>
              go(event.target.value ? Number(event.target.value) : undefined, selectedDate)
            }
            className={INPUT_CLASS}
          >
            <option value="">Pick a class…</option>
            {classes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className={LABEL_CLASS}>Format</span>
          <select
            value={format}
            onChange={(event) =>
              go(selectedClassId, selectedDate, event.target.value as AttendanceReportFormat)
            }
            className={INPUT_CLASS}
          >
            <option value="brief">Brief</option>
            <option value="detail">Detail</option>
          </select>
        </label>

        {/* The date, session and jump-to pickers belong to the brief sheet: the
            detail grid spans every recorded date, so narrowing to one would
            leave it with a single column. */}
        {format === "brief" && (
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLASS}>Date</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(event) => go(selectedClassId, event.target.value)}
              className={INPUT_CLASS}
            />
          </label>
        )}


        {format === "detail" && (
          <>
            <NameOrderSelect
              label="Sort by"
              value={viewOptions.sortBy}
              onChange={(sortBy) => setViewOptions((current) => ({ ...current, sortBy }))}
            />
            <NameOrderSelect
              label="Show name as"
              value={viewOptions.nameOrder}
              onChange={(nameOrder) => setViewOptions((current) => ({ ...current, nameOrder }))}
              firstLabel="First Last"
              lastLabel="Last, First"
            />
          </>
        )}

        {format === "brief" && recordedDates.length > 0 && (
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLASS}>Days with attendance</span>
            <select
              value={recordedDates.includes(selectedDate) ? selectedDate : ""}
              onChange={(event) => event.target.value && go(selectedClassId, event.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Jump to…</option>
              {recordedDates.map((date) => (
                <option key={date} value={date}>
                  {date}
                </option>
              ))}
            </select>
          </label>
        )}

        {(report ?? detailReport) && (
          <>
            <Button onClick={() => window.print()}>Print</Button>
            <Button variant="secondary" onClick={handleExport}>
              Export CSV
            </Button>
          </>
        )}
      </div>

      {format === "detail" && detailReport && detailReport.tallyChoices.length > 0 && (
        <fieldset className="no-print -mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <legend className={`${LABEL_CLASS} mb-1`}>
            Tally the following additional action code
          </legend>
          {detailReport.tallyChoices.map((choice) => (
            <label
              key={choice.code}
              className="flex items-center gap-1.5 text-sm text-ink"
              title={choice.name}
            >
              <input
                type="checkbox"
                checked={viewOptions.tallyCodes.some(
                  (code) => code.toUpperCase() === choice.code.toUpperCase(),
                )}
                onChange={() => toggleTallyCode(choice.code)}
                className="accent-brass"
              />
              <span className="font-mono font-semibold text-brass-dark">{choice.code}</span>
              <span className="text-muted">{choice.name}</span>
            </label>
          ))}
        </fieldset>
      )}

      {!selectedClassId ? (
        <EmptyState>
          Pick a class to see its report.
        </EmptyState>
      ) : format === "detail" ? (
        !arrangedDetail || arrangedDetail.dates.length === 0 ? (
          <EmptyState>
            No attendance has been taken for this class yet.
          </EmptyState>
        ) : (
          <DetailSheet report={arrangedDetail} />
        )
      ) : !report ? (
        <EmptyState>
          No attendance was taken for this class on {selectedDate}.
        </EmptyState>
      ) : (
        <ReportSheet report={report} />
      )}
    </div>
  );
}

function ReportSheet({ report }: { report: AttendanceReport }) {
  const present = report.entries.filter((entry) => entry.status === "present");
  const absent = report.entries.filter((entry) => entry.status === "absent");

  return (
    <div className="print-sheet rounded-xl border border-line p-6">
      <header>
        <h3 className="font-display text-2xl text-ink">{report.className}</h3>
        <p className="mt-1 text-sm text-muted">
          Attendance for {report.attendanceDate}
          {report.sessionLabel && ` · session ${report.sessionLabel}`} · recorded{" "}
          {report.recordedAt}
        </p>
      </header>

      <div className="mt-4 grid grid-cols-3 gap-4 max-lg:grid-cols-1">
        <StatTile label="Present" value={report.presentCount} />
        <StatTile label="Absent" value={report.absentCount} />
        <StatTile label="Total" value={report.entries.length} />
      </div>

      {/* Only when the session recorded something. A row of zeroes for every
          action the catalog holds would be noise on a printed sheet, and would
          grow every time a teacher added one. */}
      {report.actionTallies.length > 0 && (
        <div className="mt-4">
          <h4 className="font-display text-base text-ink">Actions noted</h4>
          <div className="mt-2 flex flex-wrap gap-2">
            {report.actionTallies.map((tally) => (
              <span
                key={tally.actionId}
                className="rounded-md border border-line px-2 py-1 text-sm text-ink"
                title={tally.name}
              >
                <span className="font-mono font-semibold text-brass-dark">{tally.code}</span>{" "}
                {tally.name} · {tally.count}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="card-grid mt-6 gap-6">
        <NameList title={`Present (${present.length})`} entries={present} />
        <NameList title={`Absent (${absent.length})`} entries={absent} />
      </div>
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-line p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="font-display text-xl text-ink">{value}</p>
    </div>
  );
}

/**
 * One column of names, each with whatever was noted about them.
 *
 * Takes the entries rather than the names now: the codes hang off the same row,
 * and passing two parallel arrays would let them fall out of step. The code chips
 * are text rather than glyphs — this sheet is printed, often in black and white,
 * and a two-letter code survives that where a 12px icon does not.
 */
function NameList({ title, entries }: { title: string; entries: AttendanceEntry[] }) {
  return (
    <section>
      <h4 className="font-display text-base text-ink">{title}</h4>
      {entries.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Nobody.</p>
      ) : (
        <ol className="mt-2 flex flex-col gap-1">
          {entries.map((entry, index) => (
            <li
              key={`${entry.studentId}-${index}`}
              className="flex items-center justify-between gap-2 border-b border-line py-1 text-sm text-ink"
            >
              <span className="min-w-0 truncate">{entry.studentName}</span>
              {entry.actions.length > 0 && (
                <span className="flex shrink-0 gap-1">
                  {entry.actions.map((action) => (
                    <span
                      key={action.actionId}
                      title={action.name}
                      className="rounded bg-brass-soft px-1.5 font-mono text-[11px] font-semibold text-brass-dark"
                    >
                      {action.code}
                    </span>
                  ))}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/**
 * Shortens an ISO date for a column header: `2026-08-25` -> `8/25`.
 *
 * Hand-sliced rather than `toLocaleDateString`, which would need a Date and
 * therefore a timezone -- and an attendance date is a calendar day, not an
 * instant, so constructing one is how a date drifts by one. The year is dropped
 * because a column per day already runs wide; it stays in the row heading and
 * the tooltip.
 */
function shortDate(isoDate: string): string {
  const [, month, day] = isoDate.split("-");
  if (month === undefined || day === undefined) return isoDate;
  return `${Number(month)}/${Number(day)}`;
}

/**
 * The whole-term grid: a row per student, a column per date.
 *
 * NARROW SCREENS: the table cannot reflow -- a term is genuinely wider than a
 * phone -- so it scrolls horizontally inside its own container with the name
 * column pinned left via `sticky`. That keeps the thing you need to read a row
 * (whose row it is) on screen while the dates move under it, which is what makes
 * the grid usable at any width without a second component.
 */
function DetailSheet({ report }: { report: ArrangedAttendanceDetailReport }) {
  const totalsHeading = ["P", "A", ...report.tallyCodes].join(" / ");
  return (
    <div className="print-sheet print-landscape rounded-xl border border-line p-6 max-lg:p-4">
      <header>
        <h3 className="font-display text-2xl text-ink">{report.className}</h3>
        <p className="mt-1 text-sm text-muted">
          Attendance across {report.dates.length}{" "}
          {report.dates.length === 1 ? "day" : "days"} · {report.rows.length}{" "}
          {report.rows.length === 1 ? "student" : "students"}
          {report.dates.length > 0 && ` · ${report.dates[0]} to ${report.dates[report.dates.length - 1]}`}
        </p>
      </header>

      {/* `-mx-*` lets the scroll area reach the card's edges, so a wide grid uses
          the full width rather than scrolling inside a padded box. `print-grid`
          hands the whole table to the print rules in globals.css: ruled cells,
          content-width columns and no scrollbox, so a term fits one landscape
          sheet. */}
      <div className="print-grid mt-4 -mx-6 overflow-x-auto max-lg:-mx-4">
        <table className="w-full border-collapse text-sm">
          {/* The header is the inverted bar: `bg-ink`/`text-paper`, the same
              pair the app uses wherever a strip reads as a header rather than
              as content. Theme tokens, not literal black and white -- on a dark
              theme the pair flips with the theme and the bar stays legible,
              which a hardcoded #000 would not. */}
          <thead className="bg-ink text-paper">
            <tr>
              {/* `left-0` pairs with the body cells below; both need the same
                  offset or the pinned column and its header separate. The
                  background must be `bg-ink` here rather than `bg-paper`: a
                  sticky cell paints over the row scrolling beneath it, so it
                  carries its own copy of whatever its row's background is. */}
              <th className="sticky left-0 z-10 border-r border-line/25 bg-ink px-3 py-2 text-left align-bottom font-semibold text-paper max-lg:px-2">
                Student
              </th>
              {report.dates.map((date) => (
                <th
                  key={date}
                  title={date}
                  scope="col"
                  // The table is `border-collapse`, so this `border-l` and the
                  // pinned column's `border-r` share one rule at that seam
                  // rather than drawing two.
                  // `border-line/25` rather than `border-line`: the rule sits on
                  // the inverted header, where the normal line token is too dark
                  // against `bg-ink` to read as a divider.
                  className="whitespace-nowrap border-l border-line/25 px-2 py-2 text-center font-mono text-xs font-semibold text-paper"
                >
                  {shortDate(date)}
                </th>
              ))}
              <th className="whitespace-nowrap border-l border-line/25 px-3 py-2 text-right font-semibold text-paper">
                {totalsHeading}
              </th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((row) => (
              <DetailRow key={row.studentId} row={row} dates={report.dates} />
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-xs text-muted">
        <span className="font-mono font-semibold text-ink">P</span> present ·{" "}
        <span className="font-mono font-semibold text-ink">A</span> absent ·{" "}
        <span className="font-mono text-muted">&mdash;</span> not enrolled that day.
        Any further codes are the actions noted that day; a day registered more than
        once shows its latest session.
        {report.tallyCodes.length > 0 &&
          ` The last column also counts the days marked ${report.tallyCodes.join(", ")}.`}
      </p>

      <ActionLegend entries={report.actionLegend} />
    </div>
  );
}

/**
 * Decodes the action codes the grid above uses.
 *
 * Only the codes that actually appear are listed (the builder filters), so an
 * empty legend means the term carried no actions at all -- in which case the
 * heading would introduce nothing and the whole block is dropped.
 *
 * NARROW SCREENS: a two-column definition list, which stacks naturally; the
 * description wraps under its own column rather than forcing the sheet wide.
 */
function ActionLegend({ entries }: { entries: AttendanceActionLegendEntry[] }) {
  if (entries.length === 0) return null;

  return (
    <section className="print-legend mt-4 border-t border-line pt-3">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
        Action codes
      </h4>

      <dl className="mt-2 flex flex-col gap-1 text-xs">
        {entries.map((entry) => (
          <div key={entry.actionId} className="flex gap-2">
            <dt className="shrink-0">
              <span className="rounded bg-brass-soft px-1 font-mono text-[10px] font-semibold text-brass-dark">
                {entry.code}
              </span>
            </dt>
            <dd className="text-muted">
              <span className="font-medium text-ink">{entry.name}</span>
              {/* Empty both when the action has no description and when its
                  catalog row is gone -- see AttendanceActionLegendEntry. The
                  name alone is still a usable legend line. */}
              {entry.description && <> &mdash; {entry.description}</>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function DetailRow({ row, dates }: { row: ArrangedAttendanceDetailRow; dates: string[] }) {
  return (
    <tr className="border-b border-line">
      {/* `w-px` plus `whitespace-nowrap` is the shrink-to-fit idiom for a table
          cell: the width is a floor, not a cap, so the column ends up exactly as
          wide as the longest name and the dates start right after it. Previously
          `px-6` and a fixed `max-w-[12rem]` reserved a fixed slab whether the
          names needed it or not, which on a phone spent a third of the screen on
          whitespace. Padding matches the header above, or the pinned column and
          its header misalign. */}
      <th
        scope="row"
        className="sticky left-0 z-10 w-px whitespace-nowrap border-r border-line bg-paper px-3 py-1.5 text-left font-normal text-ink max-lg:px-2"
      >
        {row.displayName}
      </th>

      {row.cells.map((cell, index) => (
        <td
          key={dates[index]}
          className="whitespace-nowrap border-l border-line px-2 py-1.5 text-center align-middle"
        >
          {cell.status === undefined ? (
            // Not enrolled that day. Deliberately not an A -- see
            // AttendanceDetailCell.
            <span className="text-muted" title="Not enrolled on this date">
              &mdash;
            </span>
          ) : (
            <span className="inline-flex items-baseline gap-1">
              {/* A letter, not a colored dot: this sheet gets printed, often in
                  black and white, where a tint carries nothing. */}
              <span
                className={`font-mono text-xs font-semibold ${
                  cell.status === "present" ? "text-ink" : "text-red-400"
                }`}
              >
                {cell.status === "present" ? "P" : "A"}
              </span>
              {cell.actions.map((action) => (
                <span
                  key={action.actionId}
                  title={action.name}
                  className="rounded bg-brass-soft px-1 font-mono text-[10px] font-semibold text-brass-dark"
                >
                  {action.code}
                </span>
              ))}
            </span>
          )}
        </td>
      ))}

      <td className="whitespace-nowrap border-l border-line px-3 py-1.5 text-right font-mono text-xs text-muted">
        {[row.presentCount, row.absentCount, ...row.tallyCounts].join(" / ")}
      </td>
    </tr>
  );
}

/** One of the detail grid's two first-vs-last pickers. Same look as Format. */
function NameOrderSelect({
  label,
  value,
  onChange,
  firstLabel = "First name",
  lastLabel = "Last name",
}: {
  label: string;
  value: AttendanceNameOrder;
  onChange: (next: AttendanceNameOrder) => void;
  firstLabel?: string;
  lastLabel?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className={LABEL_CLASS}>{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as AttendanceNameOrder)}
        className={INPUT_CLASS}
      >
        <option value="last">{lastLabel}</option>
        <option value="first">{firstLabel}</option>
      </select>
    </label>
  );
}
