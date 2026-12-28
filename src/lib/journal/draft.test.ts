import { describe, expect, it } from "vitest";
import {
  JOURNAL_DRAFT_VERSION,
  MAX_JOURNAL_DRAFT_JSON_LENGTH,
  buildJournalDraft,
  discardJournalDraft,
  getJournalDraft,
  isJournalDraftEmpty,
  journalDraftPreview,
  journalDraftStorageKey,
  parseJournalDraft,
  pickNewerJournalDraft,
  saveJournalDraft,
  type JournalDraftFields,
} from "./draft";
import { InMemoryJournalDraftRepository } from "./draft-fakes";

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

describe("parseJournalDraft savedAt", () => {
  it("rejects a savedAt that isn't a timestamp, since it orders the two copies", () => {
    const draft = buildJournalDraft(filled, now);
    expect(parseJournalDraft(JSON.stringify({ ...draft, savedAt: "yesterday-ish" }))).toBeUndefined();
  });
});

describe("pickNewerJournalDraft", () => {
  const older = buildJournalDraft(filled, new Date("2026-12-18T10:00:00.000Z"));
  const newer = buildJournalDraft({ ...filled, title: "Later" }, new Date("2026-12-18T11:00:00.000Z"));

  it("picks the later savedAt, whichever side it is on", () => {
    expect(pickNewerJournalDraft(older, newer)).toBe(newer);
    expect(pickNewerJournalDraft(newer, older)).toBe(newer);
  });

  it("returns the one that exists, or undefined for neither", () => {
    expect(pickNewerJournalDraft(undefined, older)).toBe(older);
    expect(pickNewerJournalDraft(older, undefined)).toBe(older);
    expect(pickNewerJournalDraft(undefined, undefined)).toBeUndefined();
  });

  it("keeps the first on a tie", () => {
    const twin = { ...older, title: "Twin" };
    expect(pickNewerJournalDraft(older, twin)).toBe(older);
  });
});

describe("journalDraftPreview", () => {
  it("uses the title when there is one", () => {
    expect(journalDraftPreview(filled)).toBe("Swim meet");
  });

  it("falls back to the content, with line breaks folded", () => {
    expect(journalDraftPreview({ ...blank, content: "First line\n\nsecond  line" })).toBe("First line second line");
  });

  it("cuts a long text with an ellipsis inside the limit", () => {
    const preview = journalDraftPreview({ ...blank, content: "word ".repeat(40) }, 20);
    expect(preview.length).toBeLessThanOrEqual(20);
    expect(preview.endsWith("…")).toBe(true);
  });

  it("is empty when there is no title or content", () => {
    expect(journalDraftPreview({ ...blank, tags: ["a"] })).toBe("");
  });
});

describe("server draft use-cases", () => {
  const draft = buildJournalDraft(filled, now);

  it("saves, reads back and discards one user's draft", () => {
    const repo = new InMemoryJournalDraftRepository();
    expect(saveJournalDraft(repo, 1, draft)).toEqual(draft);
    expect(getJournalDraft(repo, 1)).toEqual(draft);
    expect(repo.rows.get(1)?.savedAt).toBe(draft.savedAt);
    discardJournalDraft(repo, 1);
    expect(getJournalDraft(repo, 1)).toBeUndefined();
  });

  it("keeps users apart and lets the latest save win", () => {
    const repo = new InMemoryJournalDraftRepository();
    saveJournalDraft(repo, 1, draft);
    const later = buildJournalDraft({ ...filled, title: "Rewritten" }, new Date("2026-12-19T08:00:00.000Z"));
    saveJournalDraft(repo, 1, later);
    expect(getJournalDraft(repo, 1)?.title).toBe("Rewritten");
    expect(getJournalDraft(repo, 2)).toBeUndefined();
  });

  it("removes the stored draft instead of keeping an empty form", () => {
    const repo = new InMemoryJournalDraftRepository();
    saveJournalDraft(repo, 1, draft);
    expect(saveJournalDraft(repo, 1, buildJournalDraft(blank, now))).toBeUndefined();
    expect(repo.rows.has(1)).toBe(false);
  });

  it("rejects a draft of the wrong shape and stores nothing", () => {
    const repo = new InMemoryJournalDraftRepository();
    expect(() => saveJournalDraft(repo, 1, { ...draft, title: 5 })).toThrow();
    expect(() => saveJournalDraft(repo, 1, "not a draft")).toThrow();
    expect(repo.rows.size).toBe(0);
  });

  it("rejects a draft over the size ceiling", () => {
    const repo = new InMemoryJournalDraftRepository();
    const huge = { ...draft, content: "x".repeat(MAX_JOURNAL_DRAFT_JSON_LENGTH) };
    expect(() => saveJournalDraft(repo, 1, huge)).toThrow(/too large/);
    expect(repo.rows.size).toBe(0);
  });

  it("reads an unreadable row as no draft rather than failing", () => {
    const repo = new InMemoryJournalDraftRepository();
    repo.saveDraft(1, { draftJson: "{broken", savedAt: draft.savedAt });
    expect(getJournalDraft(repo, 1)).toBeUndefined();
  });
});
