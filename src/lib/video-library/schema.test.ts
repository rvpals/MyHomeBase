import { describe, expect, it } from "vitest";
import {
  actorListSchema,
  fileVideoSchema,
  VIDEO_ACTOR_NAME_MAX,
  VIDEO_ACTORS_MAX,
  formatDuration,
  intakeFileNameSchema,
  parseDuration,
  videoCodeSchema,
  videoFilterSchema,
} from "./schema";

describe("videoCodeSchema", () => {
  it("upper-cases and trims a code, and allows blank", () => {
    expect(videoCodeSchema.parse(" sivr-123 ")).toBe("SIVR-123");
    expect(videoCodeSchema.parse("")).toBe("");
  });

  it("refuses characters that would break a file name", () => {
    for (const bad of ["A B-1", "A/B-1", "A\\B", "..", "a:b"]) {
      expect(videoCodeSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("actorListSchema", () => {
  it("trims, collapses spaces, drops blanks and case-repeats, and keeps the typed order", () => {
    expect(actorListSchema.parse(["  Ken  Ito ", "", "Ann", "ken ito", "  "])).toEqual(["Ken Ito", "Ann"]);
    expect(actorListSchema.parse(undefined)).toEqual([]);
  });

  it("refuses a name too long and too many names", () => {
    expect(actorListSchema.safeParse(["x".repeat(VIDEO_ACTOR_NAME_MAX + 1)]).success).toBe(false);
    const tooMany = Array.from({ length: VIDEO_ACTORS_MAX + 1 }, (_, index) => `Actor ${index}`);
    expect(actorListSchema.safeParse(tooMany).success).toBe(false);
  });
});

describe("intakeFileNameSchema", () => {
  it("accepts a top-level video of any container we play, and refuses paths and other types", () => {
    for (const good of ["My Video.MP4", "a.mkv", "b.WEBM", "c.mov", "d.m4v", "e.AVI"]) {
      expect(intakeFileNameSchema.parse(good)).toBe(good);
    }
    for (const bad of ["sub/a.mp4", "..\\a.mp4", "a.wmv", "notes.txt", "", ".."]) {
      expect(intakeFileNameSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("fileVideoSchema", () => {
  it("fills the defaults: Japanese, flat, no captions, no taxonomy", () => {
    const parsed = fileVideoSchema.parse({ intakeFileNames: ["a.mp4"], title: "A" });
    expect(parsed).toMatchObject({
      videoCode: "",
      language: "japanese",
      isVr: false,
      hasCaptions: false,
      categories: [],
      tags: [],
      durationSeconds: 0,
    });
  });

  it("requires a title and a known language", () => {
    expect(fileVideoSchema.safeParse({ intakeFileNames: ["a.mp4"], title: " " }).success).toBe(false);
    expect(fileVideoSchema.safeParse({ intakeFileNames: ["a.mp4"], title: "A", language: "french" }).success).toBe(false);
  });
});

describe("videoFilterSchema", () => {
  it("reads an unknown kind as all rather than refusing the page", () => {
    expect(videoFilterSchema.parse({ kind: "nonsense" }).kind).toBe("all");
    expect(videoFilterSchema.parse({}).kind).toBe("all");
  });
});

describe("durations", () => {
  it("formats seconds as a clock", () => {
    expect(formatDuration(5405)).toBe("1:30:05");
    expect(formatDuration(125)).toBe("2:05");
    expect(formatDuration(0)).toBe("—");
  });

  it("reads back what it writes, plain seconds and h/m/s", () => {
    expect(parseDuration("1:30:05")).toBe(5405);
    expect(parseDuration("2:05")).toBe(125);
    expect(parseDuration("5405")).toBe(5405);
    expect(parseDuration("1h30m")).toBe(5400);
    expect(parseDuration("")).toBe(0);
  });

  it("refuses what is not a length", () => {
    expect(parseDuration("1:75")).toBeUndefined();
    expect(parseDuration("soon")).toBeUndefined();
  });
});
