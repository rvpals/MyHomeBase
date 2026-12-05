import { describe, expect, it } from "vitest";
import { VR_VIDEO_ROOT_SETTING_KEY } from "@/lib/code-test/vr-video-settings";
import { joinVideoPath, locateVideo, resolveVideoRoots, type VideoRoot } from "./roots";

const admin: VideoRoot = { id: "code-tester", path: "/volume1/MEDIA/VIDEO", access: { kind: "admin" } };
const library: VideoRoot = { id: "library", path: "//NAS_DS223/MEDIA/", access: { kind: "module", slug: "media-library" } };
const nested: VideoRoot = { id: "nested", path: "/volume1/MEDIA/VIDEO/VR", access: { kind: "module", slug: "x" } };

describe("resolveVideoRoots", () => {
  it("lists the Code Tester folder for admins, and nothing while it is blank", () => {
    expect(resolveVideoRoots([{ key: VR_VIDEO_ROOT_SETTING_KEY, value: " /volume1/VIDEO " }])).toEqual([
      { id: "code-tester", path: "/volume1/VIDEO", access: { kind: "admin" } },
    ]);
    expect(resolveVideoRoots([{ key: VR_VIDEO_ROOT_SETTING_KEY, value: "" }])).toEqual([]);
    expect(resolveVideoRoots([])).toEqual([]);
  });

  it("adds the Video Library's folders behind the module grant, skipping blank ones", () => {
    const access = { kind: "module", slug: "video-library" };
    expect(resolveVideoRoots([], { libraryFolder: " //NAS/VIDEO ", intakeFolder: "//NAS/INTAKE" })).toEqual([
      { id: "video-library", path: "//NAS/VIDEO", access },
      { id: "video-intake", path: "//NAS/INTAKE", access },
    ]);
    expect(resolveVideoRoots([], { libraryFolder: "", intakeFolder: "  " })).toEqual([]);
  });
});

describe("locateVideo", () => {
  it("finds the root holding a full path, and the path inside it", () => {
    expect(locateVideo("/volume1/MEDIA/VIDEO/Trips/a.mp4", [admin])).toEqual({ root: admin, relative: "Trips/a.mp4" });
    // Windows separators and a UNC root, matched case-insensitively.
    expect(locateVideo("\\\\nas_ds223\\media\\Films\\b.mp4", [library])).toEqual({ root: library, relative: "Films/b.mp4" });
  });

  it("picks the innermost root when roots nest", () => {
    expect(locateVideo("/volume1/MEDIA/VIDEO/VR/c.mp4", [admin, nested])?.root.id).toBe("nested");
  });

  it("refuses paths outside every root, the root itself, and escapes", () => {
    for (const path of [
      "/etc/passwd",
      "/volume1/MEDIA/VIDEOS/a.mp4", // a sibling that shares the prefix
      "/volume1/MEDIA/VIDEO",
      "/volume1/MEDIA/VIDEO/",
      "/volume1/MEDIA/VIDEO/../secret.mp4",
      "/volume1/MEDIA/VIDEO/Trips/../../../etc/x.mp4",
      "/volume1/MEDIA/VIDEO/a\0.mp4",
    ]) {
      expect(locateVideo(path, [admin])).toBeUndefined();
    }
    expect(locateVideo("/volume1/MEDIA/VIDEO/a.mp4", [])).toBeUndefined();
  });
});

describe("joinVideoPath", () => {
  it("joins a root and an inside path back into what locateVideo accepts", () => {
    const full = joinVideoPath("/volume1/MEDIA/VIDEO/", "Trips/a.mp4");
    expect(full).toBe("/volume1/MEDIA/VIDEO/Trips/a.mp4");
    expect(locateVideo(full, [admin])?.relative).toBe("Trips/a.mp4");
    expect(joinVideoPath("//NAS/share", "")).toBe("//NAS/share");
  });
});
