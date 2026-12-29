// The one-screen home's words: the greeting, the hero's one-line summary, and each
// system tile's live figure. Plain functions over plain data, so the shell and the
// tiles only print strings (ARCHITECTURE.md: no `reduce` or wording in a .tsx).
//
// See docs/mockups/home-one-screen.html and migrations/0220 (the layout switch).

import { formatCount } from "../shared/glance";
import { formatCents } from "../shared/money";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** "+$1,284.00" / "-$12.50". Zero reads as a gain, as the Control Center prints it. */
export function formatSignedCents(cents: number): string {
  return `${cents >= 0 ? "+" : ""}${formatCents(cents)}`;
}

/** "+0.84%" / "-1.20%". `pct` is already a percentage (0.84 means 0.84%). */
export function formatSignedPct(pct: number): string {
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;
}

/**
 * "Good morning, Min". `hour` is 0–23 on the server's clock (the NAS), which is the
 * household's own time zone. Without a usable first name it is the greeting alone.
 */
export function describeGreeting(hour: number, fullName?: string): string {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw new Error(`describeGreeting: hour must be an integer 0-23, got ${hour}.`);
  }
  const part = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName = fullName?.trim().split(/\s+/)[0];
  return firstName ? `${part}, ${firstName}` : part;
}

/** "Sun 28 Dec". Local calendar fields, no locale lookup, so every server prints the same. */
export function formatShortDay(date: Date): string {
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

export interface HomeGlanceInput {
  today: Date;
  /** Open TODO items, or undefined when the reader can't open Tools. */
  openTodos?: number;
  /** Today's whole-portfolio move in percent, or undefined with no positions. */
  dayMovePct?: number;
}

/**
 * The hero's one line: "Sun 28 Dec · 11 open to-dos · portfolio +0.84%". Each part
 * after the date appears only when its data does, so a reader without Investments
 * never sees a portfolio figure.
 */
export function describeHomeGlance({ today, openTodos, dayMovePct }: HomeGlanceInput): string {
  const parts = [formatShortDay(today)];
  if (openTodos !== undefined) parts.push(formatCount(openTodos, "open to-do", "open to-dos"));
  if (dayMovePct !== undefined) parts.push(`portfolio ${formatSignedPct(dayMovePct)}`);
  return parts.join(" · ");
}

/** What a system tile knows about its own state; `modules` is the fallback for all. */
export type SystemGlanceInput =
  | { kind: "money"; gainLossCents: number; changePct: number }
  | { kind: "todo"; open: number; lists: number }
  | { kind: "journal"; totalCount: number; daysSinceLastEntry?: number }
  | { kind: "classroom"; classes: { name: string; meetsToday: boolean }[] }
  | { kind: "modules"; count: number };

export interface SystemGlance {
  /** The big figure: "+$1,284.00", "11", "Year 5 Maths". */
  headline: string;
  /** The muted words after it: "today · +0.84%". */
  detail: string;
  /** Colours the headline; undefined draws it in ink. */
  tone?: "up" | "down";
}

/** One tile's live figure. Pure wording; the reads happen in the page. */
export function describeSystemGlance(input: SystemGlanceInput): SystemGlance {
  switch (input.kind) {
    case "money":
      return {
        headline: formatSignedCents(input.gainLossCents),
        detail: `today · ${formatSignedPct(input.changePct)}`,
        tone: input.gainLossCents >= 0 ? "up" : "down",
      };
    case "todo":
      return {
        headline: input.open.toLocaleString("en-US"),
        detail: `open ${input.open === 1 ? "to-do" : "to-dos"} · ${formatCount(input.lists, "list", "lists")}`,
      };
    case "journal": {
      const days = input.daysSinceLastEntry;
      const when =
        days === undefined
          ? "nothing written yet"
          : days <= 0
            ? "wrote today"
            : days === 1
              ? "wrote yesterday"
              : `last written ${days} days ago`;
      return {
        headline: input.totalCount.toLocaleString("en-US"),
        detail: `${input.totalCount === 1 ? "entry" : "entries"} · ${when}`,
      };
    }
    case "classroom": {
      const today = input.classes.find((item) => item.meetsToday);
      if (today) return { headline: today.name, detail: "meets today" };
      const next = input.classes[0];
      if (next) return { headline: next.name, detail: "next class" };
      return { headline: "0", detail: "classes" };
    }
    case "modules":
      return { headline: input.count.toLocaleString("en-US"), detail: input.count === 1 ? "module" : "modules" };
  }
}
