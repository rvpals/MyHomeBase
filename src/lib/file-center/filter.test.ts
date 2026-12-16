import { describe, expect, it } from "vitest";
import { isEmptyQuery, matchesQuery, parseFileQuery, sortEntries, wildcardToRegExp } from "./filter";
import { isAlreadyCompressed, isHiddenName, inlineContentType, kindOf } from "./kinds";
import { numberedName, uniqueName, validateEntryName, withZipExtension } from "./names";
import type { FileCenterEntry } from "./types";

const NOW = new Date("2026-12-15T12:00:00Z");

function entry(overrides: Partial<FileCenterEntry>): FileCenterEntry {
  const name = overrides.name ?? "file.txt";
  return {
    name,
    path: name,
    isFolder: false,
    kind: kindOf(name, overrides.isFolder ?? false),
    size: 100,
    modifiedAt: NOW.toISOString(),
    hidden: false,
    ...overrides,
  };
}

describe("parseFileQuery", () => {
  it("treats plain words as case-insensitive substrings that must all match", () => {
    const query = parseFileQuery("Beach  holiday", NOW);
    expect(matchesQuery(query, entry({ name: "holiday_BEACH_01.jpg" }))).toBe(true);
    expect(matchesQuery(query, entry({ name: "holiday_01.jpg" }))).toBe(false);
  });

  it("matches wildcards against the whole name", () => {
    const query = parseFileQuery("*.mkv", NOW);
    expect(matchesQuery(query, entry({ name: "Heat.MKV" }))).toBe(true);
    expect(matchesQuery(query, entry({ name: "Heat.mkv.part" }))).toBe(false);
    expect(wildcardToRegExp("IMG_00??.jpg").test("IMG_0042.jpg")).toBe(true);
    // Regex characters in a pattern are literal.
    expect(wildcardToRegExp("a+(1).*").test("a+(1).txt")).toBe(true);
  });

  it("filters by size, and a size filter leaves folders out", () => {
    const query = parseFileQuery("size:>1mb", NOW);
    expect(matchesQuery(query, entry({ size: 2 * 1024 * 1024 }))).toBe(true);
    expect(matchesQuery(query, entry({ size: 1024 }))).toBe(false);
    expect(matchesQuery(query, entry({ name: "Big", isFolder: true, kind: "folder", size: null }))).toBe(false);
    expect(parseFileQuery("size:<1.5gb", NOW).maxSize).toBe(1.5 * 1024 ** 3);
  });

  it("filters by age", () => {
    const recent = parseFileQuery("mod:<30d", NOW);
    expect(matchesQuery(recent, entry({ modifiedAt: "2026-12-01T00:00:00Z" }))).toBe(true);
    expect(matchesQuery(recent, entry({ modifiedAt: "2026-10-01T00:00:00Z" }))).toBe(false);
    const old = parseFileQuery("mod:>1y", NOW);
    expect(matchesQuery(old, entry({ modifiedAt: "2024-01-01T00:00:00Z" }))).toBe(true);
    expect(matchesQuery(old, entry({ modifiedAt: null }))).toBe(false);
  });

  it("treats several type: tokens as any-of", () => {
    const query = parseFileQuery("type:video type:folder", NOW);
    expect(matchesQuery(query, entry({ name: "a.mp4" }))).toBe(true);
    expect(matchesQuery(query, entry({ name: "Movies", isFolder: true, kind: "folder", size: null }))).toBe(true);
    expect(matchesQuery(query, entry({ name: "a.pdf" }))).toBe(false);
  });

  it("reports a malformed filter instead of emptying the list", () => {
    const query = parseFileQuery("size:big mod:soon type:spreadsheet", NOW);
    expect(query.problems).toHaveLength(3);
    expect(isEmptyQuery(query)).toBe(true);
    expect(matchesQuery(query, entry({}))).toBe(true);
  });
});

describe("sortEntries", () => {
  it("puts folders first and sorts names in natural number order", () => {
    const sorted = sortEntries(
      [entry({ name: "IMG_10.jpg" }), entry({ name: "Zed", isFolder: true, kind: "folder", size: null }), entry({ name: "IMG_2.jpg" })],
      { key: "name", ascending: true },
    );
    expect(sorted.map((item) => item.name)).toEqual(["Zed", "IMG_2.jpg", "IMG_10.jpg"]);
  });

  it("sorts by size descending, folders still first", () => {
    const sorted = sortEntries(
      [entry({ name: "a", size: 1 }), entry({ name: "b", size: 3 }), entry({ name: "F", isFolder: true, kind: "folder", size: null })],
      { key: "size", ascending: false },
    );
    expect(sorted.map((item) => item.name)).toEqual(["F", "b", "a"]);
  });
});

describe("kinds", () => {
  it("classifies by extension, any case", () => {
    expect(kindOf("Heat.MKV", false)).toBe("video");
    expect(kindOf("scan.pdf", false)).toBe("document");
    expect(kindOf("noext", false)).toBe("other");
    expect(kindOf("photos.jpg", true)).toBe("folder");
  });

  it("stores already-compressed formats and deflates the rest", () => {
    expect(isAlreadyCompressed("a.mp4")).toBe(true);
    expect(isAlreadyCompressed("a.docx")).toBe(true);
    expect(isAlreadyCompressed("a.txt")).toBe(false);
    expect(isAlreadyCompressed("a.bmp")).toBe(false);
  });

  it("hides NAS housekeeping and dot-files", () => {
    expect(isHiddenName("@eaDir")).toBe(true);
    expect(isHiddenName("#recycle")).toBe(true);
    expect(isHiddenName(".DS_Store")).toBe(true);
    expect(isHiddenName("Movies")).toBe(false);
  });

  it("never serves HTML or SVG inline", () => {
    expect(inlineContentType("page.html")).toBeUndefined();
    expect(inlineContentType("logo.svg")).toBeUndefined();
    expect(inlineContentType("photo.JPG")).toBe("image/jpeg");
  });
});

describe("names", () => {
  it("accepts an ordinary name", () => {
    expect(validateEntryName("Holiday 2026")).toBeUndefined();
  });

  it.each([
    ["", "Type a name."],
    ["..", "That name is reserved."],
    ["a/b", "can't contain"],
    ["a:b", "can't contain"],
    ["tab\there", "can't contain"],
    [" padded", "space"],
    ["trailing.", "dot"],
    ["x".repeat(256), "too long"],
  ])("refuses %j", (name, message) => {
    expect(validateEntryName(name)).toContain(message);
  });

  it("numbers a clash before the extension", async () => {
    expect(numberedName("report.pdf", 2)).toBe("report (2).pdf");
    expect(numberedName(".bashrc", 2)).toBe(".bashrc (2)");
    const taken = new Set(["a.txt", "a (2).txt"]);
    expect(await uniqueName("a.txt", (candidate) => taken.has(candidate))).toBe("a (3).txt");
    expect(await uniqueName("b.txt", (candidate) => taken.has(candidate))).toBe("b.txt");
  });

  it("adds .zip only when it is missing", () => {
    expect(withZipExtension("backup")).toBe("backup.zip");
    expect(withZipExtension("backup.ZIP")).toBe("backup.ZIP");
  });
});
