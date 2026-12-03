import { describe, expect, it } from "vitest";
import { canThumbnail, classifyFile, dateSourceOf, extensionOf, isIgnoredFile, stemOf } from "./classify";

describe("classifyFile", () => {
  it.each([
    ["IMG_1.JPG", "photo"],
    ["shot.png", "photo"],
    ["IMG_2.HEIC", "photo"],
    ["DSC_1.NEF", "photo"],
    ["VID_1.mp4", "video"],
    ["clip.MOV", "video"],
    ["old.avi", "video"],
    ["IMG_1.AAE", "misc"],
    ["notes.txt", "misc"],
    ["noextension", "misc"],
  ])("%s is %s", (name, kind) => {
    expect(classifyFile(name)).toBe(kind);
  });
});

describe("dateSourceOf", () => {
  it.each([
    ["a.jpeg", "exif"],
    ["a.png", "mtime"],
    ["a.heic", "skip"],
    ["a.cr2", "skip"],
    ["a.mov", "mp4"],
    ["a.mkv", "mtime"],
  ])("%s → %s", (name, source) => {
    expect(dateSourceOf(name)).toBe(source);
  });
});

describe("helpers", () => {
  it("splits names, treating a leading dot as part of the stem", () => {
    expect(extensionOf("A.B.JPG")).toBe("jpg");
    expect(stemOf("A.B.JPG")).toBe("A.B");
    expect(extensionOf(".hidden")).toBe("");
  });

  it("ignores dot-files and Windows system files", () => {
    expect(isIgnoredFile("._IMG_1.JPG")).toBe(true);
    expect(isIgnoredFile("Thumbs.db")).toBe(true);
    expect(isIgnoredFile("IMG_1.JPG")).toBe(false);
  });

  it("thumbnails JPEG and PNG but not HEIC", () => {
    expect(canThumbnail("a.JPG")).toBe(true);
    expect(canThumbnail("a.heic")).toBe(false);
  });
});
