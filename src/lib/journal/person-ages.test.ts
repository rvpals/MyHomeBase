import { describe, expect, it } from "vitest";
import { formatPersonAge, personAgesOnDate } from "./person-ages";
import type { JournalPerson } from "./types";

let nextId = 1;
function person(displayName: string, dateOfBirth: string): JournalPerson {
  return {
    id: nextId++,
    firstName: displayName,
    lastName: "",
    displayName,
    dateOfBirth,
    description: "",
    linkedEntryCount: 0,
    createdAt: "",
    updatedAt: "",
  };
}

describe("personAgesOnDate", () => {
  it("computes years, months and days on the entry date", () => {
    const [age] = personAgesOnDate([person("Liang", "2019-08-16")], "2026-11-28");
    expect(age).toMatchObject({ years: 7, months: 3, days: 12, isBirthday: false });
  });

  it("rolls a month-anniversary on a missing day to the 1st", () => {
    // "31 Feb" doesn't exist, so the 1-month mark after 31 Jan is 1 Mar.
    const born = person("A", "2000-01-31");
    expect(personAgesOnDate([born], "2024-02-29")[0]).toMatchObject({ years: 24, months: 0, days: 29 });
    expect(personAgesOnDate([born], "2024-03-01")[0]).toMatchObject({ years: 24, months: 1, days: 0 });
    expect(personAgesOnDate([born], "2025-03-01")[0]).toMatchObject({ years: 25, months: 1, days: 0 });
  });

  it("never gives negative days, and never counts backwards day to day", () => {
    // The old borrow-a-month count gave 31 Jan → 1 Mar 2024 as "1 month −1 day", and
    // 30 Jan as "1 month 1 day" on 1 Mar 2025 but "1 month 0 days" on 2 Mar.
    for (const birth of ["2000-01-29", "2000-01-30", "2000-01-31", "2000-03-31", "2000-02-29"]) {
      let previous = -1;
      for (let day = 0; day < 120; day += 1) {
        const date = new Date(Date.UTC(2025, 0, 15 + day)).toISOString().slice(0, 10);
        const [age] = personAgesOnDate([person("P", birth)], date);
        expect(age.days).toBeGreaterThanOrEqual(0);
        const totalDays = (age.years * 12 + age.months) * 100 + age.days;
        expect(totalDays).toBeGreaterThan(previous);
        previous = totalDays;
      }
    }
  });

  it("leaves out anyone not yet born on the entry date", () => {
    const ages = personAgesOnDate(
      [person("Born", "1980-05-01"), person("Later", "2026-11-29")],
      "2026-11-28",
    );
    expect(ages.map((age) => age.person.displayName)).toEqual(["Born"]);
  });

  it("leaves out anyone with no date of birth", () => {
    const ages = personAgesOnDate([person("Unknown", ""), person("Known", "1990-01-01")], "2026-01-01");
    expect(ages.map((age) => age.person.displayName)).toEqual(["Known"]);
  });

  it("includes a person born on the entry date and says so", () => {
    const [age] = personAgesOnDate([person("Baby", "2026-11-28")], "2026-11-28");
    expect(age).toMatchObject({ years: 0, months: 0, days: 0, isBirthday: true, isBirthDate: true });
    expect(formatPersonAge(age)).toBe("Born this day");
  });

  it("flags a birthday", () => {
    const [age] = personAgesOnDate([person("Mom", "1955-11-28")], "2026-11-28");
    expect(age).toMatchObject({ years: 71, months: 0, days: 0, isBirthday: true, isBirthDate: false });
  });

  it("turns a Feb 29 birthday over on 1 Mar in a non-leap year", () => {
    const leapling = person("Leap", "2000-02-29");
    expect(personAgesOnDate([leapling], "2025-02-28")[0]).toMatchObject({
      years: 24,
      months: 11,
      days: 30,
    });
    expect(personAgesOnDate([leapling], "2025-03-01")[0]).toMatchObject({
      years: 25,
      months: 0,
      days: 0,
    });
  });

  it("sorts oldest first", () => {
    const ages = personAgesOnDate(
      [person("Young", "2010-01-01"), person("Old", "1950-01-01"), person("Mid", "1980-01-01")],
      "2026-01-01",
    );
    expect(ages.map((age) => age.person.displayName)).toEqual(["Old", "Mid", "Young"]);
  });

  it("throws a readable error for an invalid entry date", () => {
    expect(() => personAgesOnDate([], "2026-02-30")).toThrow(/not a valid date/);
    expect(() => personAgesOnDate([], "")).toThrow(/not a valid date/);
  });
});

describe("formatPersonAge", () => {
  it("writes every unit, singular where it is one", () => {
    expect(formatPersonAge({ years: 7, months: 3, days: 12 })).toBe("7 years 3 months 12 days");
    expect(formatPersonAge({ years: 1, months: 1, days: 1 })).toBe("1 year 1 month 1 day");
    expect(formatPersonAge({ years: 0, months: 3, days: 0 })).toBe("0 years 3 months 0 days");
  });
});
