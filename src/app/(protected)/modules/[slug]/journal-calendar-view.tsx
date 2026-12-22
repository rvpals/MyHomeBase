// The Journal Calendar screen: a month, week or year grid of entry titles, the
// clicked day's entries listed beneath it, and a Jump control.
//
// Presentation only. Every date computation — grid shape, padding, ‹ › stepping,
// the 30-character title elision, parsing a typed date — comes from
// `@/lib/journal`'s calendar module, so this file holds no arithmetic. What
// remains here is markup, the URL writes, and view state (which day's entries
// are open, whether the Jump popover is showing).
//
// The scope, the anchor and the selected day live in the URL rather than in
// state, so a particular month with a day open is linkable and survives a
// refresh — modules.md step 8. Navigation is a router push, and the server
// re-reads the range.

"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useDismissable } from "@/components/use-dismissable";
import Link from "next/link";
import { Button } from "@/components/button";
import { Comments } from "@/components/comments";
import { FullscreenStage } from "@/components/fullscreen-stage";
import { PhotoOfTheDayButton } from "@/components/photo-of-the-day";
import { SlotIcon } from "@/components/slot-icon";
import { useIsCompact } from "@/components/viewport-context";
import {
  CALENDAR_CELL_TITLE_LIMIT,
  CALENDAR_CELL_TITLE_LIMIT_COMPACT,
  CALENDAR_CELL_TITLE_LIMIT_DISPLAY,
  DEFAULT_JOURNAL_DATE_FORMAT,
  ENCRYPTED_TITLE_PLACEHOLDER,
  JOURNAL_DATE_FORMATS,
  WEEKDAY_LABELS,
  calendarEntryIconCategory,
  calendarHeatLevel,
  endOfMonth,
  formatCalendarDayHeading,
  formatJumpDate,
  isJournalDateFormat,
  maskJumpDate,
  parseJumpDate,
  shiftCalendarAnchor,
  startOfMonth,
  type CalendarCategoryColors,
  type CalendarDay,
  type CalendarWeek,
  type JournalCalendarScope,
  type AdjacentEntryDirection,
  type JournalDateFormat,
  type JournalEntry,
} from "@/lib/journal";
import type { MergeFormOptions } from "./journal-merge-flow";
import {
  DAY_EXPENSES_SLOT,
  DOT_CLASS,
  HEAT_SHADES,
  JUMP_FORMAT_STORAGE_KEY,
  JournalCalendarOverlays,
  JournalDaySelectionDialogs,
  useJournalDaySelection,
  type JournalCalendarViewProps,
} from "./journal-calendar-parts";
import { useJournalCalendar } from "./use-journal-calendar";
import { TaxonomyChipRow, TaxonomyIcon } from "@/components/taxonomy-icon";
import { TreeIcon } from "@/components/tree-icons";

// The props type, the tint and heat lookups, the open day's selection and the
// dialogs live in journal-calendar-parts.tsx, shared with the phone layout.
export type { JournalCalendarViewProps } from "./journal-calendar-parts";

/**
 * How often Display mode re-reads the period from the server. A wall display is
 * left up for hours: this is what makes a new entry appear without a touch, and
 * moves "today" (and the rolling 5-week window) on at midnight.
 */
const DISPLAY_REFRESH_MS = 15 * 60 * 1000;

