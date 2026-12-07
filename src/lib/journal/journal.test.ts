import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearCategoryIcon,
  clearTagIcon,
  createEntry,
  deleteCategory,
  deleteEntry,
  deleteFilter,
  countAllEntries,
  clearAllEntries,
  deleteTag,
  findEntries,
  generateMissingTaxonomyIcons,
  getCategoryIcon,
  getFilter,
  listFilters,
  saveFilter,
  listFilterCategories,
  getEntry,
  getEntryNeighbors,
  getTagIcon,
  listCategories,
  listEntries,
  listLogEntries,
  listNonLogEntries,
  withLogCondition,
  withLockedCondition,
  listRecentEntries,
  searchEntries,
  listTags,
  listTodayInHistory,
  listTopCategories,
  listTopTags,
  setCategoryIcon,
  setCategoryColor,
  categoryColorMap,
  setLocked,
  setPinned,
  setTagIcon,
  updateEntry,
  upsertCategory,
  upsertTag,
} from "./journal";
import { emptyFilter } from "./filters";
import { MAX_JOURNAL_ICON_BYTES } from "./schema";
import type { JournalRepository } from "./ports";
import { describeEntriesSql } from "./entries-sql";
import type { EntryWriteData } from "./schema";
import type {
  EntryLocation,
  JournalCategory,
  JournalEntry,
  JournalFilterCondition,
  JournalTag,
  JournalTaxonomyIcon,
  SavedJournalFilter,
} from "./types";

