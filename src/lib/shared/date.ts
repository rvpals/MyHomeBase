// Pure — no I/O. Local-calendar date helpers shared by any domain that keys data
// by "the day it happened" rather than by an instant.
//
// Everything here works in the server's LOCAL timezone and returns "YYYY-MM-DD".
// Deliberately not `toISOString().slice(0, 10)`, which shifts to UTC and picks
// tomorrow's date for part of every evening in a negative-offset timezone — that
// would file an evening snapshot under the wrong trading day.

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** A Date's local-clock fields, each zero-padded to two digits (the year to four). */
export interface LocalDateTimeParts {
  year: string;
  month: string;
  day: string;
  hours: string;
  minutes: string;
  seconds: string;
}

/**
 * A Date's local-clock fields, padded, for a caller that needs a stamp in its own
 * layout: an archive name (`2026-10-09-17-00-00`), a file suffix (`20261009-170000`),
 * a PGN date (`2026.10.09`). Each caller writes its own template, so its string
 * stays exactly what it was. For plain `YYYY-MM-DD` / `HH:MM`, use
 * `toIsoDateLocal` / `toLocalTimeLabel`.
 */
export function localDateTimeParts(date: Date): LocalDateTimeParts {
  return {
    year: String(date.getFullYear()),
    month: pad(date.getMonth() + 1),
    day: pad(date.getDate()),
    hours: pad(date.getHours()),
    minutes: pad(date.getMinutes()),
    seconds: pad(date.getSeconds()),
  };
}

/**
 * Whether `value` is shaped `YYYY-MM-DD` AND is a day the calendar has -- so
 * `2026-02-31` and `2026-13-01` are rejected, which a shape regex alone accepts.
 *
 * Round-trips through a UTC-anchored `Date`: a bare date has no zone to shift it,
 * and an impossible day rolls over into a different string. For a zod schema,
 * `.refine(isRealIsoDate, "<your message>")`, so each domain keeps its own wording.
 */
export function isRealIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** A Date as a local-calendar "YYYY-MM-DD". */
export function toIsoDateLocal(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * An instant formatted the way SQLite's `datetime('now')` does — `YYYY-MM-DD HH:MM:SS`
 * in **UTC**, space-separated.
 *
 * Use this for any value compared against, or stored alongside, a column defaulting to
 * `datetime('now')`. Those comparisons are *string* comparisons, and
 * `toISOString()` would produce `2026-08-16T14:30:00.000Z`, whose "T" sorts after the
 * space in every stored value — so an ISO cutoff silently matches rows it shouldn't.
 *
 * UTC, unlike the local-calendar helpers above, because that is what SQLite writes.
 */
export function toSqliteTimestampUtc(date: Date): string {
  return date.toISOString().replace("T", " ").slice(0, 19);
}

/** Today, local-calendar. `now` is injectable so tests don't depend on the clock. */
export function todayIsoLocal(now: Date = new Date()): string {
  return toIsoDateLocal(now);
}

/**
 * The calendar date of an instant in a *named* timezone, as "YYYY-MM-DD".
 *
 * The exception to this file's local-clock rule, and it exists for one reason:
 * some calendars are not the server's. "Is the US market open today?" is a
 * question about New York's date, and answering it from the NAS's local date
 * would be silently wrong the moment the box is set to anything else — and
 * wrong for several hours either side of midnight even when it isn't.
 *
 * Assembled from `formatToParts`, never from a locale whose short date format
 * happens to be ISO. That shortcut (`new Intl.DateTimeFormat("en-CA").format`)
 * shipped here and broke on the NAS: Synology's Node is a **small-icu** build
 * carrying only `en-US` locale data, so `en-CA` silently resolves to `en-US`
 * and the same code that returns "2026-11-11" on a dev box returns
 * "11/11/2026" in production. The zone conversion was right; only the digit
 * order was wrong, and every caller validating the shape then threw. Parts are
 * *tagged* (`year`/`month`/`day`) rather than ordered, so reassembling them is
 * the one reading no locale fallback can rearrange.
 *
 * `timeZone` is an IANA name such as "America/New_York"; an unrecognised one
 * throws from `Intl`, which is the right outcome for a typo in a constant.
 */
export function todayIsoInZone(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const part = (type: "year" | "month" | "day"): string => {
    const found = parts.find((candidate) => candidate.type === type);
    // Unreachable with the options above, but a silent `undefined` here would
    // produce "undefined-11-11" rather than a thrown error, and the callers of
    // this function key database rows by its result.
    if (!found) throw new Error(`Intl returned no ${type} for timezone "${timeZone}".`);
    return found.value;
  };

  return `${part("year")}-${part("month")}-${part("day")}`;
}

/**
 * An instant as a local-clock `HH:MM`, for labelling something already filed
 * under a local-calendar date.
 *
 * The counterpart to `toIsoDateLocal`, and it exists because the obvious
 * shortcut is wrong in a way that is easy to ship: `toISOString().slice(11, 16)`
 * reads the *UTC* clock, so a register taken at 23:01 in a negative-offset
 * timezone gets labelled "03:01" — and worse, labelled 03:01 on a day it was
 * already correctly filed under, because the date came from the local clock and
 * the label came from the UTC one. Two clocks for one event is the bug; this
 * keeps the label on the same clock as the date.
 *
 * Pair with `toIsoDateLocal(instant)`, never with a UTC date slice.
 */
export function toLocalTimeLabel(instant: Date): string {
  return `${pad(instant.getHours())}:${pad(instant.getMinutes())}`;
}

/** Parses "YYYY-MM-DD" as a local-midnight Date. Throws on anything else. */
export function parseIsoDateLocal(isoDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) throw new Error(`Expected a YYYY-MM-DD date, got "${isoDate}".`);

  const [, year, month, day] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  // Rejects a well-formed but impossible date like 2026-02-31, which the Date
  // constructor would silently roll forward to March.
  if (toIsoDateLocal(date) !== isoDate.trim()) throw new Error(`"${isoDate}" is not a real date.`);
  return date;
}

