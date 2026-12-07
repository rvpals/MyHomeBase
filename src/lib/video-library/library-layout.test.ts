import { describe, expect, it } from "vitest";
import {
  fileNameLooksVr,
  guessDescriptionFromFileName,
  guessTitleFromFileName,
  guessVideoCodeFromFileName,
  libraryFolderFor,
  libraryPartPathFor,
  libraryPathFor,
  nextScreenshotSlot,
  siblingPartNames,
  screenshotRelativePath,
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

describe("libraryPathFor", () => {
  it("names the file after the code, or keeps the intake name when there is none", () => {
    expect(libraryPathFor("3DVR-344", "whatever [8K].mp4")).toBe("3DVR/3DVR-344.mp4");
    expect(libraryPathFor("", "holiday 2026.mp4")).toBe("MISC/holiday 2026.mp4");
    expect(libraryPathFor("ABC123", "x.mp4")).toBe("MISC/ABC123.mp4");
  });
});

describe("libraryPartPathFor / siblingPartNames", () => {
  it("names a one-part video after the code, and parts -part1, -part2", () => {
    expect(libraryPartPathFor("3DVR-344", "x.mp4", 1, false)).toBe("3DVR/3DVR-344.mp4");
    expect(libraryPartPathFor("3dvr-344", "x.mp4", 2, true)).toBe("3DVR/3DVR-344-part2.mp4");
    // No code: each part keeps its own intake name, which already tells them apart.
    expect(libraryPartPathFor("", "trip b.mp4", 2, true)).toBe("MISC/trip b.mp4");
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
  it("puts screenshots under images/vid_<id>", () => {
    expect(screenshotRelativePath(17, 2)).toBe("images/vid_17/screenshot-2.jpg");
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
