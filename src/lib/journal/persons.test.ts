import { beforeEach, describe, expect, it } from "vitest";
import type { DecodedImage } from "@/lib/shared/image-upload";
import type { JournalPersonRepository } from "./ports";
import {
  clearPersonHeadshot,
  createPerson,
  deletePerson,
  getPersonHeadshot,
  linkPersonToEntries,
  listPersonsForEntry,
  MAX_PERSON_HEADSHOT_BYTES,
  personInitials,
  previewPersonTagMapping,
  searchPersons,
  setEntryPersons,
  setPersonHeadshot,
  updatePerson,
} from "./persons";
import { defaultPersonDisplayName, savePersonSchema, type PersonWriteData } from "./schema";
import type { JournalPerson } from "./types";

// An in-memory fake of the person port. Entries are a map of id → {date, tags}.
function fakeRepo(entries: Record<number, { date: string; tags: string[] }> = {}) {
  const persons = new Map<number, Omit<JournalPerson, "linkedEntryCount">>();
  const headshots = new Map<number, DecodedImage>();
  const links = new Set<string>(); // "entryId:personId"
  let nextId = 1;

  const linkedCount = (personId: number) =>
    [...links].filter((key) => key.endsWith(`:${personId}`) && entries[Number(key.split(":")[0])])
      .length;
  const toDomain = (id: number): JournalPerson | undefined => {
    const person = persons.get(id);
    if (!person) return undefined;
    return {
      ...person,
      headshotMimeType: headshots.get(id)?.mimeType,
      linkedEntryCount: linkedCount(id),
    };
  };
  const write = (id: number, data: PersonWriteData) =>
    persons.set(id, { id, ...data, createdAt: "c", updatedAt: "u" });

  const repo: JournalPersonRepository = {
    listPersons: () => [...persons.keys()].map((id) => toDomain(id)!),
    getPersonById: (id) => toDomain(id),
    getPersonByDisplayName: (name) =>
      [...persons.values()]
        .filter((person) => person.displayName.toLowerCase() === name.trim().toLowerCase())
        .map((person) => toDomain(person.id)!)[0],
    createPerson: (data) => {
      const id = nextId++;
      write(id, data);
      return toDomain(id)!;
    },
    updatePerson: (id, data) => {
      write(id, data);
      return toDomain(id)!;
    },
    deletePerson: (id) => {
      persons.delete(id);
      for (const key of [...links]) if (key.endsWith(`:${id}`)) links.delete(key);
    },
    getPersonHeadshot: (id) => headshots.get(id),
    setPersonHeadshot: (id, image) => {
      if (image) headshots.set(id, image);
      else headshots.delete(id);
    },
    listPersonsForEntry: (entryId) =>
      [...links]
        .filter((key) => key.startsWith(`${entryId}:`))
        .map((key) => toDomain(Number(key.split(":")[1]))!),
    replaceEntryPersons: (entryId, personIds) => {
      for (const key of [...links]) if (key.startsWith(`${entryId}:`)) links.delete(key);
      for (const personId of personIds) links.add(`${entryId}:${personId}`);
    },
    linkPersonToEntries: (personId, entryIds) => {
      let created = 0;
      for (const entryId of entryIds) {
        const key = `${entryId}:${personId}`;
        if (!entries[entryId] || links.has(key)) continue;
        links.add(key);
        created += 1;
      }
      return created;
    },
    listTagMatchesForPerson: (tagName, personId) =>
      Object.entries(entries)
        .filter(([, entry]) => entry.tags.includes(tagName))
        .map(([id, entry]) => ({
          entryId: Number(id),
          entryDate: entry.date,
          entryTime: "",
          title: `Entry ${id}`,
          isAlreadyLinked: links.has(`${id}:${personId}`),
        })),
    listEntryLinksForPerson: (personId) =>
      [...links]
        .filter((key) => key.endsWith(`:${personId}`))
        .map((key) => Number(key.split(":")[0]))
        .filter((entryId) => entries[entryId])
        .map((entryId) => ({ entryId, entryDate: entries[entryId].date })),
    getEntryDate: (entryId) => entries[entryId]?.date,
  };
  return { repo, links };
}

