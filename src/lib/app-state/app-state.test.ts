import { describe, expect, it } from "vitest";
import { advanceDateState, clearState, getState, listState, setState } from "./app-state";
import { createFakeAppStateRepository } from "./fakes";

const KEY = "journal.ics.last_event_date";

describe("getState / setState / clearState", () => {
  it("returns undefined for a key never recorded", () => {
    expect(getState(createFakeAppStateRepository(), KEY)).toBeUndefined();
  });

  it("records, overwrites and clears a value", () => {
    const repo = createFakeAppStateRepository();
    setState(repo, KEY, "2026-11-30");
    expect(getState(repo, KEY)).toBe("2026-11-30");

    setState(repo, KEY, "2026-12-01");
    expect(getState(repo, KEY)).toBe("2026-12-01");

    clearState(repo, KEY);
    expect(getState(repo, KEY)).toBeUndefined();
  });

  it("does not error when clearing a key that was never recorded", () => {
    expect(() => clearState(createFakeAppStateRepository(), KEY)).not.toThrow();
  });

  it("leaves other keys alone when one is written or cleared", () => {
    const repo = createFakeAppStateRepository({ "other.feature.fact": "kept" });
    setState(repo, KEY, "2026-11-30");
    clearState(repo, KEY);
    expect(listState(repo).map((entry) => entry.key)).toEqual(["other.feature.fact"]);
  });

  it("rejects a key that is not namespaced", () => {
    const repo = createFakeAppStateRepository();
    expect(() => setState(repo, "last_date", "x")).toThrow(/dot-separated/);
    expect(() => setState(repo, "Journal.ICS.date", "x")).toThrow(/dot-separated/);
    expect(() => getState(repo, "")).toThrow();
  });

  it("rejects an empty value", () => {
    expect(() => setState(createFakeAppStateRepository(), KEY, "")).toThrow(/empty/);
  });
});

describe("advanceDateState", () => {
  it("records the date when nothing is stored", () => {
    const repo = createFakeAppStateRepository();
    expect(advanceDateState(repo, KEY, "2026-11-30")).toBe("2026-11-30");
    expect(getState(repo, KEY)).toBe("2026-11-30");
  });

  it("moves forward to a later date", () => {
    const repo = createFakeAppStateRepository({ [KEY]: "2026-11-30" });
    expect(advanceDateState(repo, KEY, "2026-12-05")).toBe("2026-12-05");
  });

  it("never moves backward", () => {
    const repo = createFakeAppStateRepository({ [KEY]: "2026-11-30" });
    expect(advanceDateState(repo, KEY, "2026-03-01")).toBe("2026-11-30");
    expect(getState(repo, KEY)).toBe("2026-11-30");
  });

  it("overwrites a stored value that is not a valid date", () => {
    const repo = createFakeAppStateRepository({ [KEY]: "garbage" });
    expect(advanceDateState(repo, KEY, "2026-01-01")).toBe("2026-01-01");
  });

  it("rejects a date not in YYYY-MM-DD form", () => {
    expect(() => advanceDateState(createFakeAppStateRepository(), KEY, "11/30/2026")).toThrow(
      /YYYY-MM-DD/,
    );
  });
});
