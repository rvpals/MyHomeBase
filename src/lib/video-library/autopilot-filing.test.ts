import { describe, expect, it } from "vitest";
import { autopilotLog, autopilotSkipReason, filingFieldsFromPrefill, savedVideoName } from "./autopilot-filing";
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

  it("copies the lists rather than sharing them", () => {
    const source = prefill();
    const fields = filingFieldsFromPrefill(source);
    fields.tags.push("More");
    expect(source.tags).toEqual(["Drama"]);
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