// Hand-written in-memory fake. It models the managed category/tag lists and the
// entry<->name pairings (as the arrays on each entry) so the auto-register rule
// and the delete-detaches-pairings rule can be asserted without a database.
function fakeRepo(recycledCount = 0): JournalRepository {
  let entries: JournalEntry[] = [];
  let categories: JournalCategory[] = [];
  let tags: JournalTag[] = [];
  const categoryIcons = new Map<string, JournalTaxonomyIcon>();
  const tagIcons = new Map<string, JournalTaxonomyIcon>();
  let savedFilters: SavedJournalFilter[] = [];
  let nextFilterId = 1;
  let nextEntryId = 1;
  let nextLocationId = 1;
  const now = "2026-01-01T00:00:00.000Z";

  function toLocations(entryId: number, inputs: EntryWriteData["locations"]): EntryLocation[] {
    return inputs.map((location, index) => ({
      id: nextLocationId++,
      entryId,
      latitude: location.latitude,
      longitude: location.longitude,
      locationName: location.locationName,
      // Carried through, or `countEntriesBySavedLocation` below would only ever
      // see undefined and its tests would pass without proving anything.
      savedLocationId: location.savedLocationId,
      sortOrder: index,
    }));
  }

  function assemble(id: number, input: EntryWriteData): JournalEntry {
    return {
      id,
      date: input.date,
      time: input.time,
      title: input.title,
      content: input.content,
      placeName: input.placeName,
      weather: input.weather,
      isPinned: input.isPinned,
      isLocked: input.isLocked,
      isEncrypted: input.isEncrypted,
      titleEncrypted: input.titleEncrypted,
      contentEncrypted: input.contentEncrypted,
      passwordHint: input.passwordHint,
      categories: [...input.categories],
      tags: [...input.tags],
      locations: toLocations(id, input.locations),
      source: input.source,
      externalId: input.externalId,
      externalContent: input.externalContent,
      createdAt: now,
      updatedAt: now,
    };
  }

  return {
    listEntries() {
      return [...entries];
    },
    listRecentEntries(limit) {
      return [...entries]
        .sort((a, b) => (a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1))
        .slice(0, limit);
    },
    listEntriesByMonthDay(monthDay) {
      return entries
        .filter((entry) => entry.date.slice(5) === monthDay)
        .sort((a, b) => (a.date < b.date ? 1 : -1));
    },
    listEntriesInDateRange(startDate, endDate) {
      return entries
        .filter((entry) => entry.date >= startDate && entry.date <= endDate)
        .sort((a, b) => (a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1));
    },
    findAdjacentEntryDate(fromDate, direction) {
      const dates = entries.map((entry) => entry.date).sort();
      return direction === "prev"
        ? dates.reverse().find((date) => date < fromDate)
        : dates.find((date) => date > fromDate);
    },
    countEntriesBySavedLocation() {
      const counts = new Map<number, number>();
      for (const entry of entries) {
        // Distinct per entry, matching the SQL: two pins at one place is one
        // entry that happened there.
        const seen = new Set<number>();
        for (const location of entry.locations) {
          if (location.savedLocationId === undefined) continue;
          seen.add(location.savedLocationId);
        }
        for (const id of seen) counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      return counts;
    },
    listEntriesBySavedLocation(savedLocationId) {
      return entries
        .filter((entry) =>
          entry.locations.some((location) => location.savedLocationId === savedLocationId),
        )
        .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    },
    searchEntries(term, limit) {
      const needle = term.toLowerCase();
      return entries
        .filter(
          (entry) =>
            entry.date.toLowerCase().includes(needle) ||
            entry.time.toLowerCase().includes(needle) ||
            entry.title.toLowerCase().includes(needle) ||
            entry.content.toLowerCase().includes(needle) ||
            entry.placeName.toLowerCase().includes(needle) ||
            entry.categories.some((name) => name.toLowerCase().includes(needle)) ||
            entry.tags.some((name) => name.toLowerCase().includes(needle)),
        )
        .sort((a, b) => (a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1))
        .slice(0, limit);
    },
    // An in-memory stand-in for the compiled SQL. Only the operators the tests
    // below exercise are implemented — enough to prove the use-case's own rules
    // (limit validation, empty filter = everything). buildFilterSql's full
    // operator matrix is covered directly in filters.test.ts against the SQL it
    // emits, which is the thing that actually runs in production.
    findEntries(filter, limit) {
      const matchesCondition = (entry: JournalEntry, condition: JournalFilterCondition): boolean => {
        switch (condition.field) {
          case "title":
            return condition.operator === "contains"
              ? entry.title.toLowerCase().includes((condition.value ?? "").toLowerCase())
              : true;
          case "category":
            return condition.operator === "hasAny"
              ? entry.categories.some((name) => (condition.values ?? []).includes(name))
              : !entry.categories.some((name) => (condition.values ?? []).includes(name));
          case "isPinned":
            return entry.isPinned === (condition.value === "true");
          // Boolean fields compare against the strings "true"/"false", matching the
          // `kind: "boolean"` branch of compileCondition in filters.ts — and matching
          // its reading of anything that is not "false" as yes.
          //
          // These two cases are not optional padding. Without them the switch fell
          // through to `default: return true`, so an `isLocked`/`isEncrypted`
          // condition matched EVERY entry: the Unlocked-tab tests below were asking
          // the fake a question it could not answer, and failing against correct
          // production code.
          case "isLocked":
            return entry.isLocked === (condition.value !== "false");
          case "isEncrypted":
            return entry.isEncrypted === (condition.value !== "false");
          default:
            return true;
        }
      };
      const complete = (condition: JournalFilterCondition) =>
        condition.operator === "hasAny" || condition.operator === "hasNone"
          ? (condition.values ?? []).some((name) => name.trim() !== "")
          : (condition.value ?? "").trim() !== "";

      const groups = filter.groups
        .map((group) => ({ ...group, conditions: group.conditions.filter(complete) }))
        .filter((group) => group.conditions.length > 0);

      const matched = groups.length === 0
        ? [...entries]
        : entries.filter((entry) => {
            const groupResults = groups.map((group) =>
              group.join === "OR"
                ? group.conditions.some((condition) => matchesCondition(entry, condition))
                : group.conditions.every((condition) => matchesCondition(entry, condition)),
            );
            return filter.join === "OR" ? groupResults.some(Boolean) : groupResults.every(Boolean);
          });

      return matched
        .sort((a, b) => (a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1))
        .slice(0, limit);
    },
    // The fake matches entries in JS rather than SQL, so it has no statement of
    // its own to report. The real builder is exercised in entries-sql.test.ts.
    findEntriesSql(filter, limit, bodyScope) {
      return describeEntriesSql(filter, limit, bodyScope);
    },
    listFilters() {
      return [...savedFilters].sort((a, b) => a.name.localeCompare(b.name));
    },
    listFilterCategories() {
      // Distinct non-blank categories, case-insensitively, like the real
      // GROUP BY ... COLLATE NOCASE.
      const seen = new Map<string, string>();
      for (const saved of savedFilters) {
        if (saved.category === "") continue;
        const key = saved.category.toLowerCase();
        if (!seen.has(key)) seen.set(key, saved.category);
      }
      return [...seen.values()].sort((a, b) => a.localeCompare(b));
    },
    getFilterById(id) {
      return savedFilters.find((saved) => saved.id === id);
    },
    saveFilter(input) {
      // Upsert by name, like the real UNIQUE (name) + ON CONFLICT.
      const existing = savedFilters.find((saved) => saved.name === input.name);
      if (existing) {
        existing.filter = input.filter;
        // Assigned unconditionally, like the real ON CONFLICT: clearing a
        // category on edit has to actually clear it.
        existing.category = input.category;
        existing.description = input.description;
        return existing;
      }
      const created = {
        id: nextFilterId++,
        name: input.name,
        category: input.category,
        description: input.description,
        filter: input.filter,
        createdAt: now,
        updatedAt: now,
      };
      savedFilters.push(created);
      return created;
    },
    deleteFilter(id) {
      savedFilters = savedFilters.filter((saved) => saved.id !== id);
    },
    getEntryById(id) {
      return entries.find((entry) => entry.id === id);
    },
    getEntryNeighbors(entryId) {
      // Mirrors the repository: order by (date, time, id) ascending, then take
      // the entries either side of the anchor.
      const ordered = [...entries].sort((a, b) =>
        a.date !== b.date ? a.date.localeCompare(b.date)
        : a.time !== b.time ? a.time.localeCompare(b.time)
        : a.id - b.id,
      );
      const index = ordered.findIndex((entry) => entry.id === entryId);
      if (index === -1) return {};
      const toRef = (entry: JournalEntry) => ({ id: entry.id, date: entry.date, title: entry.title });
      return {
        previous: index > 0 ? toRef(ordered[index - 1]) : undefined,
        next: index < ordered.length - 1 ? toRef(ordered[index + 1]) : undefined,
      };
    },
    createEntry(input) {
      const entry = assemble(nextEntryId++, input);
      entries.push(entry);
      return entry;
    },
    updateEntry(id, input) {
      const existing = entries.find((entry) => entry.id === id);
      if (!existing) throw new Error(`Entry ${id} not found.`);
      const updated = { ...assemble(id, input), createdAt: existing.createdAt };
      entries = entries.map((entry) => (entry.id === id ? updated : entry));
      return updated;
    },
    deleteEntry(id) {
      entries = entries.filter((entry) => entry.id !== id);
    },
    countAllEntries: () => entries.length,
    countLockedEntries: () => entries.filter((entry) => entry.isLocked).length,
    // Mirrors the SQL's case-insensitive trimmed match on the Log category.
    countLogEntries: () =>
      entries.filter((entry) =>
        entry.categories.some((category) => category.trim().toLowerCase() === "log"),
      ).length,
    deleteAllEntries() {
      const deleted = entries.length;
      entries = [];
      return deleted;
    },
    countEntriesMatching: (key) =>
      entries.filter(
        (entry) =>
          entry.date === key.date &&
          entry.time === key.time &&
          entry.title.trim() === key.title.trim(),
      ).length,
    // Same predicate as countEntriesMatching, ordered by id like the SQL.
    findEntryIdsMatching: (key) =>
      entries
        .filter(
          (entry) =>
            entry.date === key.date &&
            entry.time === key.time &&
            entry.title.trim() === key.title.trim(),
        )
        .map((entry) => entry.id)
        .sort((a, b) => a - b),
    // Mirrors the SQL's guard: a blank external id matches nothing, rather than
    // every hand-written entry.
    findEntryIdsBySource: (source, externalId) =>
      externalId.trim() === "" ? []
      : entries
          .filter((entry) => entry.source === source && entry.externalId === externalId.trim())
          .map((entry) => entry.id)
          .sort((a, b) => a - b),
    setEntryPinned(id, isPinned) {
      const existing = entries.find((entry) => entry.id === id);
      if (!existing) throw new Error(`Entry ${id} not found.`);
      existing.isPinned = isPinned;
      return existing;
    },
    setEntryLocked(id, isLocked) {
      const existing = entries.find((entry) => entry.id === id);
      if (!existing) throw new Error(`Entry ${id} not found.`);
      existing.isLocked = isLocked;
      return existing;
    },
    listCategories() {
      return [...categories];
    },
    getCategoryByName(name) {
      return categories.find((category) => category.name === name);
    },
    upsertCategory(input) {
      const existing = categories.find((category) => category.name === input.name);
      if (existing) {
        existing.description = input.description;
        return existing;
      }
      const created: JournalCategory = {
        name: input.name,
        description: input.description,
        createdAt: now,
        updatedAt: now,
      };
      categories.push(created);
      return created;
    },
    deleteCategory(name) {
      categories = categories.filter((category) => category.name !== name);
      entries = entries.map((entry) => ({
        ...entry,
        categories: entry.categories.filter((category) => category !== name),
      }));
    },
    getCategoryIcon: (name) => categoryIcons.get(name),
    setCategoryIcon(name, icon) {
      if (icon) categoryIcons.set(name, icon);
      else categoryIcons.delete(name);
      const category = categories.find((candidate) => candidate.name === name);
      if (category) category.iconMimeType = icon?.mimeType;
    },
    setCategoryColor(name, color) {
      const category = categories.find((candidate) => candidate.name === name);
      if (category) category.color = color === "" ? undefined : color;
    },
    listTags() {
      return [...tags];
    },
    getTagByName(name) {
      return tags.find((tag) => tag.name === name);
    },
    upsertTag(input) {
      const existing = tags.find((tag) => tag.name === input.name);
      if (existing) {
        existing.description = input.description;
        return existing;
      }
      const created: JournalTag = {
        name: input.name,
        description: input.description,
        createdAt: now,
        updatedAt: now,
      };
      tags.push(created);
      return created;
    },
    deleteTag(name) {
      tags = tags.filter((tag) => tag.name !== name);
      entries = entries.map((entry) => ({
        ...entry,
        tags: entry.tags.filter((tag) => tag !== name),
      }));
    },
    getTagIcon: (name) => tagIcons.get(name),
    setTagIcon(name, icon) {
      if (icon) tagIcons.set(name, icon);
      else tagIcons.delete(name);
      const tag = tags.find((candidate) => candidate.name === name);
      if (tag) tag.iconMimeType = icon?.mimeType;
    },
    registerCategoriesIfMissing(names) {
      for (const name of names) {
        if (!categories.some((category) => category.name === name)) {
          categories.push({ name, description: "", createdAt: now, updatedAt: now });
        }
      }
    },
    registerTagsIfMissing(names) {
      for (const name of names) {
        if (!tags.some((tag) => tag.name === name)) {
          tags.push({ name, description: "", createdAt: now, updatedAt: now });
        }
      }
    },
    listTopTags(limit) {
      const counts = new Map<string, number>();
      for (const entry of entries) {
        for (const tag of entry.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
      return [...counts.entries()]
        .map(([name, entryCount]) => ({ name, entryCount }))
        .sort((a, b) => b.entryCount - a.entryCount || a.name.localeCompare(b.name))
        .slice(0, limit);
    },
    listTopCategories(limit) {
      const counts = new Map<string, number>();
      for (const entry of entries) {
        for (const category of entry.categories) counts.set(category, (counts.get(category) ?? 0) + 1);
      }
      return [...counts.entries()]
        .map(([name, entryCount]) => ({ name, entryCount }))
        .sort((a, b) => b.entryCount - a.entryCount || a.name.localeCompare(b.name))
        .slice(0, limit);
    },
    // Unlimited counts, keyed by the name as it sits on the entry — the real
    // repository groups the join tables without a LIMIT. Taxonomy-usage reads
    // are covered in taxonomy-usage.test.ts; these keep this fake complete.
    countEntriesByCategory() {
      const counts = new Map<string, number>();
      for (const entry of entries) {
        for (const category of entry.categories) counts.set(category, (counts.get(category) ?? 0) + 1);
      }
      return [...counts.entries()]
        .map(([name, entryCount]) => ({ name, entryCount }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    countEntriesByTag() {
      const counts = new Map<string, number>();
      for (const entry of entries) {
        for (const tag of entry.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
      return [...counts.entries()]
        .map(([name, entryCount]) => ({ name, entryCount }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    // Merging is exercised in taxonomy-merge.test.ts, which brings a fake
    // modelling the join table's uniqueness. These keep this fake complete.
    countDistinctEntriesWithCategories(names) {
      const ids = new Set<number>();
      for (const entry of entries) {
        if (entry.categories.some((category) => names.includes(category))) ids.add(entry.id);
      }
      return ids.size;
    },
    countDistinctEntriesWithTags(names) {
      const ids = new Set<number>();
      for (const entry of entries) {
        if (entry.tags.some((tag) => names.includes(tag))) ids.add(entry.id);
      }
      return ids.size;
    },
    bulkEditEntries() {
      throw new Error("not used");
    },
    bulkSetEntriesLocked() {
      throw new Error("not used");
    },
    bulkEncryptEntries() {
      throw new Error("not used");
    },
    mergeCategories() {
      throw new Error("not used");
    },
    mergeTags() {
      throw new Error("not used");
    },
    // Prefill templates are exercised in prefill.test.ts, which brings its own
    // fake. These satisfy the port so this file keeps compiling; nothing here
    // asserts against them.
    listPrefillTemplates() {
      return [];
    },
    getPrefillTemplateById() {
      return undefined;
    },
    getPrefillTemplateByName() {
      return undefined;
    },
    savePrefillTemplate() {
      throw new Error("not used in these tests");
    },
    deletePrefillTemplate() {},
    setPrefillTemplateEnabled() {
      throw new Error("not used in these tests");
    },
    getPrefillTemplateIcon() {
      return undefined;
    },
    setPrefillTemplateIcon() {
      throw new Error("not used in these tests");
    },
    // Taxonomy combos (0177) have their own fake in their own test file.
    listTaxonomyCombos() {
      return [];
    },
    getTaxonomyComboById() {
      return undefined;
    },
    getTaxonomyComboByName() {
      return undefined;
    },
    saveTaxonomyCombo() {
      throw new Error("not used in these tests");
    },
    deleteTaxonomyCombo() {},
    // Combo groups (0197) likewise.
    listTaxonomyComboGroups() {
      return [];
    },
    getTaxonomyComboGroupById() {
      return undefined;
    },
    getTaxonomyComboGroupByName() {
      return undefined;
    },
    saveTaxonomyComboGroup() {
      throw new Error("not used in these tests");
    },
    deleteTaxonomyComboGroup() {},
    getTaxonomyComboGroupIcon() {
      return undefined;
    },
    setTaxonomyComboGroupIcon() {},
    listDistinctFieldValues() {
      return [];
    },
    // The recycle bin (0079) has its own use-cases and its own fake in
    // recycle.test.ts. Nothing in this file exercises the bin's behaviour —
    // but `countAllEntries` now reads its size for the Statistics tile, so the
    // count is backed by a number the tests can set while the rest still throw.
    recycleEntries() {
      throw new Error("not used in these tests");
    },
    listRecycledEntries() {
      throw new Error("not used in these tests");
    },
    restoreRecycledEntries() {
      throw new Error("not used in these tests");
    },
    deleteRecycledEntriesForever() {
      throw new Error("not used in these tests");
    },
    emptyRecycleBin() {
      throw new Error("not used in these tests");
    },
    countRecycledEntries: () => recycledCount,
    countEntriesByYearAndMonth() {
      throw new Error("not used in these tests");
    },
  };
}

const minimalEntry = { date: "2026-07-27" };

describe("createEntry", () => {
  it("creates an entry with defaults applied", () => {
    const repo = fakeRepo();
    const entry = createEntry(repo, minimalEntry);
    expect(entry.id).toBe(1);
    expect(entry.title).toBe("");
    expect(entry.isPinned).toBe(false);
    expect(listEntries(repo)).toHaveLength(1);
  });

  it("allows multiple entries on the same date", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-07-27", time: "09:00" });
    createEntry(repo, { date: "2026-07-27", time: "18:30" });
    expect(listEntries(repo)).toHaveLength(2);
  });

  it("trims, drops blanks, and de-duplicates categories and tags", () => {
    const repo = fakeRepo();
    const entry = createEntry(repo, {
      date: "2026-07-27",
      categories: [" Work ", "Work", "Travel", ""],
      tags: ["daily", "daily", " personal "],
    });
    expect(entry.categories).toEqual(["Work", "Travel"]);
    expect(entry.tags).toEqual(["daily", "personal"]);
  });

  it("auto-registers referenced categories and tags into the managed lists", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-07-27", categories: ["Travel"], tags: ["trip"] });
    expect(listCategories(repo).map((category) => category.name)).toContain("Travel");
    expect(listTags(repo).map((tag) => tag.name)).toContain("trip");
  });

  it("does not overwrite an existing category's description when auto-registering", () => {
    const repo = fakeRepo();
    upsertCategory(repo, { name: "Work", description: "Job stuff" });
    createEntry(repo, { date: "2026-07-27", categories: ["Work"] });
    expect(repo.getCategoryByName("Work")?.description).toBe("Job stuff");
  });

  it("stores parsed GPS locations with a preserved order and optional name", () => {
    const repo = fakeRepo();
    const entry = createEntry(repo, {
      date: "2026-07-27",
      locations: [
        { latitude: 12.34, longitude: -23.34, locationName: "pizza hut" },
        { latitude: 40.71, longitude: -74.0 },
      ],
    });
    expect(entry.locations).toHaveLength(2);
    expect(entry.locations[0]).toMatchObject({ locationName: "pizza hut", sortOrder: 0 });
    expect(entry.locations[1]).toMatchObject({ locationName: "", sortOrder: 1 });
  });

  it("keeps weather as an optional object", () => {
    const repo = fakeRepo();
    const withWeather = createEntry(repo, {
      date: "2026-07-27",
      weather: { temp: 21, unit: "C", description: "Sunny", code: 800 },
    });
    expect(withWeather.weather?.temp).toBe(21);
    const withoutWeather = createEntry(repo, { date: "2026-07-28" });
    expect(withoutWeather.weather).toBeUndefined();
  });

  it("rejects a badly formatted date", () => {
    const repo = fakeRepo();
    expect(() => createEntry(repo, { date: "July 27, 2026" })).toThrow();
  });
});

describe("listRecentEntries", () => {
  it("returns entries newest journal date first, limited to the requested count", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "oldest" });
    createEntry(repo, { date: "2026-03-15", title: "newest" });
    createEntry(repo, { date: "2026-02-10", title: "middle" });

    const recent = listRecentEntries(repo, 2);
    expect(recent.map((entry) => entry.title)).toEqual(["newest", "middle"]);
  });

  it("rejects a non-positive limit", () => {
    expect(() => listRecentEntries(fakeRepo(), 0)).toThrow();
  });
});

describe("getEntryNeighbors", () => {
  it("returns the older entry as previous and the newer as next", () => {
    const repo = fakeRepo();
    const oldest = createEntry(repo, { date: "2026-01-01", title: "oldest" });
    const middle = createEntry(repo, { date: "2026-02-01", title: "middle" });
    const newest = createEntry(repo, { date: "2026-03-01", title: "newest" });

    const neighbors = getEntryNeighbors(repo, middle.id);

    expect(neighbors.previous?.id).toBe(oldest.id);
    expect(neighbors.next?.id).toBe(newest.id);
  });

  it("omits previous for the oldest entry and next for the newest", () => {
    const repo = fakeRepo();
    const oldest = createEntry(repo, { date: "2026-01-01" });
    const newest = createEntry(repo, { date: "2026-03-01" });

    expect(getEntryNeighbors(repo, oldest.id).previous).toBeUndefined();
    expect(getEntryNeighbors(repo, oldest.id).next?.id).toBe(newest.id);
    expect(getEntryNeighbors(repo, newest.id).next).toBeUndefined();
    expect(getEntryNeighbors(repo, newest.id).previous?.id).toBe(oldest.id);
  });

  it("breaks ties on the same date by time, then id", () => {
    const repo = fakeRepo();
    const morning = createEntry(repo, { date: "2026-05-05", time: "08:00:00" });
    const noonA = createEntry(repo, { date: "2026-05-05", time: "12:00:00" });
    const noonB = createEntry(repo, { date: "2026-05-05", time: "12:00:00" });

    // noonA and noonB share a timestamp, so id decides their order.
    expect(getEntryNeighbors(repo, noonA.id).previous?.id).toBe(morning.id);
    expect(getEntryNeighbors(repo, noonA.id).next?.id).toBe(noonB.id);
    expect(getEntryNeighbors(repo, noonB.id).previous?.id).toBe(noonA.id);
  });

  it("returns no neighbours for an unknown entry", () => {
    expect(getEntryNeighbors(fakeRepo(), 999)).toEqual({});
  });

  it("rejects a non-positive id", () => {
    expect(() => getEntryNeighbors(fakeRepo(), 0)).toThrow();
  });
});

describe("listTodayInHistory", () => {
  function seedDates(repo: ReturnType<typeof fakeRepo>, dates: string[]) {
    dates.forEach((date, index) => createEntry(repo, { date, title: `entry ${index}` }));
  }

  it("returns same month/day entries from earlier years with the years elapsed", () => {
    const repo = fakeRepo();
    seedDates(repo, ["2024-07-29", "2019-07-29", "2023-07-29"]);

    const result = listTodayInHistory(repo, "2026-07-29");

    expect(result.map((item) => item.yearsAgo)).toEqual([2, 3, 7]); // newest first
    expect(result.map((item) => item.entry.date)).toEqual(["2024-07-29", "2023-07-29", "2019-07-29"]);
  });

  it("excludes entries from the reference year itself", () => {
    const repo = fakeRepo();
    seedDates(repo, ["2026-07-29", "2020-07-29"]);

    const result = listTodayInHistory(repo, "2026-07-29");

    expect(result).toHaveLength(1);
    expect(result[0].yearsAgo).toBe(6);
  });

  it("excludes entries dated after the reference year", () => {
    const repo = fakeRepo();
    seedDates(repo, ["2030-07-29"]);
    expect(listTodayInHistory(repo, "2026-07-29")).toEqual([]);
  });

  it("ignores a different month or day", () => {
    const repo = fakeRepo();
    seedDates(repo, ["2020-07-28", "2020-08-29"]);
    expect(listTodayInHistory(repo, "2026-07-29")).toEqual([]);
  });

  it("matches only leap years for a Feb 29 reference date", () => {
    const repo = fakeRepo();
    seedDates(repo, ["2020-02-29", "2021-02-28"]);

    const result = listTodayInHistory(repo, "2024-02-29");

    expect(result).toHaveLength(1);
    expect(result[0].entry.date).toBe("2020-02-29");
    expect(result[0].yearsAgo).toBe(4);
  });

  it("rejects a malformed reference date", () => {
    expect(() => listTodayInHistory(fakeRepo(), "July 29, 2026")).toThrow();
  });

  // Migration 0088: an imported calendar can hold hundreds of routine events on
  // one date, and they must not crowd out the written entries this card exists
  // to resurface.
  it("excludes entries carrying the Log category", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2024-07-29", title: "swim practice", categories: ["Log"] });
    createEntry(repo, { date: "2023-07-29", title: "a real entry" });

    const result = listTodayInHistory(repo, "2026-07-29");

    expect(result).toHaveLength(1);
    expect(result[0].entry.title).toBe("a real entry");
  });

  it("excludes a Log entry whatever the case of the category name", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2024-07-29", title: "lower", categories: ["log"] });
    createEntry(repo, { date: "2023-07-29", title: "upper", categories: ["LOG"] });
    createEntry(repo, { date: "2022-07-29", title: "padded", categories: [" Log "] });

    expect(listTodayInHistory(repo, "2026-07-29")).toEqual([]);
  });

  it("keeps an entry that has other categories but not Log", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2024-07-29", title: "trip", categories: ["Travel", "Family"] });

    const result = listTodayInHistory(repo, "2026-07-29");

    expect(result).toHaveLength(1);
    expect(result[0].entry.title).toBe("trip");
  });

  // "Logbook" contains "log" but is a different category, so a substring test
  // here would hide entries the reader never marked as logs.
  it("does not exclude a category that merely contains the word log", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2024-07-29", title: "kept", categories: ["Logbook"] });

    expect(listTodayInHistory(repo, "2026-07-29")).toHaveLength(1);
  });
});

describe("searchEntries", () => {
  it("returns entries matching the term, newest journal date first", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-02-10", title: "Trips" });
    createEntry(repo, { date: "2026-05-01", title: "Recipe ideas" });
    createEntry(repo, { date: "2026-01-05", title: "Groceries" });

    const results = searchEntries(repo, "recipe");

    expect(results.map((entry) => entry.title)).toEqual(["Recipe ideas"]);
  });

  it("matches case-insensitively and across multiple exposed fields", () => {
    const repo = fakeRepo();
    createEntry(repo, {
      date: "2026-07-27",
      title: "Beach day",
      content: "We saw a dolphin near the shore.",
      tags: ["holiday"],
    });
    createEntry(repo, { date: "2026-06-30", title: "Shopping", content: "Groceries", categories: ["food"] });

    // content
    expect(searchEntries(repo, "DOLPHIN").map((e) => e.title)).toEqual(["Beach day"]);
    // tag
    expect(searchEntries(repo, "holiday").map((e) => e.title)).toEqual(["Beach day"]);
    // category
    expect(searchEntries(repo, "food").map((e) => e.title)).toEqual(["Shopping"]);
    // date
    expect(searchEntries(repo, "2026-07-27").map((e) => e.title)).toEqual(["Beach day"]);
  });

  it("returns nothing for a blank term rather than dumping the journal", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-07-27", title: "Anything" });
    expect(searchEntries(repo, "   ")).toEqual([]);
  });

  it("respects the limit", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-07-27", title: "one", content: "shared" });
    createEntry(repo, { date: "2026-07-28", title: "two", content: "shared" });
    expect(searchEntries(repo, "shared", 1)).toHaveLength(1);
  });

  it("rejects a non-positive limit", () => {
    expect(() => searchEntries(fakeRepo(), "term", 0)).toThrow();
  });
});