/**
 * `isoDate` moved by whole days — negative goes back, positive forward.
 *
 * Day arithmetic through `Date.setDate`, not by adding milliseconds: a day is
 * not always 86,400,000ms. On a spring-forward date in a DST timezone it is 23
 * hours, so "+1 day" done by millisecond arithmetic lands at 23:00 on the *same*
 * calendar day and `toIsoDateLocal` then hands back the date you started from.
 * `setDate` is calendar arithmetic and rolls the month and the year itself.
 */
export function shiftIsoDate(isoDate: string, days: number): string {
  if (!Number.isInteger(days)) throw new Error(`Expected a whole number of days, got ${days}.`);
  const date = parseIsoDateLocal(isoDate);
  date.setDate(date.getDate() + days);
  return toIsoDateLocal(date);
}

/**
 * The Monday of the week containing `isoDate`. Monday rather than Sunday because
 * a trading week is Monday-to-Friday — a Sunday-start week would split Friday's
 * session from the four days it belongs with.
 */
export function startOfWeekIso(isoDate: string): string {
  const date = parseIsoDateLocal(isoDate);
  // getDay(): 0 = Sunday. Sunday belongs to the week that started 6 days earlier.
  const daysSinceMonday = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - daysSinceMonday);
  return toIsoDateLocal(date);
}

