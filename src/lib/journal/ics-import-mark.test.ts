import { describe, expect, it } from "vitest";
import { createFakeAppStateRepository, getState } from "@/lib/app-state";
import {
  ICS_LAST_EVENT_DATE_KEY,
  ICS_LAST_IMPORT_DATE_KEY,
  getIcsImportMark,
  recordIcsImportMark,
  suggestIcsFromDate,
} from "./ics-import-mark";

// Local-calendar constructors, so the expected YYYY-MM-DD matches todayIsoLocal.
const DEC_29 = new Date(2026, 11, 29, 12, 0);
const JAN_05 = new Date(2027, 0, 5, 12, 0);

describe("recordIcsImportMark", () => {
  it("records the run date, not any event date", () => {
    const repo = createFakeAppStateRepository();
    expect(recordIcsImportMark(repo, DEC_29)).toBe("2026-12-29");
    expect(getState(repo, ICS_LAST_IMPORT_DATE_KEY)).toBe("2026-12-29");
  });

  it("moves forward on a later run", () => {
    const repo = createFakeAppStateRepository({ [ICS_LAST_IMPORT_DATE_KEY]: "2026-12-29" });
    expect(recordIcsImportMark(repo, JAN_05)).toBe("2027-01-05");
  });

  it("never moves backward, e.g. after a clock correction", () => {
    const repo = createFakeAppStateRepository({ [ICS_LAST_IMPORT_DATE_KEY]: "2027-01-05" });
    expect(recordIcsImportMark(repo, DEC_29)).toBe("2027-01-05");
  });

  it("leaves the old event-date key untouched", () => {
    const repo = createFakeAppStateRepository({ [ICS_LAST_EVENT_DATE_KEY]: "2027-03-01" });
    recordIcsImportMark(repo, DEC_29);
    expect(getState(repo, ICS_LAST_EVENT_DATE_KEY)).toBe("2027-03-01");
  });
});

describe("getIcsImportMark", () => {
  it("returns the recorded run date", () => {
    const repo = createFakeAppStateRepository({
      [ICS_LAST_IMPORT_DATE_KEY]: "2026-12-20",
      [ICS_LAST_EVENT_DATE_KEY]: "2026-11-30",
    });
    expect(getIcsImportMark(repo, DEC_29)).toBe("2026-12-20");
  });

  it("falls back to the old event-date mark when it is not in the future", () => {
    const repo = createFakeAppStateRepository({ [ICS_LAST_EVENT_DATE_KEY]: "2026-11-30" });
    expect(getIcsImportMark(repo, DEC_29)).toBe("2026-11-30");
    const sameDay = createFakeAppStateRepository({ [ICS_LAST_EVENT_DATE_KEY]: "2026-12-29" });
    expect(getIcsImportMark(sameDay, DEC_29)).toBe("2026-12-29");
  });

  it("ignores an old event-date mark in the future", () => {
    const repo = createFakeAppStateRepository({ [ICS_LAST_EVENT_DATE_KEY]: "2027-03-01" });
    expect(getIcsImportMark(repo, DEC_29)).toBeUndefined();
  });

  it("returns undefined when nothing usable is recorded", () => {
    expect(getIcsImportMark(createFakeAppStateRepository(), DEC_29)).toBeUndefined();
    const garbled = createFakeAppStateRepository({ [ICS_LAST_EVENT_DATE_KEY]: "soon" });
    expect(getIcsImportMark(garbled, DEC_29)).toBeUndefined();
  });
});

describe("suggestIcsFromDate", () => {
  it("subtracts the 7-day overlap", () => {
    expect(suggestIcsFromDate("2026-11-30")).toBe("2026-11-23");
  });

  it("crosses a month and a year boundary", () => {
    expect(suggestIcsFromDate("2026-03-03")).toBe("2026-02-24");
    expect(suggestIcsFromDate("2027-01-04")).toBe("2026-12-28");
  });

  it("returns a blank From date when there is no usable mark", () => {
    expect(suggestIcsFromDate(undefined)).toBe("");
    expect(suggestIcsFromDate("not-a-date")).toBe("");
  });
});