describe("updateEntry", () => {
  it("replaces the entry's contents", () => {
    const repo = fakeRepo();
    const created = createEntry(repo, { date: "2026-07-27", title: "First" });
    const updated = updateEntry(repo, created.id, { date: "2026-07-27", title: "Edited" });
    expect(updated.title).toBe("Edited");
  });

  it("refuses to edit a locked entry", () => {
    const repo = fakeRepo();
    const created = createEntry(repo, { date: "2026-07-27", isLocked: true });
    expect(() => updateEntry(repo, created.id, { date: "2026-07-27", title: "x" })).toThrow(/locked/);
  });

  it("allows editing again once unlocked", () => {
    const repo = fakeRepo();
    const created = createEntry(repo, { date: "2026-07-27", isLocked: true });
    setLocked(repo, created.id, false);
    const updated = updateEntry(repo, created.id, { date: "2026-07-27", title: "now editable" });
    expect(updated.title).toBe("now editable");
  });

  it("rejects an unknown id", () => {
    const repo = fakeRepo();
    expect(() => updateEntry(repo, 999, { date: "2026-07-27" })).toThrow();
  });

  // The update schema defaults isLocked to false and the repository writes the
  // column unconditionally, so an edit that doesn't resend the flag must not be
  // able to clear it. No caller resends it today.
  it("leaves the lock alone when the input omits isLocked", () => {
    const repo = fakeRepo();
    const created = createEntry(repo, { date: "2026-07-27", title: "First" });
    const updated = updateEntry(repo, created.id, { date: "2026-07-27", title: "Edited" });
    expect(updated.isLocked).toBe(false);
  });

  it("ignores an isLocked of true in the update input", () => {
    const repo = fakeRepo();
    const created = createEntry(repo, { date: "2026-07-27", title: "First" });
    // setLocked is the only way to lock an entry; an update must not be a back door.
    const updated = updateEntry(repo, created.id, {
      date: "2026-07-27",
      title: "Edited",
      isLocked: true,
    });
    expect(updated.isLocked).toBe(false);
  });
});

