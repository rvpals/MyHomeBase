// The Journal Calendar's state and behaviour, shared by both layouts.
//
// Lifted unchanged out of journal-calendar-view.tsx so the desktop screen and the
// phone screen (journal-calendar-view-compact.tsx) run one copy of the URL writes,
// the day selection, the « » entry jumps and the three dialog dates. Two copies
// would drift, and the first fix made in only one of them is a navigation bug
// (compact-screen-coding-guide.md §4).
//
// The scope, the anchor and the selected day still live in the URL, not here:
// `navigate` rewrites the query and the server re-reads the range.

"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  buildMonthGrid,
  buildRollingGrid,
  buildWeekGrid,
  buildYearGrid,
  shiftCalendarAnchor,
  type AdjacentEntryDirection,
  type CalendarDay,
  type JournalCalendarScope,
} from "@/lib/journal";
import { adjacentEntryDateAction } from "./journal-actions";
import type { JournalCalendarViewProps, PhotoRequest } from "./journal-calendar-parts";

/** What the hook reads from the screen's props. */
export type UseJournalCalendarOptions = Pick<
  JournalCalendarViewProps,
  "scope" | "anchor" | "today" | "selectedDate" | "entries" | "categoryColors"
>;

export function useJournalCalendar({
  scope,
  anchor,
  today,
  selectedDate,
  entries,
  categoryColors,
}: UseJournalCalendarOptions) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  /** Which photos the Photo of the Day dialog is showing, if it is open. */
  const [photoRequest, setPhotoRequest] = useState<PhotoRequest | undefined>(undefined);
  /**
   * Which day the expenses dialog is showing, if it is open.
   *
   * The date rather than a boolean, so the dialog cannot outlive the day it was
   * opened from: closing the day panel clears it, and a reader who opens a
   * different day gets a dialog keyed to that day rather than a stale total.
   */
  const [expensesDate, setExpensesDate] = useState<string | undefined>(undefined);
  /**
   * Which cell's "Today in history" dialog is open, if any.
   *
   * The date rather than a boolean, for the reason `expensesDate` is one: the
   * dialog must not outlive the cell it was raised from. Only the month and day
   * are used — the year is along for the ride so the dialog can name the date
   * the reader actually pressed.
   *
   * Independent of `selectedDate` on purpose. The question is about a month and
   * a day across every year, not about the open day, so pressing it does not
   * select the cell and closing the day panel does not close it.
   */
  const [historyDate, setHistoryDate] = useState<string | undefined>(undefined);
  /**
   * Which direction has already been found to have nothing left, so its button
   * can go dead rather than re-asking on every press. Cleared by any navigation,
   * because from a new day the answer may well be different.
   */
  const [exhausted, setExhausted] = useState<Partial<Record<AdjacentEntryDirection, boolean>>>({});
  /** The jump in flight, if any — both buttons wait while one is running. */
  const [jumping, setJumping] = useState<AdjacentEntryDirection | undefined>(undefined);

  // The three grids come straight from the library; this component never walks a
  // calendar itself. Memoized because the year scope builds 12 × 42 cells and the
  // inputs only change on a navigation.
  const monthOrWeekGrid = useMemo(() => {
    const options = { anchor, entries, today, selectedDate, categoryColors };
    if (scope === "week") return buildWeekGrid(options);
    if (scope === "weeks") return buildRollingGrid(options);
    if (scope === "month") return buildMonthGrid(options);
    return undefined;
  }, [scope, anchor, entries, today, selectedDate, categoryColors]);
  const yearGrid = useMemo(
    () =>
      scope === "year"
        ? buildYearGrid({ anchor, entries, today, selectedDate, categoryColors })
        : undefined,
    [scope, anchor, entries, today, selectedDate, categoryColors],
  );

  const title = monthOrWeekGrid?.title ?? yearGrid?.title ?? "";
  const entryCount = monthOrWeekGrid?.entryCount ?? yearGrid?.entryCount ?? 0;

  const selectedEntries = useMemo(
    () =>
      selectedDate === undefined
        ? []
        : entries
            .filter((entry) => entry.date === selectedDate)
            .sort((a, b) => {
              // Same ordering the cells use: timed first, then by id.
              if (a.time === "" && b.time === "") return a.id - b.id;
              if (a.time === "") return 1;
              if (b.time === "") return -1;
              return a.time === b.time ? a.id - b.id : a.time.localeCompare(b.time);
            }),
    [entries, selectedDate],
  );

  /** Rewrites the URL's calendar params, dropping the ones left undefined. */
  function navigate(next: {
    scope?: JournalCalendarScope;
    anchor?: string;
    date?: string | null;
  }) {
    const params = new URLSearchParams(searchParams.toString());
    if (next.scope !== undefined) params.set("scope", next.scope);
    if (next.anchor !== undefined) params.set("anchor", next.anchor);
    if (next.date === null) params.delete("date");
    else if (next.date !== undefined) params.set("date", next.date);
    // Any move resets the « » buttons: "no earlier entry" was an answer about the
    // day we were on, and from a different day it may not hold.
    setExhausted({});
    router.push(`${pathname}?${params.toString()}`);
  }

  /**
   * Clicking a day selects it; clicking the selected day again clears it. A
   * padding day also moves the anchor, so clicking into next month's tail takes
   * you there rather than selecting a day you can't see in context.
   */
  function selectDay(day: CalendarDay) {
    if (day.isSelected) {
      navigate({ date: null });
      return;
    }
    navigate({ date: day.date, ...(day.isCurrentPeriod ? {} : { anchor: day.date }) });
  }

  /**
   * Walks to the previous/next day that actually has an entry.
   *
   * Starts from the open day when there is one, otherwise the anchor: with
   * nothing clicked, "next" sensibly means "the next entry after the period I'm
   * looking at the start of". The search itself is a server round-trip because
   * the grid only holds this period's entries and the answer may be months away.
   */
  async function jumpToAdjacentEntry(direction: AdjacentEntryDirection) {
    if (jumping !== undefined) return;
    setJumping(direction);
    try {
      const result = await adjacentEntryDateAction(selectedDate ?? anchor, direction);
      if (result.ok && result.date !== undefined) {
        // Same move the Jump box makes: land on the day AND open it, because
        // "go to the next entry" is a request to read it, not just to see its month.
        navigate({ anchor: result.date, date: result.date });
        return;
      }
      // No entry that way (or the read failed): mark the direction spent so the
      // button greys out and says why, rather than silently doing nothing.
      setExhausted((current) => ({ ...current, [direction]: true }));
    } finally {
      setJumping(undefined);
    }
  }

  /**
   * Opens an entry on its own screen. Not a dialog: the calendar is for finding an
   * entry, and the full screen is where it is read, edited and linked from.
   */
  function openEntry(id: number) {
    router.push(`/modules/journal/entries/${id}`);
  }

  /** Moves the period one step in the current scope — the ‹ › buttons and a swipe. */
  function step(delta: number) {
    navigate({ anchor: shiftCalendarAnchor(scope, anchor, delta) });
  }

  return {
    router,
    photoRequest,
    setPhotoRequest,
    expensesDate,
    setExpensesDate,
    historyDate,
    setHistoryDate,
    exhausted,
    jumping,
    monthOrWeekGrid,
    yearGrid,
    title,
    entryCount,
    selectedEntries,
    navigate,
    step,
    selectDay,
    jumpToAdjacentEntry,
    openEntry,
  };
}

/** Everything `useJournalCalendar` hands a layout. */
export type JournalCalendarState = ReturnType<typeof useJournalCalendar>;
