import { describe, expect, it } from "vitest";
import {
  applyVideoPrefillTemplate,
  describeVideoPrefillFields,
  parseStoredVideoPrefillFields,
  saveVideoPrefillTemplateSchema,
  type VideoPrefillFormState,
} from "./prefill";
import {
  deleteVideoPrefillTemplate,
  listEnabledVideoPrefillTemplates,
  saveVideoPrefillTemplate,
  setVideoPrefillTemplateEnabled,
} from "./templates";
import { FakeVideoLibraryRepository } from "./test-fakes";

const blank: VideoPrefillFormState = {
  description: "",
  categories: [],
  tags: [],
  language: "japanese",
  isVr: false,
  hasCaptions: false,
  personalRating: 0,
  personalNote: "",
};

describe("applyVideoPrefillTemplate", () => {
  const template = {
    fields: [
      { field: "description" as const, value: "Studio X series" },
      { field: "tags" as const, value: "Studio X, beach, studio x" },
      { field: "language" as const, value: "chinese" },
      { field: "isVr" as const, value: "yes" },
    ],
  };

  it("fills blank text and lists, and sets language and the flags", () => {
    expect(applyVideoPrefillTemplate(template, blank)).toEqual({
      ...blank,
      description: "Studio X series",
      tags: ["Studio X", "beach"],
      language: "chinese",
      isVr: true,
    });
  });

  it("never replaces text or a list the reader already filled", () => {
    const next = applyVideoPrefillTemplate(template, { ...blank, description: "Mine", tags: ["Own"] });
    expect(next.description).toBe("Mine");
    expect(next.tags).toEqual(["Own"]);
  });

  const withCategories = { fields: [{ field: "categories" as const, value: "Drama, Sea" }] };

  it("treats the form's untouched starting categories as blank", () => {
    const start = { ...blank, categories: ["JAV"] };
    expect(applyVideoPrefillTemplate(withCategories, start, ["JAV"]).categories).toEqual(["Drama", "Sea"]);
    expect(applyVideoPrefillTemplate(withCategories, { ...blank, categories: ["jav"] }, ["JAV"]).categories).toEqual([
      "Drama",
      "Sea",
    ]);
    // A template with no categories keeps the starting one rather than emptying the field.
    expect(applyVideoPrefillTemplate(template, start, ["JAV"]).categories).toEqual(["JAV"]);
    // Changed by the reader, or no starting value given: the old fill-only-when-blank rule.
    expect(applyVideoPrefillTemplate(withCategories, { ...blank, categories: ["JAV", "Own"] }, ["JAV"]).categories).toEqual(
      ["JAV", "Own"],
    );
    expect(applyVideoPrefillTemplate(withCategories, start).categories).toEqual(["JAV"]);
    expect(applyVideoPrefillTemplate(withCategories, blank).categories).toEqual(["Drama", "Sea"]);
  });

  const personal = {
    fields: [
      { field: "personalRating" as const, value: "4" },
      { field: "personalNote" as const, value: "Watch the second half." },
    ],
  };

  it("fills the personal rating and note when they are blank", () => {
    const next = applyVideoPrefillTemplate(personal, blank);
    expect(next.personalRating).toBe(4);
    expect(next.personalNote).toBe("Watch the second half.");
  });

  it("never replaces a star already picked or a note already typed", () => {
    const next = applyVideoPrefillTemplate(personal, { ...blank, personalRating: 2, personalNote: "Mine" });
    expect(next.personalRating).toBe(2);
    expect(next.personalNote).toBe("Mine");
  });
});

describe("the template schema and stored JSON", () => {
  it("refuses a field set twice, an unknown language and a non yes/no flag", () => {
    const base = { name: "T" };
    expect(
      saveVideoPrefillTemplateSchema.safeParse({
        ...base,
        fields: [
          { field: "tags", value: "a" },
          { field: "tags", value: "b" },
        ],
      }).success,
    ).toBe(false);
    expect(saveVideoPrefillTemplateSchema.safeParse({ ...base, fields: [{ field: "language", value: "french" }] }).success).toBe(false);
    expect(saveVideoPrefillTemplateSchema.safeParse({ ...base, fields: [{ field: "isVr", value: "maybe" }] }).success).toBe(false);
  });

  it("takes a 1–5 personal rating and refuses 0, 6 and an over-long note", () => {
    const base = { name: "T" };
    const rated = (value: string) =>
      saveVideoPrefillTemplateSchema.safeParse({ ...base, fields: [{ field: "personalRating", value }] }).success;
    expect(rated("5")).toBe(true);
    expect(rated("0")).toBe(false);
    expect(rated("6")).toBe(false);
    expect(
      saveVideoPrefillTemplateSchema.safeParse({ ...base, fields: [{ field: "personalNote", value: "x".repeat(2001) }] })
        .success,
    ).toBe(false);
  });

  it("reads rotted JSON as empty and drops a bad entry alone", () => {
    expect(parseStoredVideoPrefillFields("not json")).toEqual([]);
    expect(parseStoredVideoPrefillFields('[{"field":"tags","value":"a"},{"field":"nope"}]')).toEqual([
      { field: "tags", value: "a" },
    ]);
  });

  it("describes a template's fields in one line", () => {
    expect(describeVideoPrefillFields([{ field: "language", value: "english" }])).toBe("Language: English");
  });
});

describe("template use-cases", () => {
  it("saves, refuses a clashing name, disables and deletes", () => {
    const repo = new FakeVideoLibraryRepository();
    const saved = saveVideoPrefillTemplate(repo, { name: "Series", fields: [{ field: "isVr", value: "yes" }] });
    expect(() => saveVideoPrefillTemplate(repo, { name: "series" })).toThrow("already exists");
    // Renaming itself to a different case is not a clash.
    expect(saveVideoPrefillTemplate(repo, { id: saved.id, name: "SERIES" }).name).toBe("SERIES");

    setVideoPrefillTemplateEnabled(repo, saved.id, false);
    expect(listEnabledVideoPrefillTemplates(repo)).toEqual([]);

    deleteVideoPrefillTemplate(repo, saved.id);
    expect(repo.listPrefillTemplates()).toEqual([]);
    expect(() => setVideoPrefillTemplateEnabled(repo, saved.id, true)).toThrow("no longer exists");
  });
});
