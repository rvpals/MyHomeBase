"use client";

// The table you map a CSV's columns in: one column per CSV header, a field
// dropdown under each, an optional per-column options row, and sample data below
// so you can see what you're mapping.
//
// Pure presentation — it holds no mapping state. The caller owns `mapping` and
// `fieldOptions` and applies every change, because a mapping is domain data that
// gets saved, not view state.

import type { ReactNode } from "react";

const SMALL_INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-2 py-1 text-xs text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

/** One selectable target field. */
export interface CsvMappingField {
  value: string;
  label: string;
}

export interface CsvMappingTableProps {
  /** CSV header cells, in file order. Their index is the mapping key. */
  headers: string[];
  /** Data rows to show under the mapping controls, as parsed (cells may be missing). */
  sampleRows: string[][];
  /** The fields a column may target. The "Ignore" option is added automatically. */
  fields: readonly CsvMappingField[];
  /** Column index (as a string) → target field. Columns absent from this map are ignored. */
  mapping: Record<string, string>;
  /** Raised when a column's field changes. An empty `field` means "ignore this column". */
  onMappingChange: (columnIndex: number, field: string) => void;
  /**
   * Extra control rendered beneath a mapped column's dropdown — a date-format box,
   * a delimiter box, whatever that field needs. Return `null` for fields with no
   * options, and the row collapses to empty for them. Omit to hide the row entirely.
   */
  renderFieldOptions?: (columnIndex: number, field: string) => ReactNode;
  /**
   * Row indexes (into `sampleRows`) the user has dropped. Supply this **and**
   * `onToggleRowExcluded` to turn on per-row exclusion; omit both and the table has
   * no row controls at all.
   */
  excludedRowIndexes?: ReadonlySet<number>;
  /** Raised when a row's remove/restore control is used. */
  onToggleRowExcluded?: (rowIndex: number) => void;
  /**
   * Shown in the row-number column's header. Only meaningful with exclusion on.
   * Defaults to "#".
   */
  rowNumberHeader?: string;
  /**
   * Render the exclusion control as a **tick-box** (ticked = will import)
   * rather than the ×/Undo pair, and put a select-all box in the header.
   *
   * Same state either way — `excludedRowIndexes` is still the source of truth,
   * so a caller can switch presentation without touching its import call. The
   * tick-box reads better when choosing *which* rows to bring in; the ×/Undo
   * reads better when the default is "all of them" and you're removing strays,
   * which is why the Investments importer keeps it.
   */
  selectionStyle?: "remove-button" | "checkbox";
  /** Ticks or clears every row at once. Only used with `selectionStyle="checkbox"`. */
  onToggleAllRows?: (include: boolean) => void;
  /**
   * An extra column of the importer's own, rendered before the CSV's columns — for
   * a decision made per row at import time rather than read from the file (the
   * Stocks importer puts its per-row Type dropdown here). Omit for no extra column.
   */
  extraColumn?: {
    header: string;
    /** Optional control in the header cell, e.g. a "set all rows to…" picker. */
    renderHeaderControl?: () => ReactNode;
    renderCell: (rowIndex: number, row: string[]) => ReactNode;
  };
  /**
   * Row index (into `sampleRows`) → why that row was not imported. Each such row gets
   * a small flag in its row-number cell; hovering it (or tapping it on a phone, which
   * focuses it) shows the reason. Shown only with exclusion on, which owns that cell.
   * Omit for no flags.
   */
  rowFlags?: ReadonlyMap<number, string>;
  className?: string;
}

/**
 * The flag on a row that failed to import, with its reason in a bubble. A button so it
 * takes focus: a tap on a touch screen focuses it, which shows the bubble without hover.
 */
function RowFlag({ rowIndex, reason }: { rowIndex: number; reason: string }) {
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-label={`Row ${rowIndex + 1} was not imported: ${reason}`}
        className="text-xs leading-none text-red-400 focus:outline-none focus-visible:ring-1 focus-visible:ring-red-400 max-lg:p-1"
      >
        ⚑
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-full top-0 z-10 ml-1 hidden w-max max-w-64 whitespace-normal rounded-md border border-line bg-paper-raised px-2 py-1 text-xs text-ink shadow-md group-hover:block group-focus-within:block"
      >
        {reason}
      </span>
    </span>
  );
}