describe("deleteEntry", () => {
  it("removes the entry", () => {
    const repo = fakeRepo();
    const created = createEntry(repo, { date: "2026-07-27" });
    deleteEntry(repo, created.id);
    expect(listEntries(repo)).toHaveLength(0);
  });

  it("refuses to delete a locked entry", () => {
    const repo = fakeRepo();
    const created = createEntry(repo, { date: "2026-07-27", isLocked: true });
    expect(() => deleteEntry(repo, created.id)).toThrow(/locked/);
  });
});

describe("countAllEntries", () => {
  it("counts every entry and says how many are locked", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-07-27" });
    createEntry(repo, { date: "2026-07-28", isLocked: true });
    createEntry(repo, { date: "2026-07-29", isLocked: true });
    expect(countAllEntries(repo)).toEqual({
      totalCount: 3,
      lockedCount: 2,
      logCount: 0,
      recycledCount: 0,
    });
  });

  it("counts Log entries separately, overlapping the locked count", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-07-27", categories: ["Log"] });
    // Both locked and a Log entry — it counts once in each, so the two
    // sub-counts deliberately do not sum to the total.
    createEntry(repo, { date: "2026-07-28", categories: ["Log"], isLocked: true });
    createEntry(repo, { date: "2026-07-29", categories: ["Trip"] });
    expect(countAllEntries(repo)).toEqual({
      totalCount: 3,
      lockedCount: 1,
      logCount: 2,
      recycledCount: 0,
    });
  });

  it("reports zeroes for an empty journal", () => {
    expect(countAllEntries(fakeRepo())).toEqual({
      totalCount: 0,
      lockedCount: 0,
      logCount: 0,
      recycledCount: 0,
    });
  });

  it("counts the recycle bin, which is not part of the total", () => {
    // The bin holds rows that have already left `jrn_entries`, so a journal of
    // two entries with three binned ones reports 2 and 3 — deliberately not 5.
    const repo = fakeRepo(3);
    createEntry(repo, { date: "2026-07-27" });
    createEntry(repo, { date: "2026-07-28" });
    expect(countAllEntries(repo)).toEqual({
      totalCount: 2,
      lockedCount: 0,
      logCount: 0,
      recycledCount: 3,
    });
  });
});