export function JournalCalendarView({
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
    router,
    setPhotoRequest,
    setExpensesDate,
    setHistoryDate,
    exhausted,
    jumping,
    monthOrWeekGrid,
    yearGrid,
    title,
    entryCount,
    selectedEntries,
    navigate,
    selectDay,
    jumpToAdjacentEntry,
    openEntry,
  } = calendar;
  const isCompact = useIsCompact();


  /** Whether the grid is on the fullscreen Display stage. */
  const [isDisplay, setIsDisplay] = useState(false);

  // While on the Display stage, re-read the period every 15 minutes. A server
  // refresh rather than a client clock: "today" and the entries both come from
  // the server, so this is the one call that brings both up to date.
  useEffect(() => {
    if (!isDisplay) return;
    const timer = window.setInterval(() => router.refresh(), DISPLAY_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [isDisplay, router]);

  const cellTitleLimit = isCompact ? CALENDAR_CELL_TITLE_LIMIT_COMPACT : CALENDAR_CELL_TITLE_LIMIT;

  return (
    // `relative` anchors the ambient glow. Deliberately not `isolate`: that would
    // trap every dialog this screen raises beneath the app's navigation.
    <div className="relative flex flex-col gap-6">
      <div aria-hidden="true" className="jcal-ambient" />
      <CalendarToolbar
        scope={scope}
        anchor={anchor}
        today={today}
        title={title}
        entryCount={entryCount}
        onScope={(nextScope) => navigate({ scope: nextScope })}
        onStep={(delta) => navigate({ anchor: shiftCalendarAnchor(scope, anchor, delta) })}
        onToday={() => navigate({ anchor: today, date: today })}
        onPhotosOfPeriod={() =>
          // The whole month the anchor falls in, not the grid's padded span: a reader
          // pressing this on August wants August, not the last days of July that the
          // 6×7 grid happens to show. Both bounds come from the library.
          setPhotoRequest({
            kind: "range",
            from: startOfMonth(anchor),
            to: endOfMonth(anchor),
          })
        }
        onJump={(date) => {
          // A jump both moves the period and opens that day — typing a date is
          // asking "what did I write then?", not just "show me that month".
          navigate({ anchor: date, date });
        }}
        onJumpToEntry={(direction) => void jumpToAdjacentEntry(direction)}
        jumping={jumping}
        exhausted={exhausted}
        onDisplay={() => setIsDisplay(true)}
      />

      {monthOrWeekGrid ? (
        <TiltBoard>
          <MonthGrid
            weeks={monthOrWeekGrid.weeks}
            categoryIcons={categoryIcons}
            cellTitleLimit={cellTitleLimit}
            variant={monthOrWeekGrid.scope}
            onSelectDay={selectDay}
            onOpenEntry={openEntry}
            onOpenPhotos={(date) => setPhotoRequest({ kind: "day", date })}
            onOpenHistory={setHistoryDate}
          />
        </TiltBoard>
      ) : null}

      {isDisplay ? (
        // The real Fullscreen API via the shared stage, as the chart and the entry
        // editor do — no toolbar, no shell, no browser chrome. Escape exits (the
        // browser owns that key), and the stage reports it. The page's own grid
        // stays mounted underneath; nothing here is hidden-and-duplicated on the
        // same screen, because the stage covers the whole display.
        <FullscreenStage
          label="Journal calendar"
          onExit={() => setIsDisplay(false)}
          className="overflow-auto bg-paper p-6"
        >
          <div className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-display text-4xl font-light text-ink">{title}</h2>
              <p className="text-sm text-muted">Esc to leave</p>
            </div>
            {monthOrWeekGrid ? (
              // Read-only on the stage: the entry viewer, the day panel and the
              // photo dialog all render outside the fullscreened element, so
              // opening one here would put it behind the display, unseen.
              <MonthGrid
                weeks={monthOrWeekGrid.weeks}
                categoryIcons={categoryIcons}
                cellTitleLimit={CALENDAR_CELL_TITLE_LIMIT_DISPLAY}
                variant={monthOrWeekGrid.scope}
                isDisplay
                onSelectDay={() => undefined}
                onOpenEntry={() => undefined}
                onOpenPhotos={() => undefined}
                onOpenHistory={() => undefined}
              />
            ) : null}
            {yearGrid ? (
              <div className="card-grid gap-4">
                {yearGrid.months.map((month) => (
                  <MiniMonth
                    key={month.month}
                    label={month.label}
                    weeks={month.weeks}
                    entryCount={month.entryCount}
                    maxDayEntryCount={yearGrid.maxDayEntryCount}
                    onSelectDay={() => undefined}
                    // Opening a month is a change of scope, which stays on the
                    // stage — the one navigation that is visible from here.
                    onOpenMonth={() => navigate({ scope: "month", anchor: `${month.year}-${String(month.month).padStart(2, "0")}-01` })}
                  />
                ))}
              </div>
            ) : null}
          </div>
        </FullscreenStage>
      ) : null}

      {yearGrid ? (
        <div className="flex flex-col gap-3">
          <div className="card-grid gap-4">
            {yearGrid.months.map((month) => (
              <MiniMonth
                key={month.month}
                label={month.label}
                weeks={month.weeks}
                entryCount={month.entryCount}
                maxDayEntryCount={yearGrid.maxDayEntryCount}
                onSelectDay={selectDay}
                onOpenMonth={() => navigate({ scope: "month", anchor: `${month.year}-${String(month.month).padStart(2, "0")}-01` })}
              />
            ))}
          </div>
          <HeatLegend maxDayEntryCount={yearGrid.maxDayEntryCount} />
        </div>
      ) : null}

      {selectedDate ? (
        <DayEntriesPanel
          // Keyed by the day so the ticks never carry over to another day's list.
          key={selectedDate}
          date={selectedDate}
          mergeFormOptions={mergeFormOptions}
          entries={selectedEntries}
          categoryIcons={categoryIcons}
          tagIcons={tagIcons}
          categoryColors={categoryColors}
          onOpenEntry={openEntry}
          onClose={() => {
            // The dialog belongs to the open day, so closing the day closes it
            // too — otherwise it would hang over a calendar with nothing selected.
            setExpensesDate(undefined);
            setHistoryDate(undefined);
            navigate({ date: null });
          }}
          onOpenExpenses={canSeeExpense ? () => setExpensesDate(selectedDate) : undefined}
          onOpenHistory={() => setHistoryDate(selectedDate)}
        />
      ) : null}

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

// --- Toolbar -----------------------------------------------------------------

function CalendarToolbar({
  scope,
  anchor,
  today,
  title,
  entryCount,
  onScope,
  onStep,
  onToday,
  onPhotosOfPeriod,
  onJump,
  onJumpToEntry,
  jumping,
  exhausted,
  onDisplay,
}: {
  scope: JournalCalendarScope;
  anchor: string;
  today: string;
  title: string;
  entryCount: number;
  onScope: (scope: JournalCalendarScope) => void;
  onStep: (delta: number) => void;
  onToday: () => void;
  onPhotosOfPeriod: () => void;
  onJump: (date: string) => void;
  onJumpToEntry: (direction: AdjacentEntryDirection) => void;
  jumping?: AdjacentEntryDirection;
  exhausted: Partial<Record<AdjacentEntryDirection, boolean>>;
  onDisplay: () => void;
}) {
  // 5 Weeks slides one week per press, so its steppers say "week" too.
  const stepLabel =
    scope === "week" || scope === "weeks" ? "week" : scope === "year" ? "year" : "month";

  return (
    // Three groups: the two period-independent actions anchor left, the period
    // itself (steppers + title) sits in the middle, the range switch and help
    // close the right. The flex-1 spacers are what keep the middle centred when
    // the two ends are different widths.
    //
    // A frosted pane — but the frost is on an empty backplate behind the content,
    // not on the content's own box: the help button renders its `Modal` inline,
    // and a `backdrop-filter` ancestor would squeeze that dialog into this bar.
    <div className="relative rounded-2xl">
      <div aria-hidden="true" className="jcal-glass jcal-backplate" />
    <div className="relative flex flex-wrap items-center gap-3 px-3.5 py-3">
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" onClick={onToday}>
          Today
        </Button>
        <JumpControl anchor={anchor} today={today} onJump={onJump} />
      </div>

      <div className="flex-1 max-lg:hidden" />

      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onStep(-1)}
          ariaLabel={`Previous ${stepLabel}`}
          title={`Previous ${stepLabel}`}
        >
          ‹
        </Button>
        <div className="min-w-0">
          <h3 className="jcal-title-reflect truncate font-display text-lg font-semibold text-ink">
            {title}
          </h3>
          <p className="text-xs text-muted">
            {entryCount === 1 ? "1 entry" : `${entryCount} entries`}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onStep(1)}
          ariaLabel={`Next ${stepLabel}`}
          title={`Next ${stepLabel}`}
        >
          ›
        </Button>
        {/* Beside the steppers because it acts on the same thing they do — the period
            currently shown. It always means the anchor's whole MONTH, in every scope:
            "photos of the week" is what the individual day buttons already answer, and
            a year of photo folders is a list nobody reads. */}
        <PhotoOfTheDayButton
          hint="Get photos of the month"
          onOpen={onPhotosOfPeriod}
          className="h-8 w-8 border border-line bg-paper max-lg:h-9 max-lg:w-9"
        />
        {/* Double chevrons, deliberately next to the single ones: ‹ › step by a
            fixed period whether or not anything is there, « » skip to where the
            writing actually is. Disabled once a direction has come back empty —
            you are at that end of the journal, and a second press can't help. */}
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onJumpToEntry("prev")}
          disabled={jumping !== undefined || exhausted.prev === true}
          ariaLabel="Jump to previous entry on calendar"
          title={
            exhausted.prev === true
              ? "No earlier entry"
              : "Jump to previous entry on calendar"
          }
          className="max-lg:px-4 max-lg:py-2"
        >
          «
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onJumpToEntry("next")}
          disabled={jumping !== undefined || exhausted.next === true}
          ariaLabel="Jump to next entry on calendar"
          title={exhausted.next === true ? "No later entry" : "Jump to next entry on calendar"}
          className="max-lg:px-4 max-lg:py-2"
        >
          »
        </Button>
      </div>

      <div className="flex-1 max-lg:hidden" />

      <div className="flex flex-wrap items-center gap-2">
        <ScopeSwitch scope={scope} onScope={onScope} />
        {/* Desktop only. An iPhone can't fullscreen part of a page, and a phone is
            not a wall display. The same text glyph the chart's fullscreen button
            uses: an action, so no icon slot. */}
        <Button
          variant="secondary"
          size="sm"
          onClick={onDisplay}
          ariaLabel="Show the calendar full screen"
          title="Show the calendar full screen, as a wall display"
          className="max-lg:hidden"
        >
          ⛶ Display
        </Button>
        <Comments
          title="Using the calendar"
          content={
            <ul className="flex list-disc flex-col gap-1 pl-4">
              <li>
                Each day shows its entry titles, cut to the first 30 characters — hover a
                title for the whole thing.
              </li>
              <li>Click a day to list its entries below the grid; click it again to close.</li>
              <li>Click a title to open that entry on its own screen.</li>
              <li>
                Tick entries in a day&apos;s list (or Select all) to Merge, Lock, Unlock or
                Delete them together. Merge includes locked entries, and the merged entry
                is saved locked if any of them was; Delete moves them to the recycle bin.
              </li>
              <li>
                Week, 5 Weeks, Month and Year are the ranges; ‹ and › step by whichever one
                is showing — except 5 Weeks, which slides one week at a time. In 5 Weeks the
                1st of each month shows the month&apos;s name instead of &ldquo;1&rdquo;.
              </li>
              <li>
                The icon before a title is the entry&apos;s first category that has an
                icon. With none, a dot takes the colour of its first coloured category —
                pick a category&apos;s colour in Categories → Edit.
              </li>
              <li>
                Display (wide screens) shows the calendar full screen, for a wall. It
                refreshes itself every 15 minutes; press Esc to leave.
              </li>
              <li>
                « and » skip to the previous or next day that has an entry, however far
                away it is — they start from the day you have open, or from the period
                showing if none is.
              </li>
              <li>
                The jump button takes a typed date — pick the format it should be read in, or
                use the picker.
              </li>
              <li>
                In the year view a darker square means a busier day; the legend underneath
                says how many entries the darkest shade stands for.
              </li>
              <li>A pushpin marks a pinned entry and a padlock a locked one.</li>
              <li>
                On a wide screen, hover a day to show its + (a new entry dated that day) and
                its picture button.
              </li>
              <li>
                The picture button on a day shows the photographs filed under that date;
                the one beside ‹ › does the same for the whole month.
              </li>
            </ul>
          }
        />
      </div>
    </div>
    </div>
  );
}

