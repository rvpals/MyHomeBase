"use client";

// Investments → Heat Map. Every held, watched and favorite ticker against the hours,
// months or years, shaded by price move, by volume against usual, or by the two
// multiplied ("interest"). Beside it, the top gainers, losers and most-active.
//
// Presentation only: the action builds the map in `@/lib/ticker-heatmap`, and the
// shade of every cell comes from that library's `cellTone`. Each granularity is
// fetched once and kept for the visit; Refresh fetches the current one again.

import { useCallback, useEffect, useMemo, useState } from "react";
import { BusyOverlay } from "@/components/busy-overlay";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { gainToneClass } from "@/components/gain-tone";
import {
  HeatGrid,
  heatGridToneColor,
  type HeatGridRow,
  type HeatGridSelection,
} from "@/components/heat-grid";
import { ViewModeSwitch, type ViewModeOption } from "@/components/view-mode-switch";
import {
  cellTone,
  heatScaleMax,
  sortHeatMapRows,
  type HeatMap,
  type HeatMapCell,
  type HeatMapColorBy,
  type HeatMapGranularity,
  type HeatMapRow,
  type HeatMapSortBy,
  type HeatMapTickerSourceKind,
} from "@/lib/ticker-heatmap";
import { loadHeatMapAction, type LoadHeatMapActionResult } from "./stock-heatmap-actions";
import { formatPercent } from "./stock-format";

const GRANULARITY_OPTIONS: readonly ViewModeOption<HeatMapGranularity>[] = [
  { key: "hour", label: "By Hour", hint: "Each trading hour of the last five trading days." },
  { key: "month", label: "By Month", hint: "Each of the last twelve months." },
  { key: "year", label: "By Year", hint: "Each of the last five years." },
];

const COLOR_OPTIONS: readonly ViewModeOption<HeatMapColorBy>[] = [
  { key: "change", label: "Price move", hint: "Green up, red down; deeper is a bigger move." },
  { key: "volume", label: "Volume", hint: "Volume against the ticker's usual. Quieter than usual stays blank." },
  { key: "interest", label: "Interest", hint: "Price move × relative volume — a big move on big volume." },
];

const SORT_OPTIONS: readonly ViewModeOption<HeatMapSortBy>[] = [
  { key: "change", label: "Move" },
  { key: "interest", label: "Interest" },
  { key: "volume", label: "Volume" },
  { key: "ticker", label: "Ticker" },
];

const WINDOW_LABEL: Record<HeatMapGranularity, string> = {
  hour: "last 5 trading days",
  month: "last 12 months",
  year: "last 5 years",
};

const SOURCE_LABEL: Record<HeatMapTickerSourceKind, string> = {
  position: "Held",
  watch: "Watch list",
  favorite: "Favorite",
};

/** Relative volume at or above this outlines a cell when the shade shows something else. */
const HEAVY_VOLUME = 2;

const compactNumber = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

function formatTimes(value: number): string {
  return `${value.toFixed(1)}×`;
}

function cellText(cell: HeatMapCell | null, colorBy: HeatMapColorBy): string | undefined {
  if (!cell) return undefined;
  if (colorBy === "volume") return cell.relVolume === null ? undefined : formatTimes(cell.relVolume);
  if (colorBy === "change") return cell.changePct === null ? undefined : formatPercent(cell.changePct, 1);
  if (cell.interest === null) return undefined;
  return `${cell.interest >= 0 ? "+" : "−"}${Math.abs(cell.interest).toFixed(1)}`;
}

function describeCell(cell: HeatMapCell | null): string {
  if (!cell) return "No trading in this period.";
  const parts = [
    cell.changePct === null ? "Move n/a" : `Move ${formatPercent(cell.changePct)}`,
    cell.swingPct === null ? null : `High–low swing ${cell.swingPct.toFixed(2)}%`,
    cell.volume === null ? "Volume n/a" : `Volume ${compactNumber.format(cell.volume)}`,
    cell.relVolume === null ? null : `${formatTimes(cell.relVolume)} usual`,
    cell.interest === null ? null : `Interest ${cell.interest.toFixed(1)}`,
  ];
  return parts.filter(Boolean).join(" · ");
}

function sublabel(row: HeatMapRow): string {
  return row.name ?? row.sources.map((source) => SOURCE_LABEL[source]).join(" · ");
}