describe("clearAllEntries", () => {
  it("removes every entry, locked ones included, and reports the count", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-07-27" });
    createEntry(repo, { date: "2026-07-28", isLocked: true });

    expect(clearAllEntries(repo)).toEqual({ deletedCount: 2 });
    expect(listEntries(repo)).toHaveLength(0);
  });

  it("leaves the managed category and tag lists and the saved filters alone", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-07-27", categories: ["Work"], tags: ["idea"] });
    saveFilter(repo, { name: "Mine", filter: emptyFilter() });

    clearAllEntries(repo);

    expect(listCategories(repo).map((category) => category.name)).toEqual(["Work"]);
    expect(listTags(repo).map((tag) => tag.name)).toEqual(["idea"]);
    expect(listFilters(repo)).toHaveLength(1);
  });

  it("is a no-op on an empty journal", () => {
    expect(clearAllEntries(fakeRepo())).toEqual({ deletedCount: 0 });
  });
});

describe("setPinned and setLocked", () => {
  it("pins and unpins an entry", () => {
    const repo = fakeRepo();
    const created = createEntry(repo, { date: "2026-07-27" });
    expect(setPinned(repo, created.id, true).isPinned).toBe(true);
    expect(setPinned(repo, created.id, false).isPinned).toBe(false);
  });

  it("throws when pinning a missing entry", () => {
    const repo = fakeRepo();
    expect(() => setPinned(repo, 42, true)).toThrow();
  });
});

describe("category management", () => {
  it("upserts (creates then updates) a category", () => {
    const repo = fakeRepo();
    upsertCategory(repo, { name: "Work", description: "first" });
    upsertCategory(repo, { name: "Work", description: "second" });
    expect(listCategories(repo)).toHaveLength(1);
    expect(repo.getCategoryByName("Work")?.description).toBe("second");
  });

  it("rejects an empty category name", () => {
    const repo = fakeRepo();
    expect(() => upsertCategory(repo, { name: "", description: "" })).toThrow();
  });

  it("detaches the category from entries when deleted", () => {
    const repo = fakeRepo();
    const entry = createEntry(repo, { date: "2026-07-27", categories: ["Work", "Travel"] });
    deleteCategory(repo, "Work");
    expect(listCategories(repo).map((category) => category.name)).not.toContain("Work");
    expect(getEntry(repo, entry.id)?.categories).toEqual(["Travel"]);
  });
});

describe("findEntries", () => {
  it("returns every entry for an empty filter, unlike searchEntries' blank term", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "one" });
    createEntry(repo, { date: "2026-01-02", title: "two" });

    // The Entries browser's "All entries" is an empty filter, so this must not
    // be the empty list that a blank search term returns.
    expect(findEntries(repo, emptyFilter())).toHaveLength(2);
    expect(searchEntries(repo, "")).toHaveLength(0);
  });

  it("applies a condition", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "Rome trip" });
    createEntry(repo, { date: "2026-01-02", title: "groceries" });

    const result = findEntries(repo, {
      join: "AND",
      groups: [{ join: "AND", conditions: [{ field: "title", operator: "contains", value: "trip" }] }],
    });
    expect(result.map((entry) => entry.title)).toEqual(["Rome trip"]);
  });

  it("honours a group's OR against the filter's AND", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "Rome", categories: ["Travel"] });
    createEntry(repo, { date: "2026-01-02", title: "Oslo", categories: ["Travel"] });
    createEntry(repo, { date: "2026-01-03", title: "Rome", categories: ["Work"] });

    // (title~Rome OR title~Oslo) AND category=Travel
    const result = findEntries(repo, {
      join: "AND",
      groups: [
        {
          join: "OR",
          conditions: [
            { field: "title", operator: "contains", value: "Rome" },
            { field: "title", operator: "contains", value: "Oslo" },
          ],
        },
        { join: "AND", conditions: [{ field: "category", operator: "hasAny", values: ["Travel"] }] },
      ],
    });
    expect(result.map((entry) => entry.title).sort()).toEqual(["Oslo", "Rome"]);
  });

  it("newest journal date first, capped at the limit", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "old" });
    createEntry(repo, { date: "2026-03-01", title: "new" });

    expect(findEntries(repo, emptyFilter())[0].title).toBe("new");
    expect(findEntries(repo, emptyFilter(), 1)).toHaveLength(1);
  });

  it("rejects a non-positive limit", () => {
    const repo = fakeRepo();
    expect(() => findEntries(repo, emptyFilter(), 0)).toThrow(/positive integer/);
    expect(() => findEntries(repo, emptyFilter(), 1.5)).toThrow(/positive integer/);
  });
});

