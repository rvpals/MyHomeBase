// The Journal Calendar on a phone — a compact-only screen.
//
// The desktop grid squeezed into 50px cells can't show a readable title or a
// tappable button, so the phone draws a different set of things: a month of day
// numbers and category dots that folds to one week, the open day's entries as a
// two-line list underneath, and everything else (jump, « », the month's photos,
// help) behind the title and ⋯. Mock and decisions:
// docs/mockups/journal-calendar-compact-mockup.html; rules:
// compact-screen-coding-guide.md.
//
// Same props as JournalCalendarView, same state (use-journal-calendar.tsx), same
// selection handlers and dialogs (journal-calendar-parts.tsx). Every date and
// summary decision comes from `@/lib/journal`; this file only draws. Rendered
// instead of the desktop view by JournalCalendarPanel when the layout is compact.

"use client";

import { useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/button";
import { Modal } from "@/components/modal";
import { PhotoOfTheDayButton } from "@/components/photo-of-the-day";
import { SlotIcon } from "@/components/slot-icon";
import { TreeIcon } from "@/components/tree-icons";
import {
  COMPACT_CALENDAR_SCOPES,
  DEFAULT_JOURNAL_DATE_FORMAT,
  JOURNAL_DATE_FORMATS,
  WEEKDAY_LABELS,
  buildWeekGrid,
  calendarCellDots,
  calendarHeatLevel,
  calendarSwipeStep,
  displayEntryTitle,
  endOfMonth,
  formatCalendarDayHeading,
  formatJumpDate,
  isJournalDateFormat,
  maskJumpDate,
  parseJumpDate,
  shiftCalendarAnchor,
  startOfMonth,
  summarizeCalendarRow,
  type CalendarDay,
  type CalendarEntryLabel,
  type CalendarMonth,
  type CompactCalendarScope,
  type JournalDateFormat,
  type JournalEntry,
} from "@/lib/journal";
import {
  DAY_EXPENSES_SLOT,
  DOT_CLASS,
  HEAT_SHADES,
  JUMP_FORMAT_STORAGE_KEY,
  JournalCalendarOverlays,
  JournalDaySelectionDialogs,
  useJournalDaySelection,
  type JournalCalendarViewProps,
  type JournalDaySelection,
} from "./journal-calendar-parts";
import { useJournalCalendar } from "./use-journal-calendar";

/** The 44px square the guide asks of every icon-only button (§5). */
const SQUARE = "!h-11 !w-11 !px-0 !py-0";

const SCOPE_LABELS: Record<CompactCalendarScope, string> = {
  week: "Week",
  month: "Month",
  year: "Year",
};

// --- The folded state: a reader's habit, kept in this browser ----------------
//
// Read through useSyncExternalStore rather than an effect that calls setState:
// the server has no localStorage, so the server snapshot is "unfolded" and the
// client switches after hydration without a mismatch warning.

const FOLDED_STORAGE_KEY = "myhomebase:journal-calendar-compact-folded";
const foldedListeners = new Set<() => void>();

function subscribeFolded(onChange: () => void) {
  foldedListeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    foldedListeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readFolded(): boolean {
  try {
    return window.localStorage.getItem(FOLDED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeFolded(folded: boolean) {
  try {
    window.localStorage.setItem(FOLDED_STORAGE_KEY, folded ? "1" : "0");
  } catch {
    // Private mode or blocked storage: the fold still works for this visit.
  }
  foldedListeners.forEach((listener) => listener());
}

type Sheet = "menu" | "jump" | "help";

export function JournalCalendarViewCompact({
  scope,
  anchor,
  today,
  selectedDate,
  entries,
  categoryIcons,
  tagIcons,
  canSeeExpense = false,
  categoryColors,
  mergeFormOptions,
  taxonomyCombos = [],
}: JournalCalendarViewProps) {
  const calendar = useJournalCalendar({ scope, anchor, today, selectedDate, entries, categoryColors });
  const {
    navigate,
    selectDay,
    monthOrWeekGrid,
    yearGrid,
    title,
    entryCount,
    selectedEntries,
    openEntry,
    setPhotoRequest,
    setExpensesDate,
    setHistoryDate,
    jumpToAdjacentEntry,
    exhausted,
    jumping,
  } = calendar;

  const folded = useSyncExternalStore(subscribeFolded, readFolded, () => false);
  const isFolded = scope === "month" && folded;
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [isSelecting, setIsSelecting] = useState(false);

  // The open day's list state. One hook for whichever day is open: the ticked
  // rows are derived from `selectedEntries`, so moving to another day drops them.
  const selection = useJournalDaySelection({ entries: selectedEntries, mergeFormOptions });

  // Folded, the month shows only the open day's week (or the anchor's). Built
  // from the same entries: the month range the server read always contains the
  // anchor's whole week.
  const foldBase = selectedDate ?? anchor;
  const weekStrip = useMemo(
    () =>
      isFolded
        ? buildWeekGrid({ anchor: foldBase, entries, today, selectedDate, categoryColors })
        : undefined,
    [isFolded, foldBase, entries, today, selectedDate, categoryColors],
  );

  const headingTitle = weekStrip?.title ?? title;
  const headingCount = weekStrip?.entryCount ?? entryCount;

  /** The dots' colours for the open day's rows, by entry id, from the grid labels. */
  const colorById = useMemo(() => {
    const map = new Map<number, CalendarEntryLabel["color"]>();
    for (const week of (weekStrip ?? monthOrWeekGrid)?.weeks ?? []) {
      for (const day of week.days) {
        if (day.date !== selectedDate) continue;
        for (const label of day.entries) map.set(label.id, label.color);
      }
    }
    return map;
  }, [weekStrip, monthOrWeekGrid, selectedDate]);

  function stopSelecting() {
    setIsSelecting(false);
    selection.clearSelection();
  }

  /** ‹ › and a swipe: a week when folded, otherwise the scope's own unit. */
  function step(delta: number) {
    if (isFolded) {
      const next = shiftCalendarAnchor("week", foldBase, delta);
      // The open day travels with the strip, so the list below always belongs to it.
      navigate({ anchor: next, date: next });
    } else {
      navigate({ anchor: shiftCalendarAnchor(scope, anchor, delta) });
    }
    stopSelecting();
  }

  function openDay(day: CalendarDay) {
    stopSelecting();
    // Folded, a tap always opens the day: closing it would leave the strip with
    // nothing to anchor its week to.
    if (isFolded) navigate({ date: day.date, anchor: day.date });
    else selectDay(day);
  }

  function toggleFold() {
    const next = !folded;
    writeFolded(next);
    if (next && selectedDate === undefined) {
      // A folded strip needs an open day: today if it is in this month, else the 1st.
      const start = startOfMonth(anchor);
      const day = today >= start && today <= endOfMonth(anchor) ? today : start;
      navigate({ anchor: day, date: day });
    }
  }

  /** A typed or picked date: show that day open, in the month. */
  function jumpTo(date: string) {
    setSheet(null);
    stopSelecting();
    navigate({ scope: scope === "year" ? "month" : undefined, anchor: date, date });
  }

  return (
    <div className="flex flex-col">
      <CompactHeader
        scope={scope}
        title={headingTitle}
        entryCount={headingCount}
        selection={isSelecting ? selection : undefined}
        onToday={() => {
          stopSelecting();
          navigate({ anchor: today, date: today });
        }}
        onStep={step}
        onOpenJump={() => setSheet("jump")}
        onOpenMenu={() => setSheet("menu")}
        onScope={(next) => {
          stopSelecting();
          navigate({ scope: next });
        }}
        onStopSelecting={stopSelecting}
        onSelectAll={() =>
          selection.setSelectedIds(new Set(selectedEntries.map((entry) => entry.id)))
        }
      />

      {scope === "year" && yearGrid ? (
        <CompactYear
          months={yearGrid.months}
          maxDayEntryCount={yearGrid.maxDayEntryCount}
          onOpenMonth={(month) =>
            navigate({
              scope: "month",
              anchor: `${month.year}-${String(month.month).padStart(2, "0")}-01`,
              date: null,
            })
          }
          onOpenDay={(date) => navigate({ scope: "month", anchor: date, date })}
        />
      ) : null}

      {scope === "week" && monthOrWeekGrid ? (
        <CompactWeek days={monthOrWeekGrid.weeks[0]?.days ?? []} onOpenEntry={openEntry} />
      ) : null}

      {scope === "month" && monthOrWeekGrid ? (
        <>
          <SwipeArea onStep={step}>
            <DotGrid
              days={(weekStrip ?? monthOrWeekGrid).weeks.flatMap((week) => week.days)}
              isFolded={isFolded}
              onOpenDay={openDay}
            />
          </SwipeArea>
          <div className="flex justify-center pb-1">
            <button
              type="button"
              onClick={toggleFold}
              aria-expanded={!isFolded}
              aria-label={isFolded ? "Show the whole month" : "Fold the month to this week"}
              className="flex h-11 flex-col items-center justify-center gap-1 px-8 text-[10px] text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
            >
              <span aria-hidden="true" className="h-1 w-9 rounded-full bg-line" />
              {isFolded ? "show month" : "fold to week"}
            </button>
          </div>

          {selectedDate ? (
            <DayList
              date={selectedDate}
              today={today}
              entries={selectedEntries}
              colorById={colorById}
              selection={selection}
              isSelecting={isSelecting}
              canSeeExpense={canSeeExpense}
              onStartSelecting={() => setIsSelecting(true)}
              onOpenEntry={openEntry}
              onOpenHistory={() => setHistoryDate(selectedDate)}
              onOpenPhotos={() => setPhotoRequest({ kind: "day", date: selectedDate })}
              onOpenExpenses={() => setExpensesDate(selectedDate)}
            />
          ) : (
            <p className="border-t border-line px-4 py-6 text-center text-sm text-muted">
              Tap a day to list its entries.
            </p>
          )}
        </>
      ) : null}

      {sheet === "menu" ? (
        <Modal
          size="sheet"
          title="Calendar"
          onClose={() => setSheet(null)}
          footer={<Button onClick={() => setSheet(null)}>Done</Button>}
        >
          <div className="flex flex-col">
            <MenuItem glyph="⇥" label="Jump to date…" onClick={() => setSheet("jump")} />
            <MenuItem
              glyph="«"
              label="Previous entry"
              note={exhausted.prev === true ? "None earlier" : "Skips empty days"}
              disabled={jumping !== undefined || exhausted.prev === true}
              onClick={() => {
                setSheet(null);
                stopSelecting();
                void jumpToAdjacentEntry("prev");
              }}
            />
            <MenuItem
              glyph="»"
              label="Next entry"
              note={exhausted.next === true ? "None later" : undefined}
              disabled={jumping !== undefined || exhausted.next === true}
              onClick={() => {
                setSheet(null);
                stopSelecting();
                void jumpToAdjacentEntry("next");
              }}
            />
            <div className="my-1 h-px bg-line" />
            <MenuItem
              glyph="▣"
              label="Photos of the month"
              onClick={() => {
                setSheet(null);
                // The anchor's whole month, as the desktop button means it.
                setPhotoRequest({ kind: "range", from: startOfMonth(anchor), to: endOfMonth(anchor) });
              }}
            />
            <MenuItem glyph="?" label="How the calendar works" onClick={() => setSheet("help")} />
          </div>
        </Modal>
      ) : null}

      {sheet === "jump" ? (
        <JumpSheet
          initial={selectedDate ?? anchor}
          today={today}
          onJump={jumpTo}
          onClose={() => setSheet(null)}
        />
      ) : null}

      {sheet === "help" ? (
        <Modal
          size="sheet"
          title="Using the calendar"
          onClose={() => setSheet(null)}
          footer={<Button onClick={() => setSheet(null)}>Done</Button>}
        >
          <ul className="flex list-disc flex-col gap-1.5 pl-4 text-sm text-ink">
            <li>Each dot is one entry, in its category&apos;s colour. A + means more than three.</li>
            <li>Tap a day to list its entries underneath; tap an entry to open it.</li>
            <li>Swipe the grid sideways, or use ‹ ›, to move a month (a week when folded).</li>
            <li>Fold to week gives the list more room. The calendar remembers it.</li>
            <li>Select, then tick entries to Merge, Lock, Unlock or Delete them together.</li>
            <li>Tap the title to jump to a date. ⋯ has « » to skip to the nearest entry.</li>
            <li>In Year, a darker square is a busier day. Tap a month or a day to open it.</li>
            <li>5 Weeks and Display are on the wide-screen calendar only.</li>
          </ul>
        </Modal>
      ) : null}

      <JournalDaySelectionDialogs selection={selection} mergeFormOptions={mergeFormOptions} />
      <JournalCalendarOverlays
        calendar={calendar}
        categoryIcons={categoryIcons}
        tagIcons={tagIcons}
        mergeFormOptions={mergeFormOptions}
        taxonomyCombos={taxonomyCombos}
        canSeeExpense={canSeeExpense}
      />
    </div>
  );
}

// --- Header ------------------------------------------------------------------

function CompactHeader({
  scope,
  title,
  entryCount,
  selection,
  onToday,
  onStep,
  onOpenJump,
  onOpenMenu,
  onScope,
  onStopSelecting,
  onSelectAll,
}: {
  scope: CompactCalendarScope | "weeks";
  title: string;
  entryCount: number;
  /** Present while ticking entries — the header becomes the selection bar. */
  selection?: JournalDaySelection;
  onToday: () => void;
  onStep: (delta: number) => void;
  onOpenJump: () => void;
  onOpenMenu: () => void;
  onScope: (scope: CompactCalendarScope) => void;
  onStopSelecting: () => void;
  onSelectAll: () => void;
}) {
  return (
    // Sticky to the top of the content, as the compact list's toolbar is — never
    // a fixed bar: the bottom edge belongs to the section bar and the player.
    <div className="sticky top-0 z-10 -mx-1 flex flex-col gap-2 border-b border-line bg-paper px-1 pb-2 pt-1">
      {selection ? (
        <SelectionBar selection={selection} onStop={onStopSelecting} onSelectAll={onSelectAll} />
      ) : (
        <>
          <div className="flex items-center gap-1">
            <Button variant="secondary" onClick={onToday} className="!h-11">
              Today
            </Button>
            <div className="flex min-w-0 flex-1 items-center justify-center">
              <button
                type="button"
                onClick={() => onStep(-1)}
                aria-label="Previous"
                className="grid h-11 w-9 shrink-0 place-items-center text-xl text-muted"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={onOpenJump}
                aria-label={`${title}, ${entryCount} entries. Jump to a date`}
                className="min-w-0 px-1 text-center"
              >
                <span className="block truncate font-display text-base font-semibold text-ink">
                  {title}
                  <span aria-hidden="true" className="ml-1 text-[10px] text-muted">
                    ▾
                  </span>
                </span>
                <span className="block text-[11px] text-muted">
                  {entryCount === 1 ? "1 entry" : `${entryCount} entries`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onStep(1)}
                aria-label="Next"
                className="grid h-11 w-9 shrink-0 place-items-center text-xl text-muted"
              >
                ›
              </button>
            </div>
            <Button
              variant="secondary"
              onClick={onOpenMenu}
              ariaLabel="More calendar actions"
              className={SQUARE}
            >
              <span aria-hidden="true" className="text-lg leading-none">
                ⋯
              </span>
            </Button>
          </div>
          <div role="group" aria-label="Calendar range" className="flex overflow-hidden rounded-lg border border-line">
            {COMPACT_CALENDAR_SCOPES.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={scope === option}
                onClick={() => onScope(option)}
                className={`h-11 flex-1 text-sm transition-colors ${
                  scope === option ? "bg-brass font-semibold text-paper" : "bg-paper-raised text-muted"
                }`}
              >
                {SCOPE_LABELS[option]}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function SelectionBar({
  selection,
  onStop,
  onSelectAll,
}: {
  selection: JournalDaySelection;
  onStop: () => void;
  onSelectAll: () => void;
}) {
  const { selectedRows, isBulkBusy, merging, clearSelection, setConfirmLock, setConfirmDelete } =
    selection;
  const count = selectedRows.length;
  return (
    <>
      <div className="flex items-center gap-2">
        <Button variant="secondary" onClick={onStop} ariaLabel="Stop selecting" className={SQUARE}>
          ✕
        </Button>
        <span className="flex-1 font-semibold text-ink">{count} selected</span>
        <Button variant="secondary" onClick={onSelectAll} className="!h-11">
          Select all
        </Button>
      </div>
      <div className="grid grid-cols-4 gap-2">
        <Button
          variant="secondary"
          disabled={isBulkBusy || count < 2}
          title={count < 2 ? "Tick two or more entries to merge them" : undefined}
          onClick={() => void merging.start(selectedRows, clearSelection)}
          className="!h-11 justify-center"
        >
          Merge
        </Button>
        <Button
          variant="secondary"
          disabled={isBulkBusy || count === 0}
          onClick={() => setConfirmLock({ isLocked: true })}
          className="!h-11 justify-center"
        >
          Lock
        </Button>
        <Button
          variant="secondary"
          disabled={isBulkBusy || count === 0}
          onClick={() => setConfirmLock({ isLocked: false })}
          className="!h-11 justify-center"
        >
          Unlock
        </Button>
        <Button
          variant="danger"
          disabled={isBulkBusy || count === 0}
          onClick={() => setConfirmDelete(true)}
          className="!h-11 justify-center"
        >
          Delete
        </Button>
      </div>
    </>
  );
}

// --- Month grid (dots) -------------------------------------------------------

/**
 * Turns a sideways drag into ‹ / ›. A swipe that stepped also swallows the click
 * that follows it, so lifting a finger over a day doesn't open that day too.
 */
function SwipeArea({ onStep, children }: { onStep: (delta: number) => void; children: ReactNode }) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const swallowClick = useRef(false);
  return (
    <div
      className="touch-pan-y select-none"
      onPointerDown={(event) => {
        start.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerUp={(event) => {
        const origin = start.current;
        start.current = null;
        if (!origin) return;
        const delta = calendarSwipeStep(event.clientX - origin.x, event.clientY - origin.y);
        if (delta !== 0) {
          swallowClick.current = true;
          onStep(delta);
        }
      }}
      onPointerCancel={() => {
        start.current = null;
      }}
      onClickCapture={(event) => {
        if (swallowClick.current) {
          swallowClick.current = false;
          event.stopPropagation();
          event.preventDefault();
        }
      }}
    >
      {children}
    </div>
  );
}

function DotGrid({
  days,
  isFolded,
  onOpenDay,
}: {
  days: CalendarDay[];
  isFolded: boolean;
  onOpenDay: (day: CalendarDay) => void;
}) {
  return (
    <div className="pt-2">
      <div className="grid grid-cols-7 pb-1 text-center text-[10.5px] uppercase tracking-wide text-muted">
        {WEEKDAY_LABELS.map((label) => (
          <span key={label}>{label.slice(0, 1)}</span>
        ))}
      </div>
      <div role="grid" aria-label={isFolded ? "Week" : "Month"} className="grid grid-cols-7 gap-y-0.5">
        {days.map((day) => (
          <DotCell key={day.date} day={day} onOpen={() => onOpenDay(day)} />
        ))}
      </div>
    </div>
  );
}

function DotCell({ day, onOpen }: { day: CalendarDay; onOpen: () => void }) {
  const dots = calendarCellDots(day.entries);
  const count = day.entries.length;
  return (
    <button
      type="button"
      role="gridcell"
      aria-selected={day.isSelected}
      aria-label={`${day.date}, ${count === 1 ? "1 entry" : `${count} entries`}`}
      onClick={onOpen}
      className={`flex h-12 flex-col items-center gap-1 rounded-lg pt-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass ${
        day.isSelected ? "bg-brass-soft ring-2 ring-inset ring-brass" : ""
      }`}
    >
      <span
        className={`grid h-7 w-7 place-items-center rounded-full font-display text-[15px] leading-none ${
          day.isToday
            ? "bg-brass font-semibold text-paper"
            : day.isCurrentPeriod
              ? "text-ink"
              : "text-muted opacity-60"
        }`}
      >
        {day.dayOfMonth}
      </span>
      <span aria-hidden="true" className="flex h-1.5 items-center gap-[3px]">
        {dots.colors.map((color, index) => (
          <span key={index} className={`h-1.5 w-1.5 rounded-full ${DOT_CLASS[color]}`} />
        ))}
        {dots.overflow > 0 ? (
          <span className="text-[9px] font-bold leading-none text-muted">+</span>
        ) : null}
      </span>
    </button>
  );
}

// --- The open day's list -----------------------------------------------------

function DayList({
  date,
  today,
  entries,
  colorById,
  selection,
  isSelecting,
  canSeeExpense,
  onStartSelecting,
  onOpenEntry,
  onOpenHistory,
  onOpenPhotos,
  onOpenExpenses,
}: {
  date: string;
  today: string;
  entries: JournalEntry[];
  colorById: Map<number, CalendarEntryLabel["color"]>;
  selection: JournalDaySelection;
  isSelecting: boolean;
  canSeeExpense: boolean;
  onStartSelecting: () => void;
  onOpenEntry: (id: number) => void;
  onOpenHistory: () => void;
  onOpenPhotos: () => void;
  onOpenExpenses: () => void;
}) {
  const { selectedIds, toggleEntry, error, notice } = selection;
  return (
    <section className="border-t border-line">
      <div className="flex items-center gap-1 py-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-[15px] font-semibold text-ink">
            {formatCalendarDayHeading(date)}
          </h3>
          <p className="text-xs text-muted">
            {entries.length === 1 ? "1 entry" : `${entries.length} entries`}
            {entries.length > 0 && !isSelecting ? (
              <>
                {" · "}
                <button
                  type="button"
                  onClick={onStartSelecting}
                  className="py-1 font-medium text-brass"
                >
                  Select
                </button>
              </>
            ) : null}
          </p>
        </div>
        {/* Row actions for the open day, not places — bare icons, as the desktop
            day panel's are; the $ keeps its slot. */}
        <Button
          variant="secondary"
          onClick={onOpenHistory}
          ariaLabel="Today in history — this date in every year"
          className={SQUARE}
        >
          <TreeIcon name="history" className="h-4 w-4" />
        </Button>
        <PhotoOfTheDayButton
          hint={`Photos from ${date}`}
          onOpen={onOpenPhotos}
          className="!h-11 !w-11 rounded-lg border border-line bg-paper-raised"
        />
        {canSeeExpense ? (
          <Button
            variant="secondary"
            onClick={onOpenExpenses}
            ariaLabel="Expenses around this date"
            className={SQUARE}
          >
            <SlotIcon slot={DAY_EXPENSES_SLOT} className="h-4 w-4" />
          </Button>
        ) : null}
        <Button href={`/modules/journal/new-entry?date=${date}`} className="!h-11">
          + New
        </Button>
      </div>

      {error ? <p className="pb-2 text-sm text-red-400">{error}</p> : null}
      {notice && !error ? <p className="pb-2 text-sm text-muted">{notice}</p> : null}

      {entries.length === 0 ? (
        <div className="flex flex-col items-center gap-3 border-t border-line px-4 py-6 text-center text-sm text-muted">
          <p>
            {date > today
              ? "Nothing written yet — this day hasn't happened."
              : "Nothing written on this day."}
          </p>
          <Button variant="secondary" onClick={onOpenHistory} className="!h-11">
            <TreeIcon name="history" className="h-4 w-4" />
            What happened on this date before?
          </Button>
        </div>
      ) : (
        <ul className="flex flex-col border-t border-line">
          {entries.map((entry) => (
            <DayRow
              key={entry.id}
              entry={entry}
              color={colorById.get(entry.id) ?? ""}
              isSelecting={isSelecting}
              isTicked={selectedIds.has(entry.id)}
              onPress={() => (isSelecting ? toggleEntry(entry.id) : onOpenEntry(entry.id))}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function DayRow({
  entry,
  color,
  isSelecting,
  isTicked,
  onPress,
}: {
  entry: JournalEntry;
  color: CalendarEntryLabel["color"];
  isSelecting: boolean;
  isTicked: boolean;
  onPress: () => void;
}) {
  const shownTitle = displayEntryTitle(entry.title, entry.isEncrypted);
  const secondLine = summarizeCalendarRow(entry);
  return (
    <li className="border-b border-line">
      <button
        type="button"
        onClick={onPress}
        aria-pressed={isSelecting ? isTicked : undefined}
        className={`flex min-h-[58px] w-full items-center gap-3 px-1 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brass ${
          isTicked ? "bg-brass-soft" : "active:bg-paper-raised"
        }`}
      >
        {isSelecting ? (
          <span
            aria-hidden="true"
            className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 text-xs font-bold ${
              isTicked ? "border-brass bg-brass text-paper" : "border-muted"
            }`}
          >
            {isTicked ? "✓" : ""}
          </span>
        ) : null}
        <span aria-hidden="true" className={`w-1 self-stretch rounded-full ${DOT_CLASS[color]}`} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-baseline gap-1.5">
            {entry.time === "" ? null : (
              <span className="shrink-0 font-mono text-xs text-muted">{entry.time.slice(0, 5)}</span>
            )}
            {entry.isPinned ? (
              <TreeIcon name="pushpin" className="h-3 w-3 shrink-0 self-center text-brass-dark" />
            ) : null}
            {entry.isLocked ? (
              <TreeIcon name="lock" className="h-3 w-3 shrink-0 self-center text-muted" />
            ) : null}
            <span
              className={`truncate text-sm font-semibold ${entry.isEncrypted ? "text-muted" : "text-ink"}`}
            >
              {shownTitle.trim() === "" ? "(untitled)" : shownTitle}
            </span>
            {entry.isPinned ? <span className="sr-only">Pinned.</span> : null}
            {entry.isLocked ? <span className="sr-only">Locked.</span> : null}
          </span>
          {secondLine === "" ? null : (
            <span className="block truncate text-xs text-muted">{secondLine}</span>
          )}
        </span>
        {isSelecting ? null : (
          <span aria-hidden="true" className="shrink-0 text-muted">
            ›
          </span>
        )}
      </button>
    </li>
  );
}

// --- Week: the seven days, top to bottom -------------------------------------

function CompactWeek({
  days,
  onOpenEntry,
}: {
  days: CalendarDay[];
  onOpenEntry: (id: number) => void;
}) {
  return (
    <div className="flex flex-col">
      {days.map((day) => (
        <div key={day.date} className="flex gap-3 border-b border-line py-2">
          <div className="w-11 shrink-0 pt-1 text-center">
            <span className="block text-[10.5px] uppercase tracking-wide text-muted">
              {WEEKDAY_LABELS[day.dayOfWeek]}
            </span>
            <span
              className={`inline-grid h-8 w-8 place-items-center rounded-full font-display text-[17px] ${
                day.isToday ? "bg-brass text-paper" : "text-ink"
              }`}
            >
              {day.dayOfMonth}
            </span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            {day.entries.length === 0 ? (
              // The thin line for an empty day: it stays, so the week keeps its
              // shape, and its + starts an entry dated that day.
              <div className="flex min-h-11 items-center justify-between text-[13px] text-muted">
                <span>Nothing written</span>
                <Link
                  href={`/modules/journal/new-entry?date=${day.date}`}
                  aria-label={`New entry on ${day.date}`}
                  className="grid h-11 w-11 place-items-center text-muted"
                >
                  <TreeIcon name="plus" className="h-4 w-4" />
                </Link>
              </div>
            ) : (
              day.entries.map((label) => (
                <button
                  key={label.id}
                  type="button"
                  onClick={() => onOpenEntry(label.id)}
                  className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-line bg-paper-raised px-2.5 py-1.5 text-left"
                >
                  <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${DOT_CLASS[label.color]}`} />
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-1">
                      {label.isPinned ? (
                        <TreeIcon name="pushpin" className="h-3 w-3 shrink-0 text-brass-dark" />
                      ) : null}
                      {label.isLocked ? <TreeIcon name="lock" className="h-3 w-3 shrink-0 text-muted" /> : null}
                      <span className="truncate text-[13px] font-semibold text-ink">
                        {label.title.trim() === "" ? "(untitled)" : label.title}
                      </span>
                    </span>
                    {label.time === "" ? null : (
                      <span className="block text-[11px] text-muted">{label.time.slice(0, 5)}</span>
                    )}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// --- Year: twelve heatmaps, three across -------------------------------------

function CompactYear({
  months,
  maxDayEntryCount,
  onOpenMonth,
  onOpenDay,
}: {
  months: CalendarMonth[];
  maxDayEntryCount: number;
  onOpenMonth: (month: CalendarMonth) => void;
  onOpenDay: (date: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2 pt-3">
      <div className="grid grid-cols-3 gap-2">
        {months.map((month) => (
          <div key={month.month} className="rounded-lg border border-line bg-paper-raised p-1.5">
            <button
              type="button"
              onClick={() => onOpenMonth(month)}
              aria-label={`Open ${month.label}, ${month.entryCount} entries`}
              className="flex h-8 w-full items-baseline justify-between px-0.5"
            >
              <span className="font-display text-[13px] font-semibold text-ink">{month.label.slice(0, 3)}</span>
              <span className="text-[10px] text-muted">{month.entryCount}</span>
            </button>
            <div className="grid grid-cols-7 gap-[1.5px]">
              {month.weeks.flatMap((week) =>
                week.days.map((day) =>
                  day.isCurrentPeriod ? (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => onOpenDay(day.date)}
                      aria-label={`${day.date}, ${day.entries.length} entries`}
                      className={`aspect-square rounded-[2px] ${
                        HEAT_SHADES[calendarHeatLevel(day.entries.length, maxDayEntryCount)]
                      } ${day.isToday ? "ring-1 ring-inset ring-ink" : ""}`}
                    />
                  ) : (
                    <span key={day.date} aria-hidden="true" className="aspect-square" />
                  ),
                ),
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-end gap-1 text-[11px] text-muted">
        <span aria-hidden="true" className="flex items-center gap-1">
          Less
          {HEAT_SHADES.map((shade) => (
            <span key={shade} className={`h-2.5 w-2.5 rounded-[3px] border border-line ${shade}`} />
          ))}
          More
        </span>
        <span>
          {" · "}
          {maxDayEntryCount === 0 ? "No entries this year" : `busiest day ${maxDayEntryCount}`}
        </span>
      </div>
    </div>
  );
}

// --- Sheets ------------------------------------------------------------------

function MenuItem({
  glyph,
  label,
  note,
  disabled = false,
  onClick,
}: {
  glyph: string;
  label: string;
  note?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-12 w-full items-center gap-3 rounded-lg px-2 text-left text-sm text-ink active:bg-brass-soft disabled:opacity-40"
    >
      <span aria-hidden="true" className="w-6 text-center text-base text-brass">
        {glyph}
      </span>
      {label}
      {note ? <span className="ml-auto text-xs text-muted">{note}</span> : null}
    </button>
  );
}

/**
 * Jump to a date, as a sheet: the typed box read in an explicit format (the
 * reliable path) and the phone's own date picker (the quick one). The format is
 * shared with the desktop Jump control through the same storage key.
 */
function JumpSheet({
  initial,
  today,
  onJump,
  onClose,
}: {
  initial: string;
  today: string;
  onJump: (date: string) => void;
  onClose: () => void;
}) {
  // Read once, when the sheet opens — it only ever mounts on the client, after a tap.
  const [format, setFormat] = useState<JournalDateFormat>(() => {
    try {
      const stored = window.localStorage.getItem(JUMP_FORMAT_STORAGE_KEY);
      return stored && isJournalDateFormat(stored) ? stored : DEFAULT_JOURNAL_DATE_FORMAT;
    } catch {
      return DEFAULT_JOURNAL_DATE_FORMAT;
    }
  });
  const [text, setText] = useState(() => formatJumpDate(initial, format));
  const [error, setError] = useState<string | undefined>(undefined);

  function chooseFormat(next: JournalDateFormat) {
    // Keep the same day in the box, re-rendered in the new order.
    const parsed = parseJumpDate(text, format);
    setFormat(next);
    try {
      window.localStorage.setItem(JUMP_FORMAT_STORAGE_KEY, next);
    } catch {
      // Blocked storage: the format holds for this visit only.
    }
    setText(parsed.ok ? formatJumpDate(parsed.date, next) : "");
    setError(undefined);
  }

  function submit() {
    const parsed = parseJumpDate(text, format);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    onJump(parsed.date);
  }

  const parsedText = parseJumpDate(text, format);

  return (
    <Modal
      size="sheet"
      title="Jump to date"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={() => onJump(today)}>
            Today
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit}>Go</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <input
            type="text"
            inputMode="numeric"
            enterKeyHint="go"
            aria-label="Date"
            aria-describedby="journal-jump-sheet-hint"
            value={text}
            placeholder={format}
            onChange={(event) => {
              setText(maskJumpDate(event.target.value, format));
              setError(undefined);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submit();
              }
            }}
            className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-paper px-3 text-base text-ink placeholder:text-muted"
          />
          <select
            aria-label="Date format"
            value={format}
            onChange={(event) => chooseFormat(event.target.value as JournalDateFormat)}
            className="h-11 rounded-lg border border-line bg-paper px-2 text-sm text-ink"
          >
            {JOURNAL_DATE_FORMATS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
        <p
          id="journal-jump-sheet-hint"
          className={`text-xs ${error ? "text-red-400" : "text-muted"}`}
        >
          {error ?? `Type a date as ${format}, or pick one below.`}
        </p>
        <input
          type="date"
          aria-label="Pick a date"
          value={parsedText.ok ? parsedText.date : ""}
          onChange={(event) => {
            if (event.target.value !== "") onJump(event.target.value);
          }}
          className="h-11 rounded-lg border border-line bg-paper px-3 text-base text-ink"
        />
      </div>
    </Modal>
  );
}
