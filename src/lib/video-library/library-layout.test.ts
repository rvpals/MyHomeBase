import { describe, expect, it } from "vitest";
import { VIDEO_TITLE_MAX_LENGTH, fitVideoTitle } from "./schema";
import {
  DEFAULT_NEW_VIDEO_CATEGORY,
  DEFAULT_VIDEO_CATEGORY,
  categoryFolderFor,
  categoryFolderName,
  categoryFolderOfPath,
  folderOfPath,
  relocateToCategoryFolder,
  videoFolderFor,
  withDefaultCategory,
  fileNameLooksVr,
  guessDescriptionFromFileName,
  guessTitleFromFileName,
  guessVideoCodeFromFileName,
  libraryFolderFor,
  libraryPartPathFor,
  nfoPathCandidates,
  nfoPathFor,
  libraryPathFor,
  nextScreenshotSlot,
  siblingPartNames,
  isLegacyScreenshotPath,
  screenshotRelativePath,
  screenshotStemFor,
  thumbnailRelativePath,
  videoCodePrefix,
  withCollisionSuffix,
} from "./library-layout";

describe("videoCodePrefix / libraryFolderFor", () => {
  it("files a code with a clear prefix under that prefix, upper-cased", () => {
    expect(videoCodePrefix("3DVR-344")).toBe("3DVR");
    expect(libraryFolderFor("3DVR-344")).toBe("3DVR");
    expect(libraryFolderFor("sivr-00123")).toBe("SIVR");
  });

  it("sends a blank code, no dash, a letterless prefix or a bare dash to MISC", () => {
    for (const code of ["", "ABC123", "1234-56", "-12", "A-1", "TOOLONGPREFIX-1", "AB_C-1"]) {
      expect(libraryFolderFor(code)).toBe("MISC");
    }
  });

  it("never files into the reserved images folder, whatever the case", () => {
    expect(libraryFolderFor("IMAGES-1")).toBe("MISC");
    expect(libraryFolderFor("images-1")).toBe("MISC");
  });
});

describe("the category folder", () => {
  it("defaults an empty category list to MISC and keeps a chosen one", () => {
    expect(withDefaultCategory([])).toEqual([DEFAULT_VIDEO_CATEGORY]);
    expect(DEFAULT_VIDEO_CATEGORY).toBe("MISC");
    expect(withDefaultCategory(["Drama", "Sea"])).toEqual(["Drama", "Sea"]);
  });

  it("starts the New Video form with JAV, but still saves an empty list as MISC", () => {
    expect(DEFAULT_NEW_VIDEO_CATEGORY).toBe("JAV");
    expect(withDefaultCategory([])).toEqual(["MISC"]);
  });

  it("moves a path to another category folder, and only one under the old folder", () => {
    expect(categoryFolderOfPath("MISC/ABP/ABP-073.mp4")).toBe("MISC");
    expect(categoryFolderOfPath("loose.mp4")).toBe("");
    expect(relocateToCategoryFolder("MISC/ABP/ABP-073.mp4", "MISC", "JAV")).toBe("JAV/ABP/ABP-073.mp4");
    // SMB ignores case.
    expect(relocateToCategoryFolder("misc/ABP/ABP-073.jpg", "MISC", "JAV")).toBe("JAV/ABP/ABP-073.jpg");
    // An old-style screenshot, another folder, a look-alike prefix and a bare file stay put.
    expect(relocateToCategoryFolder("images/vid_17/screenshot-1.jpg", "MISC", "JAV")).toBeUndefined();
    expect(relocateToCategoryFolder("MISCELLANY/a.mp4", "MISC", "JAV")).toBeUndefined();
    expect(relocateToCategoryFolder("loose.mp4", "", "JAV")).toBeUndefined();
  });

  it("files under the FIRST category, then the code's prefix", () => {
    expect(categoryFolderFor(["Drama", "Sea"])).toBe("Drama");
    expect(categoryFolderFor([])).toBe("MISC");
    expect(videoFolderFor(["Drama"], "3DVR-344")).toBe("Drama/3DVR");
    expect(videoFolderFor(["Family"], "")).toBe("Family/MISC");
    expect(videoFolderFor([], "3DVR-344")).toBe("MISC/3DVR");
  });

  it("makes a category name safe as a folder on the share", () => {
    expect(categoryFolderName('Tax/2026: "Q1"?')).toBe("Tax_2026_ _Q1__");
    expect(categoryFolderName("Notes.. ")).toBe("Notes");
    expect(categoryFolderName("  ")).toBe("MISC");
    // Never the screenshots folder, whatever the case.
    expect(categoryFolderName("images")).toBe("images_");
    expect(categoryFolderName("IMAGES")).toBe("IMAGES_");
  });

  it("reads the folder back from a filed path", () => {
    expect(folderOfPath("Drama/3DVR/3DVR-344.mp4")).toBe("Drama/3DVR");
    expect(folderOfPath("3DVR/3DVR-344.mp4")).toBe("3DVR");
    expect(folderOfPath("loose.mp4")).toBe("");
  });
});