function ScopeSwitch({
  scope,
  onScope,
}: {
  scope: JournalCalendarScope;
  onScope: (scope: JournalCalendarScope) => void;
}) {
  const options: { value: JournalCalendarScope; label: string }[] = [
    { value: "week", label: "Week" },
    { value: "weeks", label: "5 Weeks" },
    { value: "month", label: "Month" },
    { value: "year", label: "Year" },
  ];

  // The glossy thumb slides under whichever option is pressed. The labels are
  // different widths, so its position is measured from the pressed button rather
  // than computed — and re-measured on resize, when the toolbar can re-wrap.
  // Written straight onto the element, not into state: it is pure geometry, and
  // a state round-trip would cost a second render for every scope change.
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLSpanElement | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const pressed = trackRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
      const thumb = thumbRef.current;
      if (!pressed || !thumb || !trackRef.current) return;
      thumb.style.left = `${pressed.offsetLeft}px`;
      thumb.style.width = `${pressed.offsetWidth}px`;
      trackRef.current.dataset.measured = "";
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [scope]);

  return (
    // A segmented control rather than a row of Buttons: these are one setting's
    // states, and a row of switch-styled buttons would read as three actions.
    // Until the thumb is measured (server HTML, before hydration) the pressed
    // option carries the accent itself — see `.jcal-seg:not([data-measured])`.
    <div ref={trackRef} role="group" aria-label="Calendar range" className="jcal-seg">
      <span ref={thumbRef} aria-hidden="true" className="jcal-seg-thumb jcal-accent-gloss" />
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={scope === option.value}
          onClick={() => onScope(option.value)}
          className="jcal-seg-option px-3 py-1.5 text-sm font-medium max-lg:py-2"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * The Jump control: a glyph that opens a popover holding a typed date, the
 * format that date is read in, and a native picker as an alternative.
 *
 * Both inputs on purpose. The typed box with an explicit format is the reliable
 * path — it never guesses whether 01/02 is January or February — and the picker
 * is the quick one when the reader would rather not type at all.
 */
function JumpControl({
  anchor,
  today,
  onJump,
}: {
  anchor: string;
  today: string;
  onJump: (date: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [format, setFormat] = useState<JournalDateFormat>(DEFAULT_JOURNAL_DATE_FORMAT);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Focus and select the typed box when it mounts — the popover only renders
  // while open, so "mounted" and "just opened" are the same moment. This ref has
  // to be stable: an inline arrow is a new identity each render, so React would
  // detach and re-attach it after *every* keystroke and re-select the whole box,
  // making the next character replace what was already typed instead of appending.
  const focusTypedBox = useCallback((node: HTMLInputElement | null) => {
    inputRef.current = node;
    node?.select();
  }, []);

  /**
   * Opens the popover, seeding it from the remembered format and the period we
   * are already on — the reader edits a date rather than composing one.
   *
   * Both reads happen in the click handler rather than in an effect. localStorage
   * doesn't exist on the server, so it can't be read during render; and doing it
   * on open (the only moment the values matter) avoids the cascading re-render an
   * effect that only calls setState would cause.
   */
  function open() {
    const stored = window.localStorage.getItem(JUMP_FORMAT_STORAGE_KEY);
    const nextFormat = stored && isJournalDateFormat(stored) ? stored : format;
    setFormat(nextFormat);
    setText(formatJumpDate(anchor, nextFormat));
    setError(undefined);
    setIsOpen(true);
  }

  // Escape closes, and so does a click outside — the same dismissal a reader
  // expects of any popover. Only wired while open.
  useDismissable(containerRef, isOpen, () => setIsOpen(false), { touch: false });

  function chooseFormat(next: JournalDateFormat) {
    // Re-render the text in the new format rather than reinterpreting the digits:
    // switching the format shouldn't silently change which day is in the box.
    const parsed = parseJumpDate(text, format);
    setFormat(next);
    window.localStorage.setItem(JUMP_FORMAT_STORAGE_KEY, next);
    setText(parsed.ok ? formatJumpDate(parsed.date, next) : "");
    setError(undefined);
  }

  function submit() {
    const parsed = parseJumpDate(text, format);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setIsOpen(false);
    onJump(parsed.date);
  }

  // The picker mirrors the typed box when that box holds a readable date, and is
  // left blank otherwise — showing a stale day while the text says something else
  // would make the two controls disagree.
  const parsedText = parseJumpDate(text, format);
  const pickerValue = parsedText.ok ? parsedText.date : "";

  return (
    <div ref={containerRef} className="relative">
      <Button
        variant="secondary"
        size="sm"
        onClick={() => (isOpen ? setIsOpen(false) : open())}
        ariaLabel="Jump to a date"
        title="Jump to a date"
        ariaExpanded={isOpen}
        ariaControls="journal-calendar-jump"
      >
        <JumpIcon />
      </Button>

      {isOpen ? (
        <div
          id="journal-calendar-jump"
          className="absolute left-0 z-20 mt-2 w-72 rounded-xl border border-line bg-paper-raised p-4 card-raised max-lg:fixed max-lg:left-3 max-lg:right-3 max-lg:w-auto"
        >
          <label
            htmlFor="journal-jump-date"
            className="block text-xs font-medium uppercase tracking-wide text-muted"
          >
            Jump to date
          </label>
          <div className="mt-2 flex gap-2">
            <input
              ref={focusTypedBox}
              autoFocus
              id="journal-jump-date"
              type="text"
              inputMode="numeric"
              value={text}
              placeholder={format}
              aria-describedby="journal-jump-error"
              onChange={(event) => {
                // Separators are inserted as the digits land, so a numeric keypad
                // is enough: 11252026 becomes 11/25/2026, in whichever order the
                // format beside the box says. The mask is idempotent, so editing
                // already-separated text is a no-op rather than a second pass.
                setText(maskJumpDate(event.target.value, format));
                setError(undefined);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  submit();
                }
              }}
              className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-2 py-1.5 text-sm text-ink placeholder:text-muted"
            />
            <select
              aria-label="Date format"
              value={format}
              onChange={(event) => chooseFormat(event.target.value as JournalDateFormat)}
              className="rounded-lg border border-line bg-paper px-2 py-1.5 text-xs text-ink"
            >
              {JOURNAL_DATE_FORMATS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          {error ? (
            <p id="journal-jump-error" className="mt-2 text-xs text-red-400">
              {error}
            </p>
          ) : (
            <p id="journal-jump-error" className="mt-2 text-xs text-muted">
              Type a date as {format}, or pick one below.
            </p>
          )}

          {/* The picker alternative. The browser draws this in its own locale, so
              it is deliberately separate from the typed box rather than styled to
              match — pretending otherwise would look broken on some devices. */}
          <div className="mt-3 flex items-center gap-2">
            <input
              type="date"
              aria-label="Pick a date"
              value={pickerValue}
              onChange={(event) => {
                const picked = event.target.value;
                if (picked === "") return;
                setIsOpen(false);
                onJump(picked);
              }}
              className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-2 py-1.5 text-sm text-ink"
            />
          </div>

          <div className="mt-4 flex justify-between gap-2">
            <Button variant="secondary" size="sm" onClick={() => onJump(today)}>
              Today
            </Button>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setIsOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={submit}>
                Go
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** An arrow leaving a bracket — "jump to". */
function JumpIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M11 4h4a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-4" strokeLinecap="round" />
      <path d="M3 10h9M9 6.5 12.5 10 9 13.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// --- The glass board ---------------------------------------------------------

/**
 * The glass pane the month grid sits on. It tilts a few degrees toward a mouse
 * pointer and carries a light that follows it; `-webkit-box-reflect` (in CSS)
 * mirrors it onto the floor below. design.md sanctions this tilt for desktop
 * only, so a touch pointer, a narrow window and reduced motion all leave it flat.
 *
 * The pointer position goes straight onto CSS variables rather than into state:
 * a re-render of 42 day cells per mouse move would be the wrong price for a
 * lighting effect.
 */
function TiltBoard({ children }: { children: ReactNode }) {
  const boardRef = useRef<HTMLDivElement | null>(null);

  function setTilt(x: string, y: string) {
    boardRef.current?.style.setProperty("--jcal-tilt-x", x);
    boardRef.current?.style.setProperty("--jcal-tilt-y", y);
  }

  return (
    <div
      className="jcal-stage"
      onPointerMove={(event) => {
        const board = boardRef.current;
        if (!board || event.pointerType !== "mouse") return;
        if (!window.matchMedia("(min-width: 1024px) and (prefers-reduced-motion: no-preference)").matches) return;
        const rect = board.getBoundingClientRect();
        const px = (event.clientX - rect.left) / rect.width;
        const py = (event.clientY - rect.top) / rect.height;
        board.style.setProperty("--jcal-mx", `${px * 100}%`);
        board.style.setProperty("--jcal-my", `${py * 100}%`);
        setTilt(`${((0.5 - py) * 2.4).toFixed(2)}deg`, `${((px - 0.5) * 3).toFixed(2)}deg`);
      }}
      onPointerLeave={() => setTilt("0deg", "0deg")}
    >
      <div ref={boardRef} className="jcal-glass jcal-board">
        {children}
      </div>
    </div>
  );
}

// --- Month / week / 5-week grid ----------------------------------------------

/** Which grid shape a MonthGrid is drawing — decides cell height and day labels. */
type GridVariant = "month" | "week" | "weeks";


function MonthGrid({
  weeks,
  categoryIcons,
  cellTitleLimit,
  variant,
  isDisplay = false,
  onSelectDay,
  onOpenEntry,
  onOpenPhotos,
  onOpenHistory,
}: {
  weeks: CalendarWeek[];
  /** Category name → icon URL, drawn in front of each title. */
  categoryIcons: Record<string, string>;
  cellTitleLimit: number;
  variant: GridVariant;
  /** Drawn inside the fullscreen Display stage: taller cells, no hover controls. */
  isDisplay?: boolean;
  onSelectDay: (day: CalendarDay) => void;
  onOpenEntry: (id: number) => void;
  onOpenPhotos: (date: string) => void;
  onOpenHistory: (date: string) => void;
}) {
  return (
    // Glass tiles with a gap between them rather than shared gridlines. The fills
    // that mean something stay: the open day, and the dimmed days a month grid
    // borrows from its neighbours.
    <div className="flex flex-col gap-1">
      {/* The weekday row is a thick raised slab (`.jcal-weekdays`): lit bevel, a
          shaded underside, an accent light line along its foot, and a deep cast
          onto the tiles — the extra bottom margin leaves room for the cast to
          read. Space Grotesk, one of the faces layout.tsx already loads. */}
      <div className="jcal-weekdays mb-4 grid grid-cols-7 gap-2 py-3">
        {WEEKDAY_LABELS.map((label, index) => (
          <div
            key={label}
            // Sunday and Saturday take the accent.
            data-weekend={index === 0 || index === WEEKDAY_LABELS.length - 1 ? "" : undefined}
            className={`jcal-weekday px-2 text-center ${isDisplay ? "text-lg" : "text-[12.5px]"}`}
          >
            {/* One letter narrow: seven three-letter labels don't fit a phone. */}
            <span className="max-lg:hidden">{label}</span>
            <span className="lg:hidden">{label.slice(0, 1)}</span>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {weeks.flatMap((week) =>
          week.days.map((day) => (
            <DayCell
              key={day.date}
              day={day}
              categoryIcons={categoryIcons}
              titleLimit={cellTitleLimit}
              variant={variant}
              isDisplay={isDisplay}
              onSelect={() => onSelectDay(day)}
              onOpenEntry={onOpenEntry}
              onOpenPhotos={() => onOpenPhotos(day.date)}
              onOpenHistory={() => onOpenHistory(day.date)}
            />
          )),
        )}
      </div>
    </div>
  );
}

/** Cell heights per grid. The 5-week and month grids share a row height. */
function cellHeightClass(variant: GridVariant, isDisplay: boolean): string {
  if (isDisplay) {
    // Fill the screen: a fullscreen stage has no toolbar, so the rows split the
    // viewport between them (minus the heading and weekday strip).
    return variant === "week" ? "min-h-[70vh]" : variant === "weeks" ? "min-h-[15vh]" : "min-h-[12.5vh]";
  }
  return variant === "week" ? "min-h-52" : "min-h-32 max-lg:min-h-16";
}

function DayCell({
  day,
  categoryIcons,
  titleLimit,
  variant,
  isDisplay,
  onSelect,
  onOpenEntry,
  onOpenPhotos,
  onOpenHistory,
}: {
  day: CalendarDay;
  categoryIcons: Record<string, string>;
  titleLimit: number;
  variant: GridVariant;
  isDisplay: boolean;
  onSelect: () => void;
  onOpenEntry: (id: number) => void;
  onOpenPhotos: () => void;
  /** Raises "In history on …" for this cell's month and day, across every year. */
  onOpenHistory: () => void;
}) {
  const shown = day.entries.slice(0, titleLimit);
  const hidden = day.entries.length - shown.length;
  // The rolling view has no month heading per row, so the 1st says which month
  // it starts ("Nov") in place of its number — the screenshot's wall-calendar cue.
  const dayLabel =
    variant === "weeks" && day.monthLabel !== undefined ? day.monthLabel : String(day.dayOfMonth);

  return (
    // The cell itself is the click target for "select this day". The titles
    // inside are their own buttons, so a click on a title opens that entry
    // instead of just selecting the day — hence stopPropagation there.
    <div
      role="gridcell"
      tabIndex={0}
      aria-label={`${day.date}, ${day.entries.length} entries`}
      aria-selected={day.isSelected}
      // Dims the days a month grid borrows from its neighbours (`.jcal-cell[data-out]`).
      data-out={day.isCurrentPeriod ? undefined : ""}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
      // `group` is what the hover-revealed controls (the +, the Today in history
      // button and the photo button) key off on desktop. The glass tile, its hover
      // lift, the open day's glow and the dimmed neighbours are all `.jcal-cell`.
      className={`jcal-cell group relative flex min-w-0 cursor-pointer flex-col gap-1 p-1.5 text-left ${cellHeightClass(
        variant,
        isDisplay,
      )}`}
    >
      {/* The day number sits centred at the top. The hover controls are pinned to
          the cell's top corners instead of sharing its row — `+` on the left, the
          history and photo buttons on the right — so they never push it off
          centre. */}
      <div className="flex justify-center">
        <span
          className={`inline-flex shrink-0 items-center justify-center rounded-full font-display font-light leading-none ${
            isDisplay ? "h-12 min-w-12 px-2 text-3xl" : "h-8 min-w-8 px-1 text-xl max-lg:h-7 max-lg:min-w-7 max-lg:text-base"
          } ${
            day.isToday
              ? // Today is a glossy accent orb — the one thing on the grid that must
                // be findable without reading any numbers.
                "jcal-today-orb font-normal"
              : day.isCurrentPeriod
                ? "text-ink"
                : "text-muted"
          }`}
        >
          {dayLabel}
        </span>
        {isDisplay ? null : (
          <span className="absolute left-1.5 top-1.5 flex items-center">
            {/* Start a new entry already dated to this day. Desktop only, revealed on
                hover/focus like the two buttons beside it: a phone cell has no room for a
                third control, and the open day's panel already has New entry.
                A link, so it opens in a new tab like any other. stopPropagation on
                both click and key: the cell itself selects the day on click AND
                swallows Enter, which would otherwise eat the link's activation. */}
            <Link
              href={`/modules/journal/new-entry?date=${day.date}`}
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
              aria-label={`New entry on ${day.date}`}
              title="New entry on this day"
              className={`rounded p-0.5 text-muted transition-opacity hover:bg-brass-soft hover:text-brass-dark focus-visible:opacity-100 max-lg:hidden ${
                day.isSelected ? "" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
              }`}
            >
              <TreeIcon name="plus" className="h-3.5 w-3.5" />
            </Link>
          </span>
        )}
        {isDisplay ? null : (
          <span className="absolute right-1.5 top-1.5 flex items-center gap-1">
            {/* "What else did I write on this date, in any year?" — the one control
                here that is NOT about this cell's own day, so it is on every cell
                whether or not this year's square has anything in it: an empty
                November 24 is often exactly when the question is worth asking.

                Shown the way the photo button is, and for the same reasons — hidden
                until hover or focus on desktop so 42 of them don't compete with the
                titles, always visible on a phone, which has no hover. It fits
                because the entry count lives in the cell's lower-right corner, so the cell
                still carries the two controls it carried before.

                A row action, not a place, so a bare `TreeIcon` and no icon slot —
                coding-guide.md keeps row actions out of the registry, the same call
                the `+` link above it makes. stopPropagation because the cell itself
                selects the day on click and swallows Enter. */}
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onOpenHistory();
              }}
              onKeyDown={(event) => event.stopPropagation()}
              aria-label={`Today in history for ${day.date}`}
              title="Today in history — this date in every year"
              className={`rounded p-0.5 text-muted transition-opacity hover:bg-brass-soft hover:text-brass-dark focus-visible:opacity-100 ${
                day.isSelected
                  ? ""
                  : "lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100"
              }`}
            >
              <TreeIcon name="history" className="h-3.5 w-3.5 max-lg:h-3 max-lg:w-3" />
            </button>
            {/* On EVERY day, not only days with an entry: the archive is filed by date
                independently of the journal, so a day with nothing written can still have
                photographs — which is often exactly why you go looking.

                Desktop hides it until the cell is hovered or focused (or is the open
                day), so 42 identical buttons don't compete with the titles. A phone
                always shows it: a touch screen has no hover and this is the only way to
                reach the photos there. The narrow cell is 16 units tall, so the button
                shrinks instead. The wrapper carries the visibility because the button
                only takes a className for its own sizing. */}
            <span
              className={`inline-flex transition-opacity ${
                day.isSelected
                  ? ""
                  : "lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100"
              }`}
            >
              <PhotoOfTheDayButton
                hint={`Photos from ${day.date}`}
                onOpen={onOpenPhotos}
                className="max-lg:h-5 max-lg:w-5"
              />
            </span>
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-0.5">
        {shown.map((entry) => (
          <button
            key={entry.id}
            type="button"
            // The full title is the hint; the label is elided to 30 characters.
            title={entry.title}
            onClick={(event) => {
              event.stopPropagation();
              onOpenEntry(entry.id);
            }}
            className={`jcal-entry truncate rounded-md px-1 py-0.5 text-left leading-snug text-ink hover:bg-brass-soft hover:text-brass-dark ${
              isDisplay ? "text-base" : "text-[10px]"
            }`}
          >
            {/* The icon of the entry's first category that has one. Without one,
                the category dot: the first coloured category, or the accent.
                Decorative either way — the category itself is in the viewer. */}
            {(() => {
              const icon = calendarEntryIconCategory(entry.categories, categoryIcons);
              return icon ? (
                <TaxonomyIcon
                  url={icon.url}
                  name={icon.name}
                  size="xs"
                  className="mr-1 inline-block align-middle"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={`mr-1 inline-block rounded-full align-middle ${
                    isDisplay ? "h-2 w-2" : "h-1.5 w-1.5"
                  } ${DOT_CLASS[entry.color]}`}
                />
              );
            })()}
            {entry.time === "" ? "" : <span className="text-muted">{entry.time.slice(0, 5)} </span>}
            {/* State markers, not slots — coding-guide.md keeps state glyphs out of
                the icon registry. Inline before the title so they survive the
                one-title phone cell. */}
            {entry.isPinned ? (
              <>
                <TreeIcon name="pushpin" className="mr-0.5 inline-block h-2.5 w-2.5 align-[-1px] text-brass-dark" />
                <span className="sr-only">Pinned. </span>
              </>
            ) : null}
            {entry.isLocked ? (
              <>
                <TreeIcon name="lock" className="mr-0.5 inline-block h-2.5 w-2.5 align-[-1px] text-muted" />
                <span className="sr-only">Locked. </span>
              </>
            ) : null}
            {entry.shortTitle}
          </button>
        ))}
        {hidden > 0 ? (
          <span className={`px-1 text-muted ${isDisplay ? "text-sm" : "text-[10px]"}`}>
            +{hidden} more
          </span>
        ) : null}
      </div>
      {day.entries.length > 0 ? (
        // The entry count, pinned to the cell's lower-right corner (the cell is
        // `relative`). A glossy `--brass` pill with `--paper` text (`.jcal-count`),
        // the pair today's orb uses — proven to carry in all nine themes.
        // Decorative — the cell's aria-label already counts the entries in words.
        <span
          aria-hidden="true"
          className={`jcal-count pointer-events-none absolute flex items-center justify-center rounded-full font-semibold ${
            isDisplay
              ? "bottom-1.5 right-1.5 h-7 min-w-7 px-1.5 text-base"
              : "bottom-1 right-1 h-4 min-w-4 px-1 text-[10px] max-lg:bottom-0.5 max-lg:right-0.5 max-lg:h-3.5 max-lg:min-w-3.5 max-lg:px-0.5 max-lg:text-[9px]"
          }`}
        >
          {day.entries.length}
        </span>
      ) : null}
    </div>
  );
}

// --- Year grid ---------------------------------------------------------------


/**
 * "Less ▢▢▢▢▢ More" under the year grid. Because the scale is relative to the
 * busiest day, the swatches alone don't say what "more" means — the count does.
 */
function HeatLegend({ maxDayEntryCount }: { maxDayEntryCount: number }) {
  return (
    // `relative` lifts the text above the screen's ambient glow.
    <div className="relative flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-xs text-muted">
      <span className="flex items-center gap-1" aria-hidden="true">
        Less
        {HEAT_SHADES.map((shade, level) => (
          <span key={shade} data-level={level} className={`jcal-bead h-3 w-3 border border-line ${shade}`} />
        ))}
        More
      </span>
      <span>
        {maxDayEntryCount === 0
          ? "No entries this year"
          : `Busiest day: ${maxDayEntryCount} ${maxDayEntryCount === 1 ? "entry" : "entries"}`}
      </span>
    </div>
  );
}

/**
 * One month of the year view: a 6×7 grid of shaded squares. Titles don't fit at
 * this size, so each day carries them as a tooltip and the count drives the
 * shade; clicking a day still selects it and lists its entries below.
 */
function MiniMonth({
  label,
  weeks,
  entryCount,
  maxDayEntryCount,
  onSelectDay,
  onOpenMonth,
}: {
  label: string;
  weeks: CalendarWeek[];
  entryCount: number;
  maxDayEntryCount: number;
  onSelectDay: (day: CalendarDay) => void;
  onOpenMonth: () => void;
}) {
  return (
    <div className="jcal-glass jcal-mini rounded-[18px] p-3">
      <div className="flex items-baseline justify-between gap-2">
        <button
          type="button"
          onClick={onOpenMonth}
          className="font-display text-sm font-semibold text-ink hover:text-brass"
          title={`Open ${label} in the month view`}
        >
          {label}
        </button>
        <span className="text-xs text-muted">{entryCount}</span>
      </div>

      <div className="mt-2 grid grid-cols-7 gap-[3px]">
        {WEEKDAY_LABELS.map((weekday) => (
          <span key={weekday} className="text-center text-[9px] uppercase text-muted">
            {weekday.slice(0, 1)}
          </span>
        ))}
        {weeks.flatMap((week) =>
          week.days.map((day) => (
            <MiniDay
              key={day.date}
              day={day}
              maxDayEntryCount={maxDayEntryCount}
              onSelect={() => onSelectDay(day)}
            />
          )),
        )}
      </div>
    </div>
  );
}

function MiniDay({
  day,
  maxDayEntryCount,
  onSelect,
}: {
  day: CalendarDay;
  maxDayEntryCount: number;
  onSelect: () => void;
}) {
  // The level (0–4, scaled to the busiest day) comes from the library, which the
  // legend reads too; only the colour each level maps to lives here.
  const count = day.entries.length;
  const level = calendarHeatLevel(count, maxDayEntryCount);
  const shade = HEAT_SHADES[level];

  // The tooltip carries what the cell is too small to print: the date and every
  // title on it, full length, with the same pinned/locked marks the month cells
  // draw as glyphs. This is the year view's answer to "hover shows the complete
  // title".
  const hint =
    count === 0
      ? day.date
      : `${day.date}\n${day.entries
          .map(
            (entry) =>
              `${entry.isPinned ? "📌 " : ""}${entry.isLocked ? "🔒 " : ""}` +
              (entry.time === "" ? entry.title : `${entry.time.slice(0, 5)} ${entry.title}`),
          )
          .join("\n")}`;

  return (
    <button
      type="button"
      title={hint}
      onClick={onSelect}
      aria-label={`${day.date}, ${count} entries`}
      // `.jcal-bead`: a glossy square that grows on hover; the two busiest levels glow.
      data-level={level}
      className={`jcal-bead aspect-square text-[9px] leading-none ${shade} ${
        day.isCurrentPeriod ? "" : "opacity-30"
      } ${day.isToday ? "ring-1 ring-inset ring-ink" : ""} ${
        day.isSelected ? "ring-2 ring-inset ring-brass" : "hover:ring-1 hover:ring-inset hover:ring-brass"
      }`}
    >
      <span className="sr-only">{day.dayOfMonth}</span>
    </button>
  );
}

// --- The selected day's entries ----------------------------------------------

function DayEntriesPanel({
  date,
  entries,
  categoryIcons,
  tagIcons,
  categoryColors,
  onOpenEntry,
  onClose,
  onOpenExpenses,
  onOpenHistory,
  mergeFormOptions,
}: {
  date: string;
  mergeFormOptions: MergeFormOptions;
  entries: JournalEntry[];
  categoryIcons: Record<string, string>;
  tagIcons: Record<string, string>;
  /** Category -> tint key, for the chips' colour under the tinted styles. */
  categoryColors?: CalendarCategoryColors;
  onOpenEntry: (id: number) => void;
  onClose: () => void;
  /** Omit to hide the $ button — a reader without the Expense module. */
  onOpenExpenses?: () => void;
  /** Raises "In history on …" for this day's month and day, across every year. */
  onOpenHistory: () => void;
}) {
  const selection = useJournalDaySelection({ entries, mergeFormOptions });
  const {
    isDeleting,
    error,
    setError,
    notice,
    selectedIds,
    setSelectedIds,
    isBulkBusy,
    setDeleting,
    setConfirmDelete,
    setConfirmLock,
    selectedRows,
    allSelected,
    clearSelection,
    merging,
    toggleEntry,
  } = selection;

  return (
    // A glass pane that rises into place when a day opens (it is keyed by the day,
    // so it rises again for each one). The frost is a backplate behind the
    // content, as on the toolbar, because the confirmations below render their
    // `Modal` inline and a `backdrop-filter` ancestor would trap them.
    <div className="jcal-rise relative rounded-[22px]">
      <div aria-hidden="true" className="jcal-glass jcal-backplate" />
      <div className="relative p-[18px]">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-semibold text-ink">
            {formatCalendarDayHeading(date)}
          </h3>
          <p className="text-xs text-muted">
            {entries.length === 0
              ? "No entries on this date."
              : entries.length === 1
                ? "1 entry"
                : `${entries.length} entries`}
          </p>
        </div>
        {/* flex-wrap so the fourth button drops to its own line on a narrow
            phone instead of overflowing; on a desktop there is room and the row
            never wraps. */}
        <div className="flex flex-wrap gap-2">
          {/* The New Entry section, seeded with the day being viewed — `?date=`
              is the same param this calendar reads for the open day, and the
              section hands it to the form as its starting date. Pointing at
              `/modules/journal` instead (which this did) lands on the module
              home screen, which ignores the param. */}
          <Button
            href={`/modules/journal/new-entry?date=${date}`}
            variant="secondary"
            size="sm"
          >
            New entry
          </Button>
          {/* What was spent around this day, as a dialog over the calendar —
              the reader keeps the month they were reading. Icon-only to sit
              beside two text buttons without widening the header on a phone. */}
          {onOpenExpenses && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenExpenses}
              title="Expenses around this date"
              ariaLabel="Expenses around this date"
            >
              <SlotIcon slot={DAY_EXPENSES_SLOT} className="h-4 w-4" />
            </Button>
          )}
          {/* The same question the calendar cells ask — what else did I write on
              this month and day, in any year — asked from the open day's list,
              where the reader already is. Icon-only beside the $ for the reason
              that one is, and a bare TreeIcon rather than a slot because it is a
              row action, not a place (coding-guide.md) — the same call the cell
              button it duplicates makes. */}
          <Button
            variant="secondary"
            size="sm"
            onClick={onOpenHistory}
            title="Today in history — this date in every year"
            ariaLabel="Today in history — this date in every year"
          >
            <TreeIcon name="history" className="h-4 w-4" />
          </Button>
          <Button variant="secondary" size="sm" onClick={onClose} ariaLabel="Close this day">
            Close
          </Button>
        </div>
      </div>

      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
      {notice && !error && <p className="mt-2 text-sm text-muted">{notice}</p>}

      {entries.length > 0 ? (
        // Select all, and the bulk actions once anything is ticked. Wraps on a
        // phone; the buttons keep the size the rest of this panel uses.
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="flex cursor-pointer items-center gap-2 px-1 py-1 text-sm text-muted max-lg:py-2">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() =>
                setSelectedIds(allSelected ? new Set() : new Set(entries.map((entry) => entry.id)))
              }
              className="h-4 w-4 accent-brass"
            />
            {selectedRows.length === 0 ? "Select all" : `${selectedRows.length} selected`}
          </label>
          {selectedRows.length > 0 ? (
            <>
              <Button
                size="sm"
                variant="secondary"
                disabled={isBulkBusy || selectedRows.length < 2}
                title={
                  selectedRows.length < 2 ? "Tick two or more entries to merge them" : undefined
                }
                onClick={() => void merging.start(selectedRows, clearSelection)}
              >
                Merge
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={isBulkBusy}
                onClick={() => setConfirmLock({ isLocked: true })}
              >
                Lock
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={isBulkBusy}
                onClick={() => setConfirmLock({ isLocked: false })}
              >
                Unlock
              </Button>
              <Button
                size="sm"
                variant="danger"
                disabled={isBulkBusy}
                onClick={() => setConfirmDelete(true)}
              >
                Delete
              </Button>
              <Button size="sm" variant="secondary" disabled={isBulkBusy} onClick={clearSelection}>
                Clear
              </Button>
            </>
          ) : null}
        </div>
      ) : null}

      {entries.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-1.5">
          {entries.map((entry) => (
            <li
              key={entry.id}
              // Each row is its own faint glass strip (`.jcal-row`) separated by a
              // gap, in place of zebra stripes and dividers. The hover lives here
              // rather than on the inner button so it covers the whole row — the
              // button is only the middle of it.
              className="jcal-row flex items-center gap-2 rounded-[14px]"
            >
              <label className="flex shrink-0 cursor-pointer items-center px-2 py-2 max-lg:px-3 max-lg:py-3">
                <input
                  type="checkbox"
                  checked={selectedIds.has(entry.id)}
                  onChange={() => toggleEntry(entry.id)}
                  aria-label={`Select the entry ${
                    entry.isEncrypted || entry.title.trim() === "" ? "on this day" : entry.title
                  }`}
                  className="h-4 w-4 accent-brass"
                />
              </label>
              {/* A bare pencil, not a labelled button: a row action, which
                  coding-guide.md keeps out of the icon-slot registry, and
                  ALWAYS_CLASSIC holds it hand-drawn. A link rather than a
                  router push, so it opens in a new tab like any other. */}
              <Link
                href={`/modules/journal/entries/${entry.id}`}
                aria-label={`Edit the entry ${
                  entry.isEncrypted || entry.title.trim() === "" ? "on this day" : entry.title
                }`}
                title="Edit"
                className="shrink-0 px-1 text-muted hover:text-brass max-lg:px-2 max-lg:py-1"
              >
                <TreeIcon name="pencil" className="h-4 w-4" />
              </Link>
              {/* The row's clickable region and Delete are siblings, not nested:
                  a <button> inside a <button> is invalid HTML and the inner one
                  would not reliably receive the click. */}
              <button
                type="button"
                onClick={() => onOpenEntry(entry.id)}
                className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-1 py-2.5 text-left max-lg:py-3"
              >
                <span className="w-12 shrink-0 font-mono text-xs text-muted">
                  {entry.time === "" ? "—" : entry.time.slice(0, 5)}
                </span>
                {/* Full title here — the elision is a cell constraint, not a
                    property of the entry, so the list shows the whole thing. */}
                <span
                  className={`min-w-0 flex-1 truncate text-sm ${
                    entry.isEncrypted ? "text-muted" : "text-ink"
                  }`}
                >
                  {entry.isEncrypted
                    ? ENCRYPTED_TITLE_PLACEHOLDER
                    : entry.title.trim() === ""
                      ? "(untitled)"
                      : entry.title}
                </span>
                {/* A labelled chip, not a bare padlock: this list is where a reader
                    checks which entries are locked, so it says so in words. A state
                    marker, so no icon slot (coding-guide.md keeps `lock` out of the
                    registry). */}
                {entry.isLocked ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-brass-soft px-1.5 py-0.5 text-xs text-brass-dark">
                    <TreeIcon name="lock" className="h-3 w-3" />
                    Locked
                  </span>
                ) : null}
                {entry.placeName === "" ? null : (
                  <span className="truncate text-xs text-muted max-lg:w-full">
                    {entry.placeName}
                  </span>
                )}
                {/* Labelled chips rather than bare icons, so a glyph the reader
                    doesn't recognise still names itself. Capped at 3 with a
                    `+N`: a chip is much wider than the icon it replaced, and
                    this row already competes with the title and the place name.
                    No `href` — the whole row is a <button>, and a link nested in
                    a button is invalid HTML; the entry it opens carries the
                    full set anyway. */}
                <TaxonomyChipRow
                  kind="tag"
                  className="shrink-0"
                  items={[
                    ...entry.categories.map((name) => ({
                      name,
                      url: categoryIcons[name],
                      kind: "category" as const,
                      tint: categoryColors?.[name],
                    })),
                    ...entry.tags.map((name) => ({ name, url: tagIcons[name] })),
                  ]}
                />
              </button>
              {/* A labelled button, not a bare trash glyph: row actions stay as
                  they are per coding-guide.md, and a word needs no icon slot.
                  Enabled for a locked entry — recycling keeps the lock, unlike
                  the entry screen's hard delete, which refuses one. */}
              <Button
                size="sm"
                variant="danger"
                disabled={isDeleting || isBulkBusy}
                onClick={() => {
                  setError(undefined);
                  setDeleting(entry);
                }}
                ariaLabel={`Delete the entry ${
                  entry.isEncrypted || entry.title.trim() === "" ? "on this day" : entry.title
                }`}
              >
                Delete
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      </div>

      <JournalDaySelectionDialogs selection={selection} mergeFormOptions={mergeFormOptions} />
    </div>
  );
}
