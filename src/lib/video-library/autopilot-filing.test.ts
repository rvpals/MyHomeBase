import { describe, expect, it } from "vitest";
import {
  autopilotCategories,
  autopilotCategoriesSchema,
  autopilotLog,
  autopilotSkipReason,
  autopilotTagsSchema,
  filingFieldsFromPrefill,
  savedVideoName,
} from "./autopilot-filing";
import type { IntakePrefill } from "./types";

function prefill(overrides: Partial<IntakePrefill> = {}): IntakePrefill {
  return {
    parts: [{ fileName: "abp-073.mp4", byteSize: 1, durationSeconds: 3600.4, problems: [] }],
    durationSeconds: 3600.4,
    videoCode: " abp-073 ",
    title: "Beach",
    description: "Plot = sun",
    isVr: false,
    actors: ["Aoi Sora"],
    tags: ["Drama"],
    ...overrides,
  };
}

describe("filingFieldsFromPrefill", () => {
  it("files what an untouched form would", () => {
    expect(filingFieldsFromPrefill(prefill())).toEqual({
      videoCode: "ABP-073",
      title: "Beach",
      description: "Plot = sun",
      durationSeconds: 3600,
      isVr: false,
      language: "japanese",
      hasCaptions: false,
      categories: ["JAV"],
      tags: ["Drama"],
      actors: ["Aoi Sora"],
      personalNote: "",
    });
  });

  it("files the .nfo's personal note, as the form starts with it (2026-12-22)", () => {
    expect(filingFieldsFromPrefill(prefill({ personalNote: "hotel room" })).personalNote).toBe("hotel room");
  });

  it("files under the Queue card's categories when given, in order (2026-12-27)", () => {
    expect(filingFieldsFromPrefill(prefill(), ["Drama", "JAV"]).categories).toEqual(["Drama", "JAV"]);
    expect(filingFieldsFromPrefill(prefill(), []).categories).toEqual(["JAV"]);
  });

  it("copies the lists rather than sharing them", () => {
    const source = prefill();
    const fields = filingFieldsFromPrefill(source);
    fields.tags.push("More");
    expect(source.tags).toEqual(["Drama"]);
  });
});

describe("autopilotCategories (2026-12-27)", () => {
  it("trims, drops blanks and repeats (any case), keeps the order", () => {
    expect(autopilotCategories([" Drama ", "", "jav", "JAV", "drama"])).toEqual(["Drama", "jav"]);
  });

  it("is JAV when nothing is picked", () => {
    expect(autopilotCategories([])).toEqual(["JAV"]);
    expect(autopilotCategories(undefined)).toEqual(["JAV"]);
    expect(autopilotCategories([" ", ""])).toEqual(["JAV"]);
  });

  it("the schema refuses a name too long or too many names", () => {
    expect(autopilotCategoriesSchema.parse(undefined)).toEqual(["JAV"]);
    expect(autopilotCategoriesSchema.safeParse(["x".repeat(61)]).success).toBe(false);
    expect(autopilotCategoriesSchema.safeParse(Array.from({ length: 51 }, (_, i) => `C${i}`)).success).toBe(false);
  });

  it("words the server's filing line", () => {
    expect(autopilotLog.filingUnder(["Drama", "JAV"])).toBe("Filing under Drama, JAV.");
    expect(autopilotLog.filingUnder([])).toBe("Filing under JAV.");
  });
});

describe("Autopilot tags (Intake with metadata, 2026-12-29)", () => {
  it("adds the picked tags after the parsed ones; one already parsed (any case) is kept once", () => {
    const fields = filingFieldsFromPrefill(prefill({ tags: ["Drama", "Solo"] }), ["JAV"], [" solo ", "Favourite", "", "favourite"]);
    expect(fields.tags).toEqual(["Drama", "Solo", "Favourite"]);
  });

  it("leaves the parsed tags as they are when none are picked", () => {
    expect(filingFieldsFromPrefill(prefill(), ["JAV"], []).tags).toEqual(["Drama"]);
    expect(filingFieldsFromPrefill(prefill(), ["JAV"]).tags).toEqual(["Drama"]);
  });

  it("the schema trims and drops blanks and repeats; empty stays empty; refuses a name too long or too many", () => {
    expect(autopilotTagsSchema.parse([" Favourite ", "", "favourite", "Solo"])).toEqual(["Favourite", "Solo"]);
    expect(autopilotTagsSchema.parse([])).toEqual([]);
    expect(autopilotTagsSchema.safeParse(["x".repeat(61)]).success).toBe(false);
    expect(autopilotTagsSchema.safeParse(Array.from({ length: 51 }, (_, i) => `T${i}`)).success).toBe(false);
  });

  it("words the tags line and the already-in-the-library reason", () => {
    expect(autopilotLog.addingTags(["Favourite", "Solo"])).toBe("Adding tags to every video: Favourite, Solo.");
    expect(autopilotLog.alreadyInLibrary("ABP-073", "Beach")).toBe(
      "ABP-073 is already in the library as “Beach” — nothing was looked up or moved",
    );
  });
});

describe("autopilotSkipReason", () => {
  it("passes a titled video with a length and a part", () => {
    expect(autopilotSkipReason({ title: "Beach", durationSeconds: 60 }, 1)).toBeUndefined();
  });

  it("names the first thing missing", () => {
    expect(autopilotSkipReason({ title: "  ", durationSeconds: 60 }, 1)).toBe("no title could be parsed");
    expect(autopilotSkipReason({ title: "Beach", durationSeconds: 0 }, 1)).toBe("its length could not be read");
    expect(autopilotSkipReason({ title: "Beach", durationSeconds: undefined }, 1)).toBe("its length could not be read");
    expect(autopilotSkipReason({ title: "Beach", durationSeconds: 60 }, 0)).toBe("it has no video file");
  });
});

describe("the wording", () => {
  it("names the saved video by ID and title, whichever there is", () => {
    expect(savedVideoName({ videoCode: "ABP-073", title: "Beach" })).toBe("ABP-073 - Beach");
    expect(savedVideoName({ videoCode: "", title: "Beach" })).toBe("Beach");
    expect(savedVideoName({ videoCode: " ", title: " " })).toBe("Video");
  });

  it("words skips with and without a reason", () => {
    expect(autopilotLog.skipped("A")).toBe("Skipped A.");
    expect(autopilotLog.skipped("A", "no title could be parsed")).toBe("Skipped A: no title could be parsed.");
    expect(autopilotLog.screenshotsCaptured("A", 1)).toBe("A: 1 sample screenshot captured.");
  });
});