describe("libraryPathFor", () => {
  it("names the file after the code, or keeps the intake name when there is none", () => {
    expect(libraryPathFor("Drama/3DVR", "3DVR-344", "whatever [8K].mp4")).toBe("Drama/3DVR/3DVR-344.mp4");
    expect(libraryPathFor("Family/MISC", "", "holiday 2026.mp4")).toBe("Family/MISC/holiday 2026.mp4");
    expect(libraryPathFor("MISC/MISC", "ABC123", "x.mp4")).toBe("MISC/MISC/ABC123.mp4");
  });
});

describe("libraryPartPathFor / siblingPartNames", () => {
  it("names a one-part video after the code, and parts -part1, -part2", () => {
    expect(libraryPartPathFor("Drama/3DVR", "3DVR-344", "x.mp4", 1, false)).toBe("Drama/3DVR/3DVR-344.mp4");
    expect(libraryPartPathFor("Drama/3DVR", "3dvr-344", "x.mp4", 2, true)).toBe("Drama/3DVR/3DVR-344-part2.mp4");
    // No code: each part keeps its own intake name, which already tells them apart.
    expect(libraryPartPathFor("Family/MISC", "", "trip b.mp4", 2, true)).toBe("Family/MISC/trip b.mp4");
  });

  it("names the .nfo like the video, for the whole video when it has parts", () => {
    expect(nfoPathFor("Drama/ABP/ABP-073.mp4", false)).toBe("Drama/ABP/ABP-073.nfo");
    expect(nfoPathFor("Drama/ABP/ABP-073-part1.mkv", true)).toBe("Drama/ABP/ABP-073.nfo");
    expect(nfoPathFor("Drama/ABP/ABP-073-2.mp4", false)).toBe("Drama/ABP/ABP-073-2.nfo");
    expect(nfoPathCandidates("Drama/ABP/ABP-073-part1.mp4")).toEqual([
      "Drama/ABP/ABP-073-part1.nfo",
      "Drama/ABP/ABP-073.nfo",
    ]);
    expect(nfoPathCandidates("Drama/ABP/ABP-073.mp4")).toEqual(["Drama/ABP/ABP-073.nfo"]);
  });

  it("keeps the intake file's own container, lower-cased (V19)", () => {
    expect(libraryPartPathFor("Drama/ABP", "ABP-073", "release.MKV", 1, false)).toBe("Drama/ABP/ABP-073.mkv");
    expect(libraryPartPathFor("Drama/ABP", "ABP-073", "cd2.webm", 2, true)).toBe("Drama/ABP/ABP-073-part2.webm");
    expect(libraryPartPathFor("Family/MISC", "", "Clip.MOV", 1, false)).toBe("Family/MISC/Clip.MOV");
  });

  it("finds the other intake files carrying the same guessed code", () => {
    const names = ["3DVR-344A.mp4", "3dvr-344_2.mp4", "3DVR-345.mp4", "holiday.mp4"];
    expect(siblingPartNames("3DVR-344A.mp4", names)).toEqual(["3dvr-344_2.mp4"]);
    expect(siblingPartNames("holiday.mp4", names)).toEqual([]);
  });
});

describe("withCollisionSuffix", () => {
  it("leaves n = 1 alone and suffixes the stem otherwise", () => {
    expect(withCollisionSuffix("3DVR/3DVR-344.mp4", 1)).toBe("3DVR/3DVR-344.mp4");
    expect(withCollisionSuffix("3DVR/3DVR-344.mp4", 2)).toBe("3DVR/3DVR-344-2.mp4");
    expect(withCollisionSuffix("MISC/noext", 3)).toBe("MISC/noext-3");
  });
});