describe("savePersonSchema", () => {
  it("defaults a blank display name to First Last", () => {
    expect(savePersonSchema.parse({ firstName: " MinLiang ", lastName: "Huang" }).displayName).toBe(
      "MinLiang Huang",
    );
  });

  it("keeps a display name the writer gave", () => {
    expect(
      savePersonSchema.parse({ firstName: "MinLiang", lastName: "Huang", displayName: "Liang" })
        .displayName,
    ).toBe("Liang");
  });

  it("refuses a person with no name at all", () => {
    expect(() => savePersonSchema.parse({ description: "someone" })).toThrow(/first name/);
  });

  it("accepts a blank date of birth and refuses a malformed one", () => {
    expect(savePersonSchema.parse({ firstName: "A", dateOfBirth: "" }).dateOfBirth).toBe("");
    expect(() => savePersonSchema.parse({ firstName: "A", dateOfBirth: "12/01/1980" })).toThrow();
  });
});

describe("defaultPersonDisplayName", () => {
  it("leaves no stray space when one half is missing", () => {
    expect(defaultPersonDisplayName("", "Huang")).toBe("Huang");
    expect(defaultPersonDisplayName("Min", "  ")).toBe("Min");
  });
});

describe("createPerson / updatePerson", () => {
  let repo: JournalPersonRepository;
  beforeEach(() => {
    repo = fakeRepo().repo;
  });

  it("creates a person with the defaulted display name", () => {
    const person = createPerson(repo, { firstName: "MinLiang", lastName: "Huang" });
    expect(person.displayName).toBe("MinLiang Huang");
  });

  it("refuses a display name another person already has, case-insensitively", () => {
    createPerson(repo, { displayName: "Min" });
    expect(() => createPerson(repo, { displayName: "min" })).toThrow(/already shown as "Min"/);
  });

  it("lets a person keep their own display name on update", () => {
    const person = createPerson(repo, { displayName: "Min", description: "old" });
    expect(updatePerson(repo, person.id, { displayName: "MIN", description: "new" }).description).toBe(
      "new",
    );
  });

  it("refuses to update a person who no longer exists", () => {
    expect(() => updatePerson(repo, 99, { displayName: "X" })).toThrow(/no longer exists/);
  });
});

describe("deletePerson", () => {
  it("removes the person and its links, reporting how many entries lost the link", () => {
    const { repo, links } = fakeRepo({ 1: { date: "2026-01-01", tags: [] }, 2: { date: "2026-01-02", tags: [] } });
    const person = createPerson(repo, { displayName: "Min" });
    linkPersonToEntries(repo, person.id, [1, 2]);
    expect(deletePerson(repo, person.id)).toBe(2);
    expect(links.size).toBe(0);
    expect(repo.getPersonById(person.id)).toBeUndefined();
  });

  it("refuses an unknown id", () => {
    expect(() => deletePerson(fakeRepo().repo, 5)).toThrow(/no longer exists/);
  });
});

describe("headshots", () => {
  it("stores, reads and clears a headshot", () => {
    const { repo } = fakeRepo();
    const person = createPerson(repo, { displayName: "Min" });
    setPersonHeadshot(repo, person.id, { mimeType: "image/jpeg", base64Data: Buffer.from("jpg").toString("base64") });
    expect(getPersonHeadshot(repo, person.id)?.mimeType).toBe("image/jpeg");
    clearPersonHeadshot(repo, person.id);
    expect(getPersonHeadshot(repo, person.id)).toBeUndefined();
  });

  it("refuses an oversized headshot and an SVG", () => {
    const { repo } = fakeRepo();
    const person = createPerson(repo, { displayName: "Min" });
    const big = Buffer.alloc(MAX_PERSON_HEADSHOT_BYTES + 1).toString("base64");
    expect(() => setPersonHeadshot(repo, person.id, { mimeType: "image/png", base64Data: big })).toThrow(
      /too large/,
    );
    expect(() =>
      setPersonHeadshot(repo, person.id, {
        mimeType: "image/svg+xml" as "image/png",
        base64Data: "PHN2Zz4=",
      }),
    ).toThrow();
  });
});

