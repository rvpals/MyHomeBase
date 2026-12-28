import { describe, expect, it } from "vitest";
import { isInputFileName, parsePrepFileName, parsePrepFolderName, planPrepItems, planVrItems } from "./file-name";

describe("VR mode: planVrItems", () => {
  it("makes each folder one video, its .mp4 files the parts in natural order, names kept", () => {
    const [item] = planVrItems([
      { name: "DEVR-066 (beach)", fileNames: ["devr066_part10.mp4", "devr066_part2.mp4", "cover.jpg", "devr066_part1.MP4", "._devr066_part3.mp4"] },
    ]);
    expect(item).toMatchObject({
      fileName: "DEVR-066 (beach)",
      folderName: "DEVR-066 (beach)",
      videoCode: "DEVR-066",
      personalNote: "beach",
      files: ["devr066_part1.MP4", "devr066_part2.mp4", "devr066_part10.mp4"],
    });
    expect(item.skipReason).toBeUndefined();
  });

  it("skips a folder with no ID, no .mp4, too many parts, or an ID an earlier folder had", () => {
    const tooMany = Array.from({ length: 21 }, (_, index) => `p${index}.mp4`);
    const items = planVrItems([
      { name: "holiday", fileNames: ["a.mp4"] },
      { name: "ABC-001", fileNames: ["notes.txt"] },
      { name: "ABC-002", fileNames: tooMany },
      { name: "abc-003 (b)", fileNames: ["x.mp4"] },
      { name: "ABC-003 (a)", fileNames: ["y.mp4"] },
    ]);
    const reasons = Object.fromEntries(items.map((item) => [item.fileName, item.skipReason]));
    expect(reasons["holiday"]).toBe("no video ID in the folder name");
    expect(reasons["ABC-001"]).toBe("there is no .mp4 in the folder");
    expect(reasons["ABC-002"]).toBe("it holds 21 .mp4 files; the Video Library takes at most 20 parts");
    expect(reasons["ABC-003 (a)"]).toBeUndefined();
    expect(reasons["abc-003 (b)"]).toBe("same video ID (ABC-003) as the folder ABC-003 (a)");
  });

  it("never reads a dot in a folder name as an extension", () => {
    expect(parsePrepFolderName("DEVR-066 (v1.5 cut)")).toEqual({ videoCode: "DEVR-066", personalNote: "v1.5 cut" });
  });
});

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
