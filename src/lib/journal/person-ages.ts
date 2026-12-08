// "How old was everyone on this day?" — the entry viewer's person-info button.
//
// Pure: takes the people and an entry's date, returns each person's exact age on
// that date. The viewer's dialog and any CLI caller run this same function, so
// both agree on who is listed and how a Feb 29 birthday counts.
//
// Who is left out, on purpose:
//   - anyone with no date of birth ("" — not known), and
//   - anyone not yet born on the entry's date.

import type { JournalPerson } from "./types";

/** One person's age on a given date, in calendar years, months and days. */
export interface PersonAgeOnDate {
  person: JournalPerson;
  years: number;
  months: number;
  days: number;
  /** True when the date is this person's birthday (or the day they were born). */
  isBirthday: boolean;
  /** True when the date is the day they were born. */
  isBirthDate: boolean;
}

interface YearMonthDay {
  year: number;
  month: number; // 1-12
  day: number;
}

/** Parses a real calendar date "YYYY-MM-DD", or undefined for anything else. */
function parseIsoDate(value: string): YearMonthDay | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return undefined;
  return { year, month, day };
}

/** Days in a month, month 1-12. Month 0 means December of the year before. */
function daysInMonth(year: number, month: number): number {
  // Day 0 of the next month is the last day of this one. UTC so no DST edge.
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function compareDates(a: YearMonthDay, b: YearMonthDay): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

/** Days since 1970-01-01, for day differences. UTC so no DST edge. */
function epochDay(date: YearMonthDay): number {
  return Date.UTC(date.year, date.month - 1, date.day) / 86_400_000;
}

/**
 * The date `count` whole months after `birth`. A day the target month doesn't
 * have rolls to the 1st of the month after (Min, 2026-12-08): 31 Jan + 1 month
 * is 1 Mar, and a Feb 29 birthday falls on 1 Mar in a non-leap year.
 */
function monthAnniversary(birth: YearMonthDay, count: number): YearMonthDay {
  const zeroBased = birth.month - 1 + count;
  const year = birth.year + Math.floor(zeroBased / 12);
  const month = (zeroBased % 12) + 1;
  if (birth.day <= daysInMonth(year, month)) return { year, month, day: birth.day };
  return month === 12 ? { year: year + 1, month: 1, day: 1 } : { year, month: month + 1, day: 1 };
}

/**
 * Calendar age from `birth` to `on` (on >= birth): whole months up to the last
 * month-anniversary on or before `on`, split into years and months, then the
 * days since that anniversary. Counting from the real anniversary (rather than
 * borrowing the previous month's length) keeps days never negative and never
 * running backwards when the birth day is the 29th-31st.
 *
 * So born 31 Jan: on 1 Mar it is "1 month 0 days", and a Feb 29 birthday in a
 * non-leap year turns over on 1 Mar — on 28 Feb the person is still "11 months
 * 30 days" past their last birthday.
 */
function calendarAge(birth: YearMonthDay, on: YearMonthDay) {
  let totalMonths = (on.year - birth.year) * 12 + (on.month - birth.month);
  if (totalMonths > 0 && compareDates(monthAnniversary(birth, totalMonths), on) > 0) totalMonths -= 1;
  const anniversary = monthAnniversary(birth, totalMonths);
  return {
    years: Math.floor(totalMonths / 12),
    months: totalMonths % 12,
    days: epochDay(on) - epochDay(anniversary),
  };
}

/**
 * Every person born on or before `entryDate`, with their age on that date,
 * oldest first (ties by display name). Throws a readable error when the entry
 * date itself is not a valid "YYYY-MM-DD" date.
 */
export function personAgesOnDate(persons: JournalPerson[], entryDate: string): PersonAgeOnDate[] {
  const on = parseIsoDate(entryDate);
  if (!on) throw new Error(`"${entryDate}" is not a valid date (expected YYYY-MM-DD).`);

  const results: { age: PersonAgeOnDate; birth: YearMonthDay }[] = [];
  for (const person of persons) {
    const birth = parseIsoDate(person.dateOfBirth);
    if (!birth) continue; // not known
    if (compareDates(birth, on) > 0) continue; // not born yet
    const { years, months, days } = calendarAge(birth, on);
    results.push({
      birth,
      age: {
        person,
        years,
        months,
        days,
        isBirthday: months === 0 && days === 0,
        isBirthDate: compareDates(birth, on) === 0,
      },
    });
  }

  results.sort(
    (a, b) =>
      compareDates(a.birth, b.birth) ||
      a.age.person.displayName.localeCompare(b.age.person.displayName),
  );
  return results.map((result) => result.age);
}

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

/** "7 years 3 months 12 days"; "Born this day" for an age of zero. */
export function formatPersonAge(age: Pick<PersonAgeOnDate, "years" | "months" | "days">): string {
  if (age.years === 0 && age.months === 0 && age.days === 0) return "Born this day";
  return `${plural(age.years, "year")} ${plural(age.months, "month")} ${plural(age.days, "day")}`;
}
