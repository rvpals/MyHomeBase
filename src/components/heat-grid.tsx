"use client";

// A rows × columns heat map: a pinned label column, an optional grouped header
// (days over hours, years over months), and one shaded cell per value.
//
// Pure presentation. Cells arrive with their shade already worked out as a `tone`
// from -1 to 1 (diverging) or 0 to 1 (sequential) — deciding what a value is worth
// on the scale is the caller's job, and in this app the library's.

import { type ReactNode } from "react";

export type HeatGridPalette = "diverging" | "sequential";

export interface HeatGridColumn {
  key: string;
  label: string;
  /** Columns with the same consecutive `group` share a header cell above them. */
  group?: string;
}

export interface HeatGridCell {
  /** -1…1 for diverging, 0…1 for sequential. Null draws an empty cell. */
  tone: number | null;
  /** Printed inside the cell. Gives the value a second encoding besides colour. */
  text?: string;
  /** Native tooltip. */
  title?: string;
  /** Outlined — "look here" on top of the shade, e.g. heavy volume. */
  emphasis?: boolean;
}

export interface HeatGridRow {
  key: string;
  label: ReactNode;
  /** A muted second line under the label. */
  sublabel?: string;
  /** Aligned with `columns`. */
  cells: HeatGridCell[];
}

export interface HeatGridSelection {
  rowKey: string;
  columnIndex: number;
}

export interface HeatGridProps {
  columns: HeatGridColumn[];
  rows: HeatGridRow[];
  palette?: HeatGridPalette;
  /** `wide` fits a printed value; `narrow` fits many columns. */
  cellSize?: "narrow" | "wide";
  /** Heading over the label column. */
  labelHeader?: string;
  selected?: HeatGridSelection;
  /** Fired by a click or tap — on a phone there is no hover, so this is how a cell is read. */
  onCellSelect?: (selection: HeatGridSelection) => void;
  /** The grid's accessible name. */
  ariaLabel: string;
  className?: string;
}

/**
 * The fill for a tone. Exported so a legend can draw the same scale.
 *
 * Mixes a gain/loss hue into the raised paper token rather than using the hue
 * outright, so the grid follows the theme; capped below full strength so the ink
 * printed in a cell stays readable on the darkest fill.
 */
export function heatGridToneColor(tone: number | null, palette: HeatGridPalette = "diverging"): string {
  if (tone === null) return "transparent";
  const strength = Math.round(12 + Math.min(1, Math.abs(tone)) * 58);
  const hue =
    palette === "sequential"
      ? "var(--brass)"
      : tone >= 0
        ? "var(--color-emerald-400)"
        : "var(--color-red-400)";
  if (tone === 0) return "var(--paper-raised)";
  return `color-mix(in oklab, ${hue} ${strength}%, var(--paper-raised))`;
}

/** Runs of consecutive columns sharing a group, for the header row above them. */
function groupSpans(columns: HeatGridColumn[]): { label: string; span: number }[] {
  const spans: { label: string; span: number }[] = [];
  for (const column of columns) {
    const label = column.group ?? "";
    const last = spans[spans.length - 1];
    if (last && last.label === label) last.span += 1;
    else spans.push({ label, span: 1 });
  }
  return spans;
}

export function HeatGrid({
  columns,
  rows,
  palette = "diverging",
  cellSize = "wide",
  labelHeader = "",
  selected,
  onCellSelect,
  ariaLabel,
  className = "",
}: HeatGridProps) {
  const hasGroups = columns.some((column) => column.group);
  const cellWidth = cellSize === "wide" ? "min-w-14" : "min-w-8";

  return (
    <div className={`overflow-x-auto ${className}`}>
      {/* border-separate + 2px spacing is the surface gap between fills. */}
      <table className="border-separate border-spacing-[2px] text-xs" aria-label={ariaLabel}>
        <thead>
          {hasGroups && (
            <tr>
              <th className="sticky left-0 z-10 bg-paper" />
              {groupSpans(columns).map((span, index) => (
                <th
                  key={`${span.label}-${index}`}
                  colSpan={span.span}
                  className="border-b border-line px-1 pb-0.5 text-left font-medium whitespace-nowrap text-muted"
                >
                  {span.label}
                </th>
              ))}
            </tr>
          )}
          <tr>
            <th className="sticky left-0 z-10 bg-paper pr-2 text-left font-medium text-muted">
              {labelHeader}
            </th>
            {columns.map((column) => (
              <th key={column.key} className="px-0.5 text-center font-normal whitespace-nowrap text-muted">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th
                scope="row"
                className="sticky left-0 z-10 bg-paper pr-2 text-left font-normal whitespace-nowrap"
              >
                <div className="font-medium text-ink">{row.label}</div>
                {row.sublabel && (
                  <div className="max-w-36 truncate text-[10px] text-muted max-lg:max-w-24">
                    {row.sublabel}
                  </div>
                )}
              </th>
              {row.cells.map((cell, columnIndex) => {
                const isSelected =
                  selected?.rowKey === row.key && selected.columnIndex === columnIndex;
                return (
                  <td key={columns[columnIndex]?.key ?? columnIndex} className="p-0">
                    <button
                      type="button"
                      title={cell.title}
                      aria-label={cell.title ?? `${columns[columnIndex]?.label ?? ""}: no data`}
                      aria-pressed={isSelected}
                      disabled={cell.tone === null && !cell.title}
                      onClick={() => onCellSelect?.({ rowKey: row.key, columnIndex })}
                      style={{ backgroundColor: heatGridToneColor(cell.tone, palette) }}
                      className={`flex h-8 w-full ${cellWidth} items-center justify-center rounded-sm px-1 tabular-nums text-ink ${
                        cell.tone === null ? "border border-dashed border-line" : ""
                      } ${cell.emphasis ? "ring-2 ring-ink/70 ring-inset" : ""} ${
                        isSelected ? "outline-2 outline-offset-1 outline-brass" : ""
                      }`}
                    >
                      {cell.text}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