describe("setEntryPersons", () => {
  it("replaces an entry's people, de-duplicating ids", () => {
    const { repo } = fakeRepo({ 7: { date: "2026-01-01", tags: [] } });
    const a = createPerson(repo, { displayName: "A" });
    const b = createPerson(repo, { displayName: "B" });
    setEntryPersons(repo, 7, [a.id, b.id, a.id]);
    expect(listPersonsForEntry(repo, 7).map((person) => person.displayName).sort()).toEqual(["A", "B"]);
    setEntryPersons(repo, 7, []);
    expect(listPersonsForEntry(repo, 7)).toEqual([]);
  });

  it("refuses a person id that doesn't exist, writing nothing", () => {
    const { repo, links } = fakeRepo({ 7: { date: "2026-01-01", tags: [] } });
    const a = createPerson(repo, { displayName: "A" });
    expect(() => setEntryPersons(repo, 7, [a.id, 42])).toThrow(/#42 no longer exists/);
    expect(links.size).toBe(0);
  });
});

describe("previewPersonTagMapping / linkPersonToEntries", () => {
  const entries = {
    1: { date: "2026-01-01", tags: ["Liang"] },
    2: { date: "2026-01-02", tags: ["Liang", "work"] },
    3: { date: "2026-01-03", tags: ["work"] },
  };

  it("lists the entries carrying the tag and flags the ones already linked", () => {
    const { repo } = fakeRepo(entries);
    const person = createPerson(repo, { displayName: "MinLiang Huang" });
    linkPersonToEntries(repo, person.id, [2]);
    const preview = previewPersonTagMapping(repo, " Liang ", person.id);
    expect(preview.tagName).toBe("Liang");
    expect(preview.matches.map((match) => [match.entryId, match.isAlreadyLinked])).toEqual([
      [1, false],
      [2, true],
    ]);
    expect(preview.linkableCount).toBe(1);
  });

  it("refuses a blank tag or an unknown person", () => {
    const { repo } = fakeRepo(entries);
    expect(() => previewPersonTagMapping(repo, "  ", 1)).toThrow(/Pick a tag/);
    expect(() => previewPersonTagMapping(repo, "Liang", 9)).toThrow(/no longer exists/);
  });

  it("creates only the links that don't exist yet and counts them", () => {
    const { repo } = fakeRepo(entries);
    const person = createPerson(repo, { displayName: "Min" });
    expect(linkPersonToEntries(repo, person.id, [1, 2])).toBe(2);
    expect(linkPersonToEntries(repo, person.id, [1, 2, 99])).toBe(0);
  });

  it("refuses an empty selection", () => {
    const { repo } = fakeRepo(entries);
    const person = createPerson(repo, { displayName: "Min" });
    expect(() => linkPersonToEntries(repo, person.id, [])).toThrow(/Tick at least one/);
  });
});

describe("searchPersons / personInitials", () => {
  const people = [
    { displayName: "MinLiang Huang", firstName: "MinLiang", lastName: "Huang" },
    { displayName: "Mom", firstName: "Mei", lastName: "Huang" },
  ] as JournalPerson[];

  it("matches across display, first and last name", () => {
    expect(searchPersons(people, "mei").map((person) => person.displayName)).toEqual(["Mom"]);
    expect(searchPersons(people, "HUANG")).toHaveLength(2);
    expect(searchPersons(people, " ")).toHaveLength(2);
  });

  it("takes the first and last initials", () => {
    expect(personInitials("MinLiang Huang")).toBe("MH");
    expect(personInitials("Mom")).toBe("M");
    expect(personInitials("   ")).toBe("?");
  });
});
