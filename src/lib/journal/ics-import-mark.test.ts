import { describe, expect, it } from "vitest";
import { createFakeAppStateRepository, getState } from "@/lib/app-state";
import type { ImportSummary } from "@/lib/csv-import";
import {
  ICS_LAST_EVENT_DATE_KEY,
  latestImportedEventDate,
  recordIcsImportMark,
  suggestIcsFromDate,
} from "./ics-import-mark";
import type { IcsEvent } from "./types";

function event(date: string, overrides: Partial<IcsEvent> = {}): IcsEvent {
  return {
    uid: `uid-${date}`,
    summary: "Event",
    description: "",
    location: "",
    date,
    time: "09:00",
    isAllDay: false,
    endDate: date,
    endTime: "10:00",
    isRecurring: false,
    calendarName: "Family",
    ...overrides,
  };
}

function summary(statuses: ImportSummary["results"][number]["status"][]): ImportSummary {
  const results = statuses.map((status, index) => ({ rowNumber: index + 1, status }));
  return {
    importedCount: results.filter((r) => r.status === "imported").length,
    updatedCount: results.filter((r) => r.status === "updated").length,
    skippedCount: results.filter((r) => r.status === "skipped").length,
    results,
  };
}

describe("latestImportedEventDate", () => {
  it("takes the latest date among imported and refreshed events", () => {
    const events = [event("2026-11-01"), event("2026-11-20"), event("2026-11-10")];
    expect(latestImportedEventDate(events, summary(["imported", "updated", "imported"]))).toBe(
      "2026-11-20",
    );
  });

  it("ignores skipped events, even when they are the latest", () => {
    const events = [event("2026-11-01"), event("2026-12-25")];
    expect(latestImportedEventDate(events, summary(["imported", "skipped"]))).toBe("2026-11-01");
  });

  it("counts an all-day event", () => {
    const events = [event("2026-12-24", { isAllDay: true, time: "" })];
    expect(latestImportedEventDate(events, summary(["imported"]))).toBe("2026-12-24");
  });

  it("returns undefined when nothing was written", () => {
    const events = [event("2026-11-01")];
    expect(latestImportedEventDate(events, summary(["skipped"]))).toBeUndefined();
    expect(latestImportedEventDate([], summary([]))).toBeUndefined();
  });
});

describe("recordIcsImportMark", () => {
  it("records the mark on a first import", () => {
    const repo = createFakeAppStateRepository();
    const result = recordIcsImportMark(repo, [event("2026-11-30")], summary(["imported"]));
    expect(result).toBe("2026-11-30");
    expect(getState(repo, ICS_LAST_EVENT_DATE_KEY)).toBe("2026-11-30");
  });

  it("does not move the mark back when an older range is re-imported", () => {
    const repo = createFakeAppStateRepository({ [ICS_LAST_EVENT_DATE_KEY]: "2026-11-30" });
    const result = recordIcsImportMark(repo, [event("2026-03-01")], summary(["updated"]));
    expect(result).toBe("2026-11-30");
  });

  it("leaves the mark unchanged when the run wrote nothing", () => {
    const repo = createFakeAppStateRepository({ [ICS_LAST_EVENT_DATE_KEY]: "2026-11-30" });
    expect(recordIcsImportMark(repo, [event("2027-01-01")], summary(["skipped"]))).toBe(
      "2026-11-30",
    );
    expect(recordIcsImportMark(createFakeAppStateRepository(), [], summary([]))).toBeUndefined();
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
