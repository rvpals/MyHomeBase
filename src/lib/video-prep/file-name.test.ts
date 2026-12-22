import { describe, expect, it } from "vitest";
import { isInputFileName, parsePrepFileName, planPrepItems } from "./file-name";

describe("parsePrepFileName", () => {
  it("reads the video ID and the note in brackets", () => {
    expect(parsePrepFileName("NSIS-0449 (some note).mp4")).toEqual({ videoCode: "NSIS-0449", personalNote: "some note" });
  });

  it("gives a blank note when there are no brackets", () => {
    expect(parsePrepFileName("ABP-073.mp4")).toEqual({ videoCode: "ABP-073", personalNote: "" });
  });

  it("gives a blank ID when the name carries none", () => {
    expect(parsePrepFileName("holiday (beach).mp4")).toEqual({ videoCode: "", personalNote: "beach" });
  });
});

describe("isInputFileName", () => {
  it("takes .mp4 in any case, never hidden files or other types", () => {
    expect(isInputFileName("A-1.MP4")).toBe(true);
    expect(isInputFileName("._ABP-073.mp4")).toBe(false);
    expect(isInputFileName("ABP-073.mkv")).toBe(false);
    expect(isInputFileName("ABP-073.nfo")).toBe(false);
  });
});

describe("planPrepItems", () => {
  it("orders A–Z and skips a repeated ID and a name with no ID", () => {
    // A–Z ignoring case: "(a first)" sorts before "(b again)", whatever the ID's case.
    const items = planPrepItems(["XYZ-100 (b).mp4", "abp-073 (b again).mp4", "ABP-073 (a first).mp4", "notes.mp4"]);
    expect(items.map((item) => item.fileName)).toEqual([
      "ABP-073 (a first).mp4",
      "abp-073 (b again).mp4",
      "notes.mp4",
      "XYZ-100 (b).mp4",
    ]);
    expect(items[0].skipReason).toBeUndefined();
    expect(items[1].skipReason).toBe("same video ID (ABP-073) as ABP-073 (a first).mp4");
    expect(items[2].skipReason).toBe("no video ID in the file name");
    expect(items[3]).toMatchObject({ videoCode: "XYZ-100", personalNote: "b" });
    expect(items[3].skipReason).toBeUndefined();
  });
});
