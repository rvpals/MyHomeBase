import { describe, expect, it } from "vitest";
import {
  JOURNAL_DRAFT_VERSION,
  buildJournalDraft,
  isJournalDraftEmpty,
  journalDraftStorageKey,
  parseJournalDraft,
  type JournalDraftFields,
} from "./draft";

const blank: JournalDraftFields = {
  date: "2026-12-18",
  time: "",
  title: "",
  placeName: "",
  categories: [],
  tags: [],
  content: "",
  locations: [],
  persons: [],
  weatherTemp: "",
  weatherUnit: "",
  weatherDescription: "",
  isPinned: false,
  saveLocked: false,
};

const filled: JournalDraftFields = {
  ...blank,
  time: "15:42:00",
  title: "Swim meet",
  content: "Long day at the pool.",
  placeName: "Princeton",
  categories: ["FAMILY"],
  tags: ["swim", "ag3"],
  locations: [{ latitude: 40.35, longitude: -74.66, locationName: "Pool", savedLocationId: 7 }],
  persons: [
    {
      id: 3,
      firstName: "Ada",
      lastName: "Lee",
      displayName: "Ada Lee",
      dateOfBirth: "",
      description: "",
      linkedEntryCount: 2,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ],
  weatherTemp: "-1.5",
  weatherUnit: "C",
  weatherDescription: "Snow",
  isPinned: true,
  saveLocked: true,
};

const now = new Date("2026-12-18T20:42:00.000Z");

describe("buildJournalDraft / parseJournalDraft", () => {
  it("round-trips every field through storage text", () => {
    const draft = buildJournalDraft(filled, now);
    expect(draft.version).toBe(JOURNAL_DRAFT_VERSION);
    expect(draft.savedAt).toBe("2026-12-18T20:42:00.000Z");
    expect(parseJournalDraft(JSON.stringify(draft))).toEqual(draft);
  });

  it("copies arrays, so later edits to the form don't change a built draft", () => {
    const categories = ["A"];
    const draft = buildJournalDraft({ ...blank, categories }, now);
    categories.push("B");
    expect(draft.categories).toEqual(["A"]);
  });

  it("returns undefined for nothing stored", () => {
    expect(parseJournalDraft(null)).toBeUndefined();
    expect(parseJournalDraft("")).toBeUndefined();
  });

  it("returns undefined for text that isn't JSON", () => {
    expect(parseJournalDraft("{not json")).toBeUndefined();
  });

  it("returns undefined for another version", () => {
    const draft = { ...buildJournalDraft(filled, now), version: 99 };
    expect(parseJournalDraft(JSON.stringify(draft))).toBeUndefined();
  });

  it("returns undefined for a wrong field type or a missing field", () => {
    const draft = buildJournalDraft(filled, now);
    expect(parseJournalDraft(JSON.stringify({ ...draft, title: 5 }))).toBeUndefined();
    expect(parseJournalDraft(JSON.stringify({ ...draft, tags: "swim" }))).toBeUndefined();
    const { content: _omitted, ...withoutContent } = draft;
    expect(parseJournalDraft(JSON.stringify(withoutContent))).toBeUndefined();
  });
});

describe("isJournalDraftEmpty", () => {
  it("is empty for a blank form, even with a date, time and toggles set", () => {
    expect(isJournalDraftEmpty({ ...blank, time: "09:00:00", isPinned: true, saveLocked: true })).toBe(true);
  });

  it("treats whitespace-only text as empty", () => {
    expect(isJournalDraftEmpty({ ...blank, title: "   ", content: "\n\n" })).toBe(true);
  });

  it.each([
    ["title", { title: "x" }],
    ["content", { content: "x" }],
    ["place", { placeName: "x" }],
    ["category", { categories: ["A"] }],
    ["tag", { tags: ["a"] }],
    ["location", { locations: filled.locations }],
    ["person", { persons: filled.persons }],
    ["temperature", { weatherTemp: "3" }],
  ])("is not empty once a %s is filled", (_label, change) => {
    expect(isJournalDraftEmpty({ ...blank, ...change })).toBe(false);
  });
});

describe("journalDraftStorageKey", () => {
  it("keeps users apart", () => {
    expect(journalDraftStorageKey(1)).not.toBe(journalDraftStorageKey(2));
  });
});