/** The first day of the month containing `isoDate`. */
export function startOfMonthIso(isoDate: string): string {
  const date = parseIsoDateLocal(isoDate);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-01`;
}

/** The first day of the year containing `isoDate`. */
export function startOfYearIso(isoDate: string): string {
  return `${parseIsoDateLocal(isoDate).getFullYear()}-01-01`;
}

/**
 * A span expressed the way a person counts one: whole years, then whole months, then
 * leftover days.
 *
 * All three are non-negative. A future date yields all zeros rather than negatives —
 * see `calendarAgeSince`.
 */
export interface CalendarAge {
  years: number;
  months: number;
  days: number;
}

/**
 * How long ago `isoDate` was, in calendar years, months and days.
 *
 * Calendar arithmetic, not division. `days / 365` would call a photo taken on
 * 2019-06-09 and viewed on 2025-06-09 "5 years, 11 months" because of the leap days in
 * between, when the answer a reader wants is "6 years". So the units are subtracted
 * field by field and borrowed when negative — days from the length of the month
 * preceding `now`, months from a year — which is what makes an exact anniversary come
 * out as a clean `{ years: n, months: 0, days: 0 }`.
 *
 * The months are counted by walking `isoDate` forward a month at a time and measuring
 * what is left, rather than by subtracting the day-of-month fields and borrowing. A
 * borrow has to pick *some* month to borrow from, and every choice is wrong somewhere:
 * borrowing from the month before `now` turns 2026-01-31 -> 2026-03-01 into "1 month,
 * -2 days" (February's 28 can't cover a 30-day deficit), and borrowing from the month
 * `isoDate` falls in overstates every ordinary mid-month span. Walking sidesteps the
 * choice — the leftover is a real count of days between two real dates, so it can
 * never come out negative.
 *
 * The one subtlety is what "one month after the 31st" means when the target month is
 * shorter. It clamps to the last day of that month, so 2026-01-31 + 1 month is 28 Feb
 * and the span to 2026-03-01 reads "1 month, 1 day" — the answer a person gives. The
 * clamp is also what keeps an exact anniversary at `{ years: n, months: 0, days: 0 }`.
 *
 * A date in the future returns all zeros. A camera with a wrong clock, or a photo
 * copied with a stamp from next week, is not worth a "-3 days" in a card title, and
 * the caller cannot do anything more useful with a negative span than treat it as now.
 *
 * `now` is a parameter so callers and tests are not at the mercy of the clock.
 */
export function calendarAgeSince(isoDate: string, now: Date = new Date()): CalendarAge {
  const then = parseIsoDateLocal(isoDate);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (then.getTime() >= today.getTime()) return { years: 0, months: 0, days: 0 };

  /**
   * `then` advanced by `count` whole months, clamped to the last day of the target
   * month. Day 0 of the following month is that month's last day, which is where the
   * 28/29/30/31 comes from — no leap-year special case anywhere in this file.
   */
  const monthsAfterThen = (count: number): Date => {
    const lastDayOfTarget = new Date(then.getFullYear(), then.getMonth() + count + 1, 0).getDate();
    return new Date(
      then.getFullYear(),
      then.getMonth() + count,
      Math.min(then.getDate(), lastDayOfTarget),
    );
  };

  // The month gap by field, then one step back if that lands past `now` — which it
  // does whenever the day-of-month hasn't come round yet.
  let months =
    (today.getFullYear() - then.getFullYear()) * 12 + (today.getMonth() - then.getMonth());
  if (monthsAfterThen(months).getTime() > today.getTime()) months -= 1;

  // Both are local midnight, so this division is exact except across a DST boundary,
  // where one of the days is 23 or 25 hours long — hence the rounding.
  const days = Math.round((today.getTime() - monthsAfterThen(months).getTime()) / 86_400_000);

  return { years: Math.floor(months / 12), months: months % 12, days };
}

/** `1 day` / `2 days`, and the same for the other two units. */
function unit(value: number, name: string): string {
  return `${value} ${name}${value === 1 ? "" : "s"}`;
}

/**
 * A `CalendarAge` as English: `"6 years, 2 months, 20 days ago"`.
 *
 * Zero units are dropped, so an exact anniversary reads `"6 years ago"` rather than
 * `"6 years, 0 months, 0 days ago"`, and a photo from last week reads `"3 days ago"`
 * with no leading zeros to wade through. An all-zero span — today, or a future date
 * `calendarAgeSince` clamped — is `"today"`, since "0 days ago" is a strange way to
 * say it.
 *
 * Middle zeros are dropped too: `{ years: 2, months: 0, days: 5 }` is "2 years,
 * 5 days ago". Keeping the "0 months" would be more literal and reads worse.
 */
export function formatCalendarAge(age: CalendarAge): string {
  const parts: string[] = [];
  if (age.years > 0) parts.push(unit(age.years, "year"));
  if (age.months > 0) parts.push(unit(age.months, "month"));
  if (age.days > 0) parts.push(unit(age.days, "day"));

  if (parts.length === 0) return "today";
  return `${parts.join(", ")} ago`;
}

/**
 * How `isoDate` relates to `today`, in the plainest words: `"today"`,
 * `"yesterday"`, `"3 days ago"`, `"tomorrow"`, `"in 4 days"`.
 *
 * Deliberately not `formatCalendarAge(calendarAgeSince(...))`, though that pair
 * already describes a span. Two reasons they answer a different question:
 *
 * - That pair clamps a future date to `"today"`, which is right for a photo (a
 *   camera with a wrong clock) and wrong for a register, where a date ahead of
 *   today is a mistake worth naming out loud rather than hiding.
 * - It scales to years and months, so a correction made the next morning reads
 *   `"1 day ago"` here but would need the same words assembled from a
 *   `CalendarAge` whose `days` field is only the *leftover* after whole months.
 *
 * Both sides are local-calendar days rather than instants, so the difference is
 * a whole number of days by construction and there is no "23 hours ago" case.
 * The subtraction rounds because a span crossing a DST boundary contains a 23-
 * or 25-hour day — the same reason `calendarAgeSince` rounds.
 */
export function describeDayOffset(isoDate: string, today: string): string {
  const days = Math.round(
    (parseIsoDateLocal(isoDate).getTime() - parseIsoDateLocal(today).getTime()) / 86_400_000,
  );

  if (days === 0) return "today";
  if (days === -1) return "yesterday";
  if (days === 1) return "tomorrow";
  return days < 0 ? `${unit(-days, "day")} ago` : `in ${unit(days, "day")}`;
}

/**
 * A short, human duration for a job that just finished — "1.4s", "2m 05s".
 *
 * For reporting elapsed wall-clock time back to the reader, not for arithmetic.
 * The thresholds are chosen so the number always carries information: under a
 * second, whole milliseconds; under a minute, one decimal place (1.4s is worth
 * distinguishing from 1.9s); above that, minutes and zero-padded seconds,
 * because "2m 5s" misreads as 2.5 minutes at a glance.
 *
 * A negative input is clamped to zero rather than rendered with a sign: it can
 * only come from a clock adjustment mid-job, and "-3s elapsed" is never the
 * right thing to show.
 */
export function formatDurationShort(milliseconds: number): string {
  const total = Math.max(0, milliseconds);

  if (total < 1000) return `${Math.round(total)}ms`;

  const seconds = total / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;

  const wholeMinutes = Math.floor(seconds / 60);
  const leftoverSeconds = Math.round(seconds - wholeMinutes * 60);
  // 59.6s rounds to 60 and would render "2m 60s"; carry it into the minute.
  if (leftoverSeconds === 60) return `${wholeMinutes + 1}m 00s`;

  return `${wholeMinutes}m ${String(leftoverSeconds).padStart(2, "0")}s`;
}