// The Entries browser's two tabs. The pair must partition the journal: every
// entry belongs to exactly one of them, or a row goes missing from both.
describe("listNonLogEntries and listLogEntries", () => {
  it("splits the journal into the Main and Log tabs", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "swim practice", categories: ["Log"] });
    createEntry(repo, { date: "2026-01-02", title: "a written entry" });

    expect(listNonLogEntries(repo).map((entry) => entry.title)).toEqual(["a written entry"]);
    expect(listLogEntries(repo).map((entry) => entry.title)).toEqual(["swim practice"]);
  });

  it("excludes an entry from Main when Log is one of several categories", () => {
    // `hasNone` is a NOT EXISTS, not a negated `hasAny` — an entry carrying Log
    // alongside other categories still belongs only to the Log tab.
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "lesson", categories: ["Log", "Kids", "Sport"] });

    expect(listNonLogEntries(repo)).toEqual([]);
    expect(listLogEntries(repo).map((entry) => entry.title)).toEqual(["lesson"]);
  });

  it("keeps a category that merely contains the word log on the Main tab", () => {
    // "Logbook" is not "Log". A substring test here would strand the entry.
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "kept", categories: ["Logbook"] });

    expect(listNonLogEntries(repo).map((entry) => entry.title)).toEqual(["kept"]);
    expect(listLogEntries(repo)).toEqual([]);
  });

  it("leaves every entry on Main when nothing is logged", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "one" });
    createEntry(repo, { date: "2026-01-02", title: "two" });

    expect(listNonLogEntries(repo)).toHaveLength(2);
    expect(listLogEntries(repo)).toEqual([]);
  });

  it("rejects a non-positive limit", () => {
    const repo = fakeRepo();
    expect(() => listNonLogEntries(repo, 0)).toThrow(/positive integer/);
    expect(() => listLogEntries(repo, -1)).toThrow(/positive integer/);
  });
});

describe("withLogCondition", () => {
  it("narrows a reader's filter rather than replacing it", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "Rome trip", categories: ["Log"] });
    createEntry(repo, { date: "2026-01-02", title: "Rome trip" });
    createEntry(repo, { date: "2026-01-03", title: "groceries" });

    const titleFilter = {
      join: "AND" as const,
      groups: [
        { join: "AND" as const, conditions: [{ field: "title" as const, operator: "contains" as const, value: "trip" }] },
      ],
    };

    // Log: the reader's filter AND is-a-log.
    expect(findEntries(repo, withLogCondition(titleFilter, "only"))).toHaveLength(1);
    // The old Main behaviour, still available: filter AND not-a-log.
    expect(findEntries(repo, withLogCondition(titleFilter, "exclude"))).toHaveLength(1);
    // Main today: the filter untouched, so both "Rome trip" entries match
    // whether or not they are logged activities.
    expect(findEntries(repo, withLogCondition(titleFilter, "all"))).toHaveLength(2);
  });

  it("cannot leak a Log entry into Main through an OR-joined filter", () => {
    // The regression this guards: folding the Log test in beside OR-joined
    // conditions would make it one more alternative, and `title ~ beach OR
    // category hasNone Log` matches nearly the whole journal.
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "beach day", categories: ["Log"] });
    createEntry(repo, { date: "2026-01-02", title: "Oslo", categories: ["Log"] });

    const orFilter = {
      join: "AND" as const,
      groups: [
        {
          join: "OR" as const,
          conditions: [
            { field: "title" as const, operator: "contains" as const, value: "beach" },
            { field: "title" as const, operator: "contains" as const, value: "Oslo" },
          ],
        },
      ],
    };

    expect(findEntries(repo, withLogCondition(orFilter, "exclude"))).toEqual([]);
    expect(findEntries(repo, withLogCondition(orFilter, "only"))).toHaveLength(2);
  });

  it("returns the filter untouched for the \"all\" scope", () => {
    // Main's scope. Returning the same filter — not a copy with an extra group —
    // is what lets a tag carried only by Log entries be clicked through from the
    // Statistics card: no condition is added that could contradict the count.
    const original = {
      join: "OR" as const,
      groups: [
        { join: "AND" as const, conditions: [{ field: "title" as const, operator: "contains" as const, value: "x" }] },
      ],
    };
    expect(withLogCondition(original, "all")).toBe(original);
    // The reader's own join survives, unlike the two narrowing scopes which
    // force AND.
    expect(withLogCondition(original, "all").join).toBe("OR");
  });

  it("lists logged and written entries together under \"all\"", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "Call To Ting Ting", categories: ["Log"] });
    createEntry(repo, { date: "2026-01-02", title: "Rome trip" });

    const everything = { join: "AND" as const, groups: [] };
    expect(findEntries(repo, withLogCondition(everything, "all"))).toHaveLength(2);
    expect(findEntries(repo, withLogCondition(everything, "only"))).toHaveLength(1);
    expect(findEntries(repo, withLogCondition(everything, "exclude"))).toHaveLength(1);
  });

  it("adds a group rather than mutating the filter it was given", () => {
    const original = {
      join: "OR" as const,
      groups: [
        { join: "AND" as const, conditions: [{ field: "title" as const, operator: "contains" as const, value: "x" }] },
      ],
    };
    const result = withLogCondition(original, "exclude");

    expect(original.groups).toHaveLength(1);
    expect(result.groups).toHaveLength(2);
    // The top-level join is forced to AND — that is what makes the tab airtight.
    expect(result.join).toBe("AND");
  });
});