describe("screenshots", () => {
  it("names a screenshot <stem>-NN.jpg in the video's folder", () => {
    expect(screenshotRelativePath("Drama/ABP", "ABP-073", 2)).toBe("Drama/ABP/ABP-073-02.jpg");
    expect(screenshotRelativePath("Short Video/MISC", "17", 1)).toBe("Short Video/MISC/17-01.jpg");
    expect(screenshotRelativePath("", "ABP-073", 12)).toBe("ABP-073-12.jpg");
  });

  it("names the thumbnail <stem>.jpg beside the video, -2 on a clash", () => {
    expect(thumbnailRelativePath("Drama/ABP", "ABP-073")).toBe("Drama/ABP/ABP-073.jpg");
    expect(thumbnailRelativePath("Drama/ABP", "ABP-073", 2)).toBe("Drama/ABP/ABP-073-2.jpg");
    expect(thumbnailRelativePath("", "17")).toBe("17.jpg");
  });

  it("stems on the Video ID, or the entry's id when there is none", () => {
    expect(screenshotStemFor(17, "abp-073")).toBe("ABP-073");
    expect(screenshotStemFor(17, "")).toBe("17");
  });

  it("knows an old images/ path from a new one", () => {
    expect(isLegacyScreenshotPath("images/vid_17/screenshot-1.jpg")).toBe(true);
    expect(isLegacyScreenshotPath("IMAGES/vid_17/screenshot-1.jpg")).toBe(true);
    expect(isLegacyScreenshotPath("Drama/ABP/ABP-073-01.jpg")).toBe(false);
    expect(isLegacyScreenshotPath("images_/ABP/ABP-073-01.jpg")).toBe(false);
  });

  it("takes the lowest free slot, and none when all are taken", () => {
    expect(nextScreenshotSlot([], 3)).toBe(1);
    expect(nextScreenshotSlot([1, 3], 3)).toBe(2);
    expect(nextScreenshotSlot([1, 2, 3], 3)).toBeUndefined();
  });
});

describe("guesses from a file name", () => {
  it("finds a commercial code amid noise and puts the dash back", () => {
    expect(guessVideoCodeFromFileName("[HD] 3dvr-344 (8K).mp4")).toBe("3DVR-344");
    expect(guessVideoCodeFromFileName("SIVR00123.mp4")).toBe("SIVR-00123");
    expect(guessVideoCodeFromFileName("abc_123_sbs.mp4")).toBe("ABC-123");
  });

  it("does not mistake a camera counter or a plain name for a code", () => {
    expect(guessVideoCodeFromFileName("IMG_1360.mp4")).toBe("");
    expect(guessVideoCodeFromFileName("GOPR0042.mp4")).toBe("");
    expect(guessVideoCodeFromFileName("holiday.mp4")).toBe("");
  });

  it("turns the stem into a title", () => {
    expect(guessTitleFromFileName("Beach_day__2026.mp4")).toBe("Beach day 2026");
  });

  it("cuts a long stem to the 400-character title limit (2026-12-22)", () => {
    expect(guessTitleFromFileName(`${"a".repeat(450)}.mp4`)).toBe("a".repeat(400));
  });

  it("fitVideoTitle trims, cuts at 400 without an ellipsis, and never splits a character", () => {
    expect(VIDEO_TITLE_MAX_LENGTH).toBe(400);
    expect(fitVideoTitle("  Short title ")).toBe("Short title");
    expect(fitVideoTitle("t".repeat(401))).toBe("t".repeat(400));
    expect(fitVideoTitle(`${"t".repeat(399)}😀`)).toBe("t".repeat(399));
    expect(fitVideoTitle(`${"t".repeat(398)} xyz`)).toBe(`${"t".repeat(398)} x`);
  });

  it("takes the first round-bracketed text as the description", () => {
    expect(guessDescriptionFromFileName("EBODY-0495 (hotel room).mp4")).toBe("hotel room");
    expect(guessDescriptionFromFileName("ABC-1 (  two   spaces ).mp4")).toBe("two spaces");
    expect(guessDescriptionFromFileName("ABC-1 (first) (second).mp4")).toBe("first");
    expect(guessDescriptionFromFileName("[HD] ABC-1 (8K).mp4")).toBe("8K");
  });

  it("has no description without a closed, non-empty round bracket", () => {
    for (const name of ["EBODY-0495.mp4", "ABC-1 ().mp4", "ABC-1 (unclosed.mp4", "[HD] ABC-1.mp4"]) {
      expect(guessDescriptionFromFileName(name)).toBe("");
    }
  });

  it("spots the usual VR markers and leaves a plain name flat", () => {
    expect(fileNameLooksVr("Beach_180_LR.mp4")).toBe(true);
    expect(fileNameLooksVr("concert 360.mp4")).toBe(true);
    expect(fileNameLooksVr("3DVR-344.mp4")).toBe(true);
    expect(fileNameLooksVr("holiday.mp4")).toBe(false);
    expect(fileNameLooksVr("IMG_1360.mp4")).toBe(false);
  });
});