export function CsvMappingTable({
  headers,
  sampleRows,
  fields,
  mapping,
  onMappingChange,
  renderFieldOptions,
  excludedRowIndexes,
  onToggleRowExcluded,
  rowNumberHeader = "#",
  extraColumn,
  selectionStyle = "remove-button",
  onToggleAllRows,
  rowFlags,
  className = "",
}: CsvMappingTableProps) {
  // Both halves are needed for a working control, so one missing turns the feature
  // off rather than rendering a button that does nothing.
  const canExclude = Boolean(excludedRowIndexes && onToggleRowExcluded);
  const useCheckboxes = canExclude && selectionStyle === "checkbox";
  const includedCount = sampleRows.length - (excludedRowIndexes?.size ?? 0);
  const allIncluded = includedCount === sampleRows.length && sampleRows.length > 0;

  return (
    <div className={`overflow-auto rounded-md border border-line ${className}`}>
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-line bg-paper-raised">
            {canExclude && (
              <th className="whitespace-nowrap px-3 py-2 font-medium text-muted" scope="col">
                {useCheckboxes && onToggleAllRows ? (
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={allIncluded}
                      // Neither all nor none: the header box shows the mixed
                      // state rather than lying about being on or off.
                      ref={(node) => {
                        if (node) node.indeterminate = !allIncluded && includedCount > 0;
                      }}
                      onChange={(event) => onToggleAllRows(event.target.checked)}
                      aria-label="Import every row"
                      className="accent-brass"
                    />
                    <span>{rowNumberHeader}</span>
                  </label>
                ) : (
                  rowNumberHeader
                )}
              </th>
            )}
            {extraColumn && (
              <th className="px-3 py-2 font-medium text-brass-dark" scope="col">
                {extraColumn.header}
              </th>
            )}
            {/* Keyed by index, not header text: broker exports do repeat a header
                (and ship blank ones), which would collide on a text key. */}
            {headers.map((header, index) => (
              <th key={index} className="px-3 py-2 font-medium text-muted">
                {header}
              </th>
            ))}
          </tr>
          <tr className="border-b border-line">
            {canExclude && <th className="px-3 py-2" aria-hidden />}
            {extraColumn && (
              <th className="px-3 py-2 align-top font-normal">
                {extraColumn.renderHeaderControl?.()}
              </th>
            )}
            {headers.map((_, index) => (
              <th key={index} className="px-3 py-2 align-top">
                <select
                  value={mapping[String(index)] ?? ""}
                  onChange={(event) => onMappingChange(index, event.target.value)}
                  aria-label={`Field for column ${headers[index] || index + 1}`}
                  className={SMALL_INPUT_CLASS}
                >
                  <option value="">Ignore</option>
                  {fields.map((field) => (
                    <option key={field.value} value={field.value}>
                      {field.label}
                    </option>
                  ))}
                </select>
              </th>
            ))}
          </tr>
          {renderFieldOptions && (
            <tr className="border-b border-line">
              {canExclude && <th className="px-3 py-2" aria-hidden />}
              {extraColumn && <th className="px-3 py-2" aria-hidden />}
              {headers.map((_, index) => (
                <th key={index} className="px-3 py-2 align-top font-normal">
                  {renderFieldOptions(index, mapping[String(index)] ?? "")}
                </th>
              ))}
            </tr>
          )}
        </thead>
        <tbody>
          {sampleRows.map((row, rowIndex) => {
            const isExcluded = Boolean(excludedRowIndexes?.has(rowIndex));
            const flagReason = rowFlags?.get(rowIndex);
            return (
              <tr
                key={rowIndex}
                className={`border-b border-line align-top last:border-b-0 ${
                  isExcluded ? "opacity-40" : ""
                }`}
              >
                {canExclude && useCheckboxes && (
                  <td className="whitespace-nowrap px-3 py-2">
                    <label className="inline-flex items-center gap-1.5 align-middle">
                      <input
                        type="checkbox"
                        // Ticked means "import this row" — the inverse of the
                        // excluded set, which stays the stored shape so the
                        // import call is identical for both presentations.
                        checked={!isExcluded}
                        onChange={() => onToggleRowExcluded?.(rowIndex)}
                        aria-label={`Import row ${rowIndex + 1}`}
                        className="accent-brass"
                      />
                      <span className="font-mono text-xs text-muted">{rowIndex + 1}</span>
                    </label>
                    {/* Outside the label: tapping the flag must not toggle the row. */}
                    {flagReason !== undefined && (
                      <span className="ml-1.5 align-middle">
                        <RowFlag rowIndex={rowIndex} reason={flagReason} />
                      </span>
                    )}
                  </td>
                )}
                {canExclude && !useCheckboxes && (
                  <td className="whitespace-nowrap px-3 py-2">
                    <span className="mr-2 font-mono text-xs text-muted">{rowIndex + 1}</span>
                    <button
                      type="button"
                      onClick={() => onToggleRowExcluded?.(rowIndex)}
                      aria-pressed={isExcluded}
                      aria-label={
                        isExcluded ? `Restore row ${rowIndex + 1}` : `Remove row ${rowIndex + 1}`
                      }
                      title={isExcluded ? "Put this row back" : "Don't import this row"}
                      className={`text-xs font-medium ${
                        isExcluded ? "text-brass-dark hover:underline" : "text-muted hover:text-red-400"
                      }`}
                    >
                      {isExcluded ? "Undo" : "×"}
                    </button>
                    {flagReason !== undefined && (
                      <span className="ml-1.5 align-middle">
                        <RowFlag rowIndex={rowIndex} reason={flagReason} />
                      </span>
                    )}
                  </td>
                )}
                {extraColumn && (
                  <td className="px-3 py-2">{extraColumn.renderCell(rowIndex, row)}</td>
                )}
                {/* Iterate the headers, not the row: a short row would otherwise
                    shift every later cell one column left. */}
                {headers.map((_, cellIndex) => (
                  <td
                    key={cellIndex}
                    className={`max-w-xs truncate px-3 py-2 text-ink ${
                      isExcluded ? "line-through" : ""
                    }`}
                    title={row[cellIndex] ?? ""}
                  >
                    {row[cellIndex] ?? ""}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The input styling the options row should use, so callers don't re-invent it. */
export const CSV_MAPPING_OPTION_INPUT_CLASS = SMALL_INPUT_CLASS;