describe("withLockedCondition", () => {
  it("narrows a reader's filter rather than replacing it", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "Rome trip", isLocked: true });
    createEntry(repo, { date: "2026-01-02", title: "Rome trip" });
    createEntry(repo, { date: "2026-01-03", title: "groceries" });

    const titleFilter = {
      join: "AND" as const,
      groups: [
        { join: "AND" as const, conditions: [{ field: "title" as const, operator: "contains" as const, value: "trip" }] },
      ],
    };

    // The Unlocked Entries tab: the reader's filter AND not-locked.
    expect(findEntries(repo, withLockedCondition(titleFilter, "unlocked"))).toHaveLength(1);
    expect(findEntries(repo, withLockedCondition(titleFilter, "locked"))).toHaveLength(1);
    // All Entries: the filter untouched, so both "Rome trip" entries match
    // whether or not they are locked.
    expect(findEntries(repo, withLockedCondition(titleFilter, "all"))).toHaveLength(2);
  });

  it("cannot leak a locked entry into the Unlocked tab through an OR-joined filter", () => {
    // The regression this guards, and the whole reason the condition goes in as
    // its own group: folded in beside OR-joined conditions it would become one
    // more alternative, and `title ~ beach OR isLocked is false` matches every
    // unlocked entry in the journal plus the locked "beach" one.
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "beach day", isLocked: true });
    createEntry(repo, { date: "2026-01-02", title: "Oslo", isLocked: true });

    const orFilter = {
      join: "AND" as const,
      groups: [
        {
          join: "OR" as const,
          conditions: [
            { field: "title" as const, operator: "contains" as const, value: "beach" },
            { field: "title" as const, operator: "contains" as const, value: "Oslo" },
          ],
        },
      ],
    };

    expect(findEntries(repo, withLockedCondition(orFilter, "unlocked"))).toEqual([]);
    expect(findEntries(repo, withLockedCondition(orFilter, "locked"))).toHaveLength(2);
  });

  it("returns the filter untouched for the \"all\" scope", () => {
    const original = {
      join: "OR" as const,
      groups: [
        { join: "AND" as const, conditions: [{ field: "title" as const, operator: "contains" as const, value: "x" }] },
      ],
    };
    expect(withLockedCondition(original, "all")).toBe(original);
    // The reader's own join survives, unlike the two narrowing scopes which
    // force AND.
    expect(withLockedCondition(original, "all").join).toBe("OR");
  });

  it("adds a group rather than mutating the filter it was given", () => {
    const original = {
      join: "OR" as const,
      groups: [
        { join: "AND" as const, conditions: [{ field: "title" as const, operator: "contains" as const, value: "x" }] },
      ],
    };
    const result = withLockedCondition(original, "unlocked");

    expect(original.groups).toHaveLength(1);
    expect(result.groups).toHaveLength(2);
    // Forced to AND — that is what makes the tab airtight.
    expect(result.join).toBe("AND");
  });

  it("carries the reader's sort through", () => {
    const original = {
      join: "AND" as const,
      groups: [],
      sort: [{ field: "title" as const, direction: "asc" as const }],
    };
    expect(withLockedCondition(original, "unlocked").sort).toEqual(original.sort);
  });

  it("composes with withLogCondition to the same set either way round", () => {
    // Both append a group and both force AND, so the Unlocked tab's rows are the
    // same whichever order the panel applies them in.
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "locked log", categories: ["Log"], isLocked: true });
    createEntry(repo, { date: "2026-01-02", title: "open log", categories: ["Log"] });
    createEntry(repo, { date: "2026-01-03", title: "locked written", isLocked: true });
    createEntry(repo, { date: "2026-01-04", title: "open written" });

    const everything = { join: "AND" as const, groups: [] };
    // "all" log scope + "unlocked" lock scope is exactly what the Unlocked tab
    // asks for: every unlocked entry, logged activities included.
    const unlocked = findEntries(repo, withLockedCondition(withLogCondition(everything, "all"), "unlocked"));
    expect(unlocked).toHaveLength(2);
    expect(unlocked.map((entry) => entry.title).sort()).toEqual(["open log", "open written"]);

    const otherOrder = findEntries(repo, withLogCondition(withLockedCondition(everything, "unlocked"), "only"));
    expect(otherOrder.map((entry) => entry.title)).toEqual(["open log"]);
  });

  it("lists locked and unlocked entries together under \"all\"", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", title: "sealed", isLocked: true });
    createEntry(repo, { date: "2026-01-02", title: "open" });

    const everything = { join: "AND" as const, groups: [] };
    expect(findEntries(repo, withLockedCondition(everything, "all"))).toHaveLength(2);
    expect(findEntries(repo, withLockedCondition(everything, "unlocked"))).toHaveLength(1);
    expect(findEntries(repo, withLockedCondition(everything, "locked"))).toHaveLength(1);
  });
});

describe("saved filter management", () => {
  const filter = {
    join: "AND" as const,
    groups: [
      { join: "AND" as const, conditions: [{ field: "title" as const, operator: "contains" as const, value: "trip" }] },
    ],
  };

  it("saves and lists a named filter", () => {
    const repo = fakeRepo();
    saveFilter(repo, { name: "Trips", filter });
    expect(listFilters(repo).map((saved) => saved.name)).toEqual(["Trips"]);
  });

  it("overwrites by name rather than adding a duplicate", () => {
    const repo = fakeRepo();
    const first = saveFilter(repo, { name: "Trips", filter });
    const second = saveFilter(repo, {
      name: "Trips",
      filter: { join: "AND", groups: [{ join: "AND", conditions: [{ field: "title", operator: "contains", value: "changed" }] }] },
    });

    // UNIQUE (name) is what makes save an upsert — two same-named filters would
    // be indistinguishable in the dropdown.
    expect(listFilters(repo)).toHaveLength(1);
    expect(second.id).toBe(first.id);
    expect(getFilter(repo, first.id)?.filter.groups[0].conditions[0].value).toBe("changed");
  });

  it("rejects a blank name", () => {
    const repo = fakeRepo();
    expect(() => saveFilter(repo, { name: "", filter })).toThrow();
    expect(() => saveFilter(repo, { name: "   ", filter })).not.toThrow(); // whitespace is a name; trimming is the UI's job
  });

  it("deletes a filter", () => {
    const repo = fakeRepo();
    const saved = saveFilter(repo, { name: "Trips", filter });
    deleteFilter(repo, saved.id);
    expect(listFilters(repo)).toHaveLength(0);
    expect(getFilter(repo, saved.id)).toBeUndefined();
  });

  // --- Category and description (migration 0152) ---

  it("saves a category and description, and reads them back", () => {
    const repo = fakeRepo();
    const saved = saveFilter(repo, {
      name: "Service due",
      category: "CAR",
      description: "Anything about servicing.",
      filter,
    });

    expect(saved.category).toBe("CAR");
    expect(saved.description).toBe("Anything about servicing.");
    expect(getFilter(repo, saved.id)?.category).toBe("CAR");
  });

  it("defaults both to blank when the caller omits them", () => {
    const repo = fakeRepo();
    // The CLI and any pre-0152 caller save without these; the schema's defaults
    // are what keep that working rather than throwing on a missing field.
    const saved = saveFilter(repo, { name: "Trips", filter });

    expect(saved.category).toBe("");
    expect(saved.description).toBe("");
  });

  it("trims a category so it cannot fork into two groups", () => {
    const repo = fakeRepo();
    const saved = saveFilter(repo, { name: "Trips", category: "  CAR  ", filter });

    // " CAR" and "CAR" grouping separately would put two CAR buckets in the
    // dropdown, which is the failure the trim in the schema exists to prevent.
    expect(saved.category).toBe("CAR");
  });

  it("clears a category when an edit blanks it", () => {
    const repo = fakeRepo();
    saveFilter(repo, { name: "Trips", category: "CAR", description: "Was filed.", filter });

    const updated = saveFilter(repo, { name: "Trips", category: "", description: "", filter });

    // The upsert assigns unconditionally rather than coalescing: un-filing a
    // filter in the editor has to actually un-file it.
    expect(updated.category).toBe("");
    expect(updated.description).toBe("");
  });

  it("lists the distinct categories in use, ignoring blanks and casing", () => {
    const repo = fakeRepo();
    saveFilter(repo, { name: "Service due", category: "CAR", filter });
    saveFilter(repo, { name: "Fuel log", category: "Car", filter });
    saveFilter(repo, { name: "Roof", category: "HOUSE", filter });
    saveFilter(repo, { name: "Loose ends", filter });

    // One CAR bucket, not two, and no entry for the uncategorised filter — the
    // view shows that one under its own sentinel option instead.
    expect(listFilterCategories(repo)).toEqual(["CAR", "HOUSE"]);
  });

  it("stops listing a category once its last filter is re-labelled", () => {
    const repo = fakeRepo();
    saveFilter(repo, { name: "Service due", category: "CAR", filter });
    expect(listFilterCategories(repo)).toEqual(["CAR"]);

    saveFilter(repo, { name: "Service due", category: "VEHICLE", filter });

    // Nothing owns the category list — it is derived from the filters — so this
    // is the documented cost of free text: renaming is per-filter, and the old
    // label disappears when the last one carrying it moves off.
    expect(listFilterCategories(repo)).toEqual(["VEHICLE"]);
  });
});

describe("category colours", () => {
  it("sets a palette colour on an existing category, and clears it again", () => {
    const repo = fakeRepo();
    upsertCategory(repo, { name: "Travel", description: "" });

    setCategoryColor(repo, { name: "Travel", color: "ocean" });
    expect(repo.getCategoryByName("Travel")?.color).toBe("ocean");

    setCategoryColor(repo, { name: "Travel", color: "" });
    expect(repo.getCategoryByName("Travel")?.color).toBeUndefined();
  });

  it("rejects a colour outside the palette", () => {
    const repo = fakeRepo();
    upsertCategory(repo, { name: "Travel", description: "" });
    expect(() =>
      setCategoryColor(repo, { name: "Travel", color: "#ff0000" as never }),
    ).toThrow();
  });

  it("refuses a colour for a category that doesn't exist", () => {
    const repo = fakeRepo();
    expect(() => setCategoryColor(repo, { name: "Nope", color: "rose" })).toThrow(
      /No category named/,
    );
  });

  it("maps only the coloured categories", () => {
    expect(
      categoryColorMap([
        { name: "Travel", description: "", color: "ocean", createdAt: "", updatedAt: "" },
        { name: "Work", description: "", createdAt: "", updatedAt: "" },
      ]),
    ).toEqual({ Travel: "ocean" });
  });
});

