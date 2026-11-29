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

/**
 * Calendar age from `birth` to `on` (on >= birth): whole years, then whole
 * months, then the leftover days. Borrowing days uses the length of the month
 * *before* `on`, so 31 Jan → 1 Mar is "1 month 1 day" in a leap year.
 *
 * A Feb 29 birthday in a non-leap year turns over on 1 Mar: on 28 Feb the
 * person is still "11 months 30 days" past their last birthday.
 */
function calendarAge(birth: YearMonthDay, on: YearMonthDay) {
  let years = on.year - birth.year;
  let months = on.month - birth.month;
  let days = on.day - birth.day;
  if (days < 0) {
    months -= 1;
    days += daysInMonth(on.year, on.month - 1);
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months, days };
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