function MoverList({
  title,
  rows,
  emptyText,
}: {
  title: string;
  rows: HeatMapRow[];
  emptyText: string;
}) {
  return (
    <section className="rounded-lg border border-line bg-paper-raised p-3">
      <h3 className="mb-2 text-sm font-semibold text-ink">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-xs text-muted">{emptyText}</p>
      ) : (
        <ol className="space-y-1 text-sm">
          {rows.map((row) => (
            <li key={row.ticker} className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 truncate">
                <span className="font-medium text-ink">{row.ticker}</span>
                {row.name && <span className="ml-1 text-xs text-muted">{row.name}</span>}
              </span>
              <span className="shrink-0 tabular-nums">
                <span className={gainToneClass(row.windowChangePct ?? 0)}>
                  {row.windowChangePct === null ? "—" : formatPercent(row.windowChangePct, 1)}
                </span>
                <span className="ml-2 text-xs text-muted">
                  {row.windowRelVolume === null ? "" : `${formatTimes(row.windowRelVolume)} vol`}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Legend({ colorBy, scaleMax }: { colorBy: HeatMapColorBy; scaleMax: number }) {
  const tones = colorBy === "volume" ? [0, 0.25, 0.5, 0.75, 1] : [-1, -0.5, 0, 0.5, 1];
  const palette = colorBy === "volume" ? "sequential" : "diverging";
  const low =
    colorBy === "volume"
      ? "usual"
      : colorBy === "change"
        ? formatPercent(-scaleMax, 1)
        : `−${scaleMax.toFixed(1)}`;
  const high =
    colorBy === "volume"
      ? `${formatTimes(2 ** scaleMax)} usual`
      : colorBy === "change"
        ? formatPercent(scaleMax, 1)
        : `+${scaleMax.toFixed(1)}`;
  return (
    <div className="flex items-center gap-2 text-xs text-muted" aria-label="Colour scale">
      <span>{low}</span>
      <span className="flex gap-0.5">
        {tones.map((tone) => (
          <span
            key={tone}
            className="h-3 w-5 rounded-sm"
            style={{ backgroundColor: heatGridToneColor(tone, palette) }}
          />
        ))}
      </span>
      <span>{high}</span>
      {colorBy !== "volume" && (
        <span className="ml-2 inline-flex items-center gap-1">
          <span className="h-3 w-3 rounded-sm ring-2 ring-ink/70 ring-inset" /> {formatTimes(HEAVY_VOLUME)}+ usual volume
        </span>
      )}
    </div>
  );
}

const INITIAL_GRANULARITY: HeatMapGranularity = "hour";

export function StockHeatMapView() {
  const [granularity, setGranularity] = useState<HeatMapGranularity>(INITIAL_GRANULARITY);
  const [colorBy, setColorBy] = useState<HeatMapColorBy>("change");
  const [sortBy, setSortBy] = useState<HeatMapSortBy>("change");
  const [maps, setMaps] = useState<Partial<Record<HeatMapGranularity, HeatMap>>>({});
  // Starts busy: the first map is fetched on mount.
  const [isBusy, setIsBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<HeatGridSelection | undefined>();

  /** Settle a fetch into state. Only ever called from a promise callback. */
  const applyResult = useCallback((which: HeatMapGranularity, result: LoadHeatMapActionResult) => {
    if (result.ok && result.map) {
      const map = result.map;
      setMaps((current) => ({ ...current, [which]: map }));
    } else {
      setError(result.error ?? "Couldn't build the heat map.");
    }
    setIsBusy(false);
  }, []);

  const fetchMap = useCallback(
    (which: HeatMapGranularity) =>
      loadHeatMapAction({ granularity: which }).then(
        (result) => applyResult(which, result),
        (caught: unknown) =>
          applyResult(which, {
            ok: false,
            error: caught instanceof Error ? caught.message : "Couldn't build the heat map.",
          }),
      ),
    [applyResult],
  );

  function load(which: HeatMapGranularity) {
    setIsBusy(true);
    setError(null);
    void fetchMap(which);
  }

  // The first map. `isBusy` already starts true, so nothing is set before the fetch.
  useEffect(() => {
    void fetchMap(INITIAL_GRANULARITY);
  }, [fetchMap]);

  const map = maps[granularity];

  const rows = useMemo(() => (map ? sortHeatMapRows(map.rows, sortBy) : []), [map, sortBy]);
  const scaleMax = useMemo(() => heatScaleMax(rows, colorBy), [rows, colorBy]);
  const wide = (map?.columns.length ?? 0) <= 12;

  const gridRows: HeatGridRow[] = rows.map((row) => ({
    key: row.ticker,
    label: row.ticker,
    sublabel: sublabel(row),
    cells: row.cells.map((cell, index) => {
      const column = map?.columns[index];
      const heading = [column?.group, column?.label].filter(Boolean).join(" ");
      return {
        tone: cellTone(cell, colorBy, scaleMax),
        // Printed where it fits, so a move reads by its sign and not by colour alone.
        text: wide ? cellText(cell, colorBy) : undefined,
        title: `${row.ticker} · ${heading} — ${describeCell(cell)}`,
        emphasis: colorBy !== "volume" && (cell?.relVolume ?? 0) >= HEAVY_VOLUME,
      };
    }),
  }));

  const selectedRow = selected ? rows.find((row) => row.ticker === selected.rowKey) : undefined;
  const selectedColumn = selected && map ? map.columns[selected.columnIndex] : undefined;
  const selectedCell = selectedRow && selected ? selectedRow.cells[selected.columnIndex] : undefined;

  function changeGranularity(next: HeatMapGranularity) {
    setSelected(undefined);
    setGranularity(next);
    // Each granularity is fetched the first time it's shown; switching back reuses it.
    if (maps[next]) setError(null);
    else load(next);
  }

  const omitted = map ? [...map.skipped, ...map.failures] : [];

  return (
    <div className="space-y-4">
      <BusyOverlay
        isBusy={isBusy}
        message="Building the heat map…"
        detail="Fetching price history for every held, watched and favorite ticker."
        progress="indeterminate"
      />

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <ViewModeSwitch
          options={GRANULARITY_OPTIONS}
          value={granularity}
          onChange={changeGranularity}
          label="View"
          compact="segments"
        />
        <ViewModeSwitch options={COLOR_OPTIONS} value={colorBy} onChange={setColorBy} label="Colour by" />
        <ViewModeSwitch options={SORT_OPTIONS} value={sortBy} onChange={setSortBy} label="Sort" />
        <Button
          variant="secondary"
          size="sm"
          onClick={() => load(granularity)}
          disabled={isBusy}
          className="lg:ml-auto"
        >
          Refresh
        </Button>
      </div>

      {error && (
        <p className="rounded-md border border-red-400/40 px-3 py-2 text-sm text-red-400" role="alert">
          {error}
        </p>
      )}

      {map && map.rows.length === 0 && omitted.length === 0 && (
        <EmptyState>
          No tickers to chart. Add a position, a watch-list row or a favorite, and they&apos;ll appear here.
        </EmptyState>
      )}

      {map && (map.rows.length > 0 || omitted.length > 0) && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <section className="min-w-0 space-y-3 rounded-lg border border-line bg-paper p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Legend colorBy={colorBy} scaleMax={scaleMax} />
              <span className="text-xs text-muted">
                {map.rows.length} tickers · {WINDOW_LABEL[granularity]} · New York time
              </span>
            </div>

            <p className="min-h-5 text-xs text-muted" aria-live="polite">
              {selectedRow && selectedColumn
                ? `${selectedRow.ticker} · ${[selectedColumn.group, selectedColumn.label]
                    .filter(Boolean)
                    .join(" ")} — ${describeCell(selectedCell ?? null)}`
                : "Tap or hover a cell for its move, swing and volume."}
            </p>

            {map.rows.length > 0 && (
              <HeatGrid
                columns={map.columns}
                rows={gridRows}
                palette={colorBy === "volume" ? "sequential" : "diverging"}
                cellSize={wide ? "wide" : "narrow"}
                labelHeader="Ticker"
                selected={selected}
                onCellSelect={setSelected}
                ariaLabel={`Heat map of ${map.rows.length} tickers, ${WINDOW_LABEL[granularity]}`}
              />
            )}

            {omitted.length > 0 && (
              <p className="text-xs text-muted">
                Not shown:{" "}
                {omitted.map((entry) => `${entry.ticker} (${entry.reason})`).join(", ")}
              </p>
            )}
          </section>

          <aside className="space-y-4">
            <MoverList
              title={`Top gainers — ${WINDOW_LABEL[granularity]}`}
              rows={map.gainers}
              emptyText="Nothing gained over this window."
            />
            <MoverList
              title={`Top losers — ${WINDOW_LABEL[granularity]}`}
              rows={map.losers}
              emptyText="Nothing lost over this window."
            />
            <MoverList
              title="Most interest, either way"
              rows={map.mostActive}
              emptyText="No volume figures to rank by."
            />
          </aside>
        </div>
      )}
    </div>
  );
}
