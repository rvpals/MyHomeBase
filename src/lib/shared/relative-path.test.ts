import { describe, expect, it } from "vitest";
import {
  isSafeRelativePath,
  normaliseRelativePath,
  normaliseRoot,
  resolveUnderRoot,
} from "./relative-path";

// The guard between a stored or requested value and an arbitrary file read, so the
// rejection cases matter more than the happy path. The music and photo-archive
// suites cover the same rules through their own names.

describe("normaliseRelativePath", () => {
  it("folds backslashes and drops empty and dot segments", () => {
    expect(normaliseRelativePath("\\a\\.\\b//c\\")).toBe("a/b/c");
  });

  it("leaves .. in place for isSafeRelativePath to reject", () => {
    expect(normaliseRelativePath("a/../b")).toBe("a/../b");
  });
});

describe("isSafeRelativePath", () => {
  it("accepts a plain path, spaces included", () => {
    expect(isSafeRelativePath("2019/2019-06-09 Von Thun Farm/IMG_1.jpg")).toBe(true);
  });

  it("rejects traversal, absolute, drive, UNC, NUL and blank", () => {
    expect(isSafeRelativePath("a/../../x")).toBe(false);
    expect(isSafeRelativePath("/etc/passwd")).toBe(false);
    expect(isSafeRelativePath("C:/Windows")).toBe(false);
    expect(isSafeRelativePath("//server/share/x")).toBe(false);
    expect(isSafeRelativePath("a.mp3\0.txt")).toBe(false);
    expect(isSafeRelativePath("  ")).toBe(false);
  });
});

describe("normaliseRoot", () => {
  it("folds separators, drops trailing slashes and keeps a UNC host", () => {
    expect(normaliseRoot("\\\\NAS\\MEDIA\\")).toBe("//NAS/MEDIA");
    expect(normaliseRoot("/volume1/MEDIA//")).toBe("/volume1/MEDIA");
  });

  it("does not trim; callers that want that trim first", () => {
    expect(normaliseRoot("  ")).toBe("  ");
  });
});

describe("resolveUnderRoot", () => {
  it("joins with exactly one separator", () => {
    expect(resolveUnderRoot("//NAS/MEDIA/", "a/b.mp3")).toBe("//NAS/MEDIA/a/b.mp3");
  });

  it("returns undefined for an unsafe path or a blank root", () => {
    expect(resolveUnderRoot("/root", "../x")).toBeUndefined();
    expect(resolveUnderRoot("", "a.mp3")).toBeUndefined();
  });
});