describe("category icons", () => {
  const tinyPngBase64 = Buffer.from("fake png bytes").toString("base64");

  it("stores an icon and records its mime type on the category", () => {
    const repo = fakeRepo();
    upsertCategory(repo, { name: "Travel", description: "" });

    setCategoryIcon(repo, "Travel", { mimeType: "image/png", base64Data: tinyPngBase64 });

    expect(getCategoryIcon(repo, "Travel")?.mimeType).toBe("image/png");
    expect(repo.getCategoryByName("Travel")?.iconMimeType).toBe("image/png");
  });

  it("clears the icon again", () => {
    const repo = fakeRepo();
    upsertCategory(repo, { name: "Travel", description: "" });
    setCategoryIcon(repo, "Travel", { mimeType: "image/png", base64Data: tinyPngBase64 });

    clearCategoryIcon(repo, "Travel");

    expect(getCategoryIcon(repo, "Travel")).toBeUndefined();
    expect(repo.getCategoryByName("Travel")?.iconMimeType).toBeUndefined();
  });

  it("rejects an icon over the size cap", () => {
    const repo = fakeRepo();
    upsertCategory(repo, { name: "Travel", description: "" });
    const tooBig = Buffer.alloc(MAX_JOURNAL_ICON_BYTES + 1).toString("base64");

    expect(() =>
      setCategoryIcon(repo, "Travel", { mimeType: "image/png", base64Data: tooBig }),
    ).toThrow(/too large/);
  });

  it("refuses an icon for a category that doesn't exist", () => {
    const repo = fakeRepo();
    expect(() =>
      setCategoryIcon(repo, "Nope", { mimeType: "image/png", base64Data: tinyPngBase64 }),
    ).toThrow(/No category named/);
    expect(() => clearCategoryIcon(repo, "Nope")).toThrow(/No category named/);
  });
});

describe("tag management", () => {
  it("detaches the tag from entries when deleted", () => {
    const repo = fakeRepo();
    const entry = createEntry(repo, { date: "2026-07-27", tags: ["daily", "personal"] });
    deleteTag(repo, "daily");
    expect(listTags(repo).map((tag) => tag.name)).not.toContain("daily");
    expect(getEntry(repo, entry.id)?.tags).toEqual(["personal"]);
  });
});

describe("tag icons", () => {
  const tinyPngBase64 = Buffer.from("fake png bytes").toString("base64");

  it("stores an icon and records its mime type on the tag", () => {
    const repo = fakeRepo();
    upsertTag(repo, { name: "daily", description: "" });

    setTagIcon(repo, "daily", { mimeType: "image/png", base64Data: tinyPngBase64 });

    expect(getTagIcon(repo, "daily")?.mimeType).toBe("image/png");
    expect(repo.getTagByName("daily")?.iconMimeType).toBe("image/png");
  });

  it("clears the icon again", () => {
    const repo = fakeRepo();
    upsertTag(repo, { name: "daily", description: "" });
    setTagIcon(repo, "daily", { mimeType: "image/png", base64Data: tinyPngBase64 });

    clearTagIcon(repo, "daily");

    expect(getTagIcon(repo, "daily")).toBeUndefined();
    expect(repo.getTagByName("daily")?.iconMimeType).toBeUndefined();
  });

  it("refuses an icon for a tag that doesn't exist", () => {
    const repo = fakeRepo();
    expect(() =>
      setTagIcon(repo, "nope", { mimeType: "image/png", base64Data: tinyPngBase64 }),
    ).toThrow(/No tag named/);
    expect(() => clearTagIcon(repo, "nope")).toThrow(/No tag named/);
  });
});

describe("generateMissingTaxonomyIcons", () => {
  const tinyPngBase64 = Buffer.from("fake png bytes").toString("base64");

  // No network in a unit test: a failed fetch is the documented path to the
  // locally drawn glyph, so stubbing it out keeps the run offline and
  // deterministic without changing which branch is under test.
  function stubOfflineFetch() {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fills in only the tags that have no icon when asked for tags", async () => {
    stubOfflineFetch();
    const repo = fakeRepo();
    upsertCategory(repo, { name: "Travel", description: "" });
    upsertTag(repo, { name: "daily", description: "" });
    upsertTag(repo, { name: "hiking", description: "" });
    setTagIcon(repo, "daily", { mimeType: "image/png", base64Data: tinyPngBase64 });

    const summary = await generateMissingTaxonomyIcons(repo, "tag");

    expect(summary).toEqual({ generated: 1, failed: 0 });
    // The hand-uploaded icon is left exactly as it was...
    expect(getTagIcon(repo, "daily")?.mimeType).toBe("image/png");
    // ...the blank one is filled...
    expect(getTagIcon(repo, "hiking")?.mimeType).toBe("image/svg+xml");
    // ...and the category list is untouched by a tags-only run.
    expect(getCategoryIcon(repo, "Travel")).toBeUndefined();
  });

  it("covers both lists when no kind is given", async () => {
    stubOfflineFetch();
    const repo = fakeRepo();
    upsertCategory(repo, { name: "Travel", description: "" });
    upsertTag(repo, { name: "hiking", description: "" });

    const summary = await generateMissingTaxonomyIcons(repo);

    expect(summary).toEqual({ generated: 2, failed: 0 });
    expect(getCategoryIcon(repo, "Travel")?.mimeType).toBe("image/svg+xml");
    expect(getTagIcon(repo, "hiking")?.mimeType).toBe("image/svg+xml");
  });
});

describe("listTopTags", () => {
  it("returns the most-used tags, highest count first, limited to the requested count", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", tags: ["a", "b"] });
    createEntry(repo, { date: "2026-01-02", tags: ["a", "c"] });
    createEntry(repo, { date: "2026-01-03", tags: ["a"] });

    const top = listTopTags(repo, 2);
    expect(top).toEqual([
      { name: "a", entryCount: 3 },
      { name: "b", entryCount: 1 },
    ]);
  });

  it("defaults to a limit of 10", () => {
    const repo = fakeRepo();
    for (let i = 0; i < 12; i++) {
      createEntry(repo, { date: `2026-01-${String(i + 1).padStart(2, "0")}`, tags: [`tag${i}`] });
    }
    expect(listTopTags(repo)).toHaveLength(10);
  });

  it("rejects a non-positive limit", () => {
    expect(() => listTopTags(fakeRepo(), 0)).toThrow();
  });
});

describe("listTopCategories", () => {
  it("returns the most-used categories, highest count first, limited to the requested count", () => {
    const repo = fakeRepo();
    createEntry(repo, { date: "2026-01-01", categories: ["Work", "Travel"] });
    createEntry(repo, { date: "2026-01-02", categories: ["Work"] });
    createEntry(repo, { date: "2026-01-03", categories: ["Work", "Travel"] });

    const top = listTopCategories(repo, 2);
    expect(top).toEqual([
      { name: "Work", entryCount: 3 },
      { name: "Travel", entryCount: 2 },
    ]);
  });

  it("defaults to a limit of 10", () => {
    const repo = fakeRepo();
    for (let i = 0; i < 12; i++) {
      createEntry(repo, { date: `2026-01-${String(i + 1).padStart(2, "0")}`, categories: [`cat${i}`] });
    }
    expect(listTopCategories(repo)).toHaveLength(10);
  });

  it("rejects a non-positive limit", () => {
    expect(() => listTopCategories(fakeRepo(), 0)).toThrow();
  });
});
