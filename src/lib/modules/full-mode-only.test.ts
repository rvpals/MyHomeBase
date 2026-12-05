import { describe, expect, it } from "vitest";
import { isFullModeOnlyModule, modulesForLayout } from "./full-mode-only";

describe("full-mode-only modules", () => {
  it("marks the Video Library and nothing else", () => {
    expect(isFullModeOnlyModule("video-library")).toBe(true);
    expect(isFullModeOnlyModule("documents")).toBe(false);
    expect(isFullModeOnlyModule("")).toBe(false);
  });

  it("drops them from a list in Compact and keeps everything in Full", () => {
    const links = [{ slug: "journal" }, { slug: "video-library" }, { slug: "documents" }];
    expect(modulesForLayout(links, (link) => link.slug, true).map((link) => link.slug)).toEqual([
      "journal",
      "documents",
    ]);
    expect(modulesForLayout(links, (link) => link.slug, false)).toHaveLength(3);
  });
});
