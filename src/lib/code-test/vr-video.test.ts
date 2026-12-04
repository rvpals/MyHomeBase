import { describe, expect, it } from "vitest";
import type { Mp4Facts } from "./mp4-inspect";
import {
  VR_VIDEO_NOT_CONFIGURED,
  browseVrVideoFolder,
  formatFromMetadata,
  formatVrVideoReport,
  guessVrFormatFromName,
  judgeVrPlayback,
  resolveVrVideoStream,
  toVrRelativePath,
  type VrBrowserCapabilities,
  type VrVideoFileStore,
} from "./vr-video";

function fakeStore(overrides: Partial<VrVideoFileStore> = {}): VrVideoFileStore & { opened: [string, number, number][] } {
  const opened: [string, number, number][] = [];
  return {
    opened,
    isRootAvailable: async () => true,
    listFolder: async (relative) =>
      relative === "Trips"
        ? { folders: ["Zermatt", "Alps"], files: [{ name: "b_360_TB.mp4", bytes: 2 }, { name: "a.MP4", bytes: 1 }, { name: "notes.txt", bytes: 3 }] }
        : relative === ""
          ? { folders: ["Trips"], files: [] }
          : undefined,
    statFile: async (relative) => (relative === "Trips/a.MP4" ? { bytes: 1000 } : undefined),
    read: async () => new Uint8Array(),
    openRange: async (relative, start, end) => {
      opened.push([relative, start, end]);
      return new ReadableStream();
    },
    ...overrides,
  };
}

describe("toVrRelativePath", () => {
  it("maps the screen form onto the root", () => {
    expect(toVrRelativePath("/")).toBe("");
    expect(toVrRelativePath("")).toBe("");
    expect(toVrRelativePath("/Trips//Alps/")).toBe("Trips/Alps");
    expect(toVrRelativePath("\\Trips\\a.mp4")).toBe("Trips/a.mp4");
  });

  it("refuses anything that would leave the root", () => {
    expect(toVrRelativePath("/../etc/passwd")).toBeUndefined();
    expect(toVrRelativePath("/Trips/../../x.mp4")).toBeUndefined();
    expect(toVrRelativePath("C:/Windows/x.mp4")).toBeUndefined();
    expect(toVrRelativePath("/a\0b.mp4")).toBeUndefined();
  });
});

describe("guessVrFormatFromName", () => {
  it("reads the usual markers, defaulting to 180° side-by-side", () => {
    expect(guessVrFormatFromName("Beach_180_LR.mp4")).toBe("sbs-180");
    expect(guessVrFormatFromName("concert_360_TB.mp4")).toBe("tb-360");
    expect(guessVrFormatFromName("city 360 sbs.mp4")).toBe("sbs-360");
    expect(guessVrFormatFromName("GoPro_360.mp4")).toBe("mono-360");
    expect(guessVrFormatFromName("trip_180_mono.mp4")).toBe("mono-180");
    expect(guessVrFormatFromName("holiday.mp4")).toBe("sbs-180");
    // "1360" is not "360".
    expect(guessVrFormatFromName("IMG_1360.mp4")).toBe("sbs-180");
  });
});

describe("formatFromMetadata", () => {
  it("matches the file's own spherical metadata to a format, or says nothing", () => {
    const base: Mp4Facts = { fileSize: 1, problems: [], video: { fourcc: "avc1", width: 1, height: 1 } };
    expect(formatFromMetadata(base)).toBeUndefined();
    expect(formatFromMetadata({ ...base, video: { ...base.video!, stereo: "top-bottom" } })).toBe("tb-360");
    expect(formatFromMetadata({ ...base, video: { ...base.video!, stereo: "side-by-side", fieldOfView: 180 } })).toBe("sbs-180");
  });
});

describe("browseVrVideoFolder", () => {
  it("lists sub-folders and only .mp4 files, sorted, with screen paths and a parent", async () => {
    const result = await browseVrVideoFolder(fakeStore(), "/Trips");

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.listing).toEqual({ path: "/Trips", parent: "/", folders: ["Alps", "Zermatt"] });
    expect(result.files.map((file) => [file.name, file.path, file.suggestedFormat])).toEqual([
      ["a.MP4", "/Trips/a.MP4", "sbs-180"],
      ["b_360_TB.mp4", "/Trips/b_360_TB.mp4", "tb-360"],
    ]);
  });

  it("has no parent at the root, so the browser cannot climb out", async () => {
    const result = await browseVrVideoFolder(fakeStore(), "/");
    expect(result.ok && result.listing.parent).toBeNull();
  });

  it("fails clearly when unconfigured, outside the root, or unreadable", async () => {
    expect(await browseVrVideoFolder(fakeStore({ isRootAvailable: async () => false }), "/")).toEqual({
      ok: false,
      error: VR_VIDEO_NOT_CONFIGURED,
    });
    expect((await browseVrVideoFolder(fakeStore(), "/../x")).ok).toBe(false);
    expect(await browseVrVideoFolder(fakeStore(), "/Nope")).toEqual({ ok: false, error: "Could not read /Nope." });
  });
});

describe("resolveVrVideoStream", () => {
  it("answers a Range request with a partial stream of exactly that window", async () => {
    const store = fakeStore();
    const stream = await resolveVrVideoStream(store, "/Trips/a.MP4", "bytes=100-199");

    expect(stream.kind).toBe("partial");
    if (stream.kind !== "partial") return;
    expect(stream.contentRange).toBe("bytes 100-199/1000");
    await stream.open();
    expect(store.opened).toEqual([["Trips/a.MP4", 100, 199]]);
  });

  it("serves the whole file without a Range header, and 416s past the end", async () => {
    expect((await resolveVrVideoStream(fakeStore(), "/Trips/a.MP4", null)).kind).toBe("full");
    expect(await resolveVrVideoStream(fakeStore(), "/Trips/a.MP4", "bytes=5000-")).toEqual({ kind: "unsatisfiable", fileSize: 1000 });
  });

  it("is missing for a non-mp4, a traversal, the root itself, or a vanished file", async () => {
    const store = fakeStore();
    for (const path of ["/Trips/notes.txt", "/../secret.mp4", "/", "/Trips/gone.mp4"]) {
      expect(await resolveVrVideoStream(store, path, null)).toEqual({ kind: "missing" });
    }
    expect(store.opened).toEqual([]);
  });
});

describe("judgeVrPlayback", () => {
  const facts8k: Mp4Facts = {
    fileSize: 1,
    problems: [],
    isFastStart: true,
    bitrateMbps: 80,
    video: { fourcc: "hvc1", codecString: "hvc1.2.4.L183.B0", width: 7680, height: 3840 },
  };
  const headset: VrBrowserCapabilities = {
    isSecureContext: true,
    isImmersiveVrSupported: true,
    canPlayType: "probably",
    decoding: { supported: true, smooth: true, powerEfficient: true },
    maxTextureSize: 16384,
  };

  it("passes an 8K HEVC file on a device that decodes it in hardware", () => {
    expect(judgeVrPlayback(facts8k, headset).map((check) => check.status)).toEqual(["pass", "pass", "pass"]);
  });

  it("fails 8K where the decoder or the GPU texture limit says no, and says why", () => {
    const checks = judgeVrPlayback(facts8k, {
      ...headset,
      decoding: { supported: false, smooth: false, powerEfficient: false },
      maxTextureSize: 4096,
    });
    expect(checks.find((check) => check.label === "Decode")).toMatchObject({ status: "fail" });
    expect(checks.find((check) => check.label === "Decode")?.detail).toMatch(/8K/);
    expect(checks.find((check) => check.label === "WebGL")).toMatchObject({ status: "fail" });
  });

  it("explains that H.264 cannot do 8K", () => {
    const checks = judgeVrPlayback(
      { ...facts8k, video: { fourcc: "avc1", codecString: "avc1.640033", width: 7680, height: 3840 } },
      { ...headset, decoding: { supported: false, smooth: false, powerEfficient: false } },
    );
    expect(checks[0].detail).toMatch(/H\.264 hardware decoders stop at 4096/);
  });

  it("warns without HTTPS or a headset, for an index at the end, and for a huge bitrate", () => {
    const checks = judgeVrPlayback(
      { ...facts8k, isFastStart: false, bitrateMbps: 150 },
      { ...headset, isSecureContext: false },
    );
    expect(checks.filter((check) => check.status === "warn").map((check) => check.label)).toEqual(["VR mode", "Streaming", "Bitrate"]);
    expect(judgeVrPlayback(facts8k, { ...headset, isImmersiveVrSupported: false }).find((c) => c.label === "VR mode")?.status).toBe("warn");
  });

  it("fails a file with no video track, or a broken file", () => {
    const checks = judgeVrPlayback({ fileSize: 1, problems: ["No moov box."] }, headset);
    expect(checks.map((check) => [check.label, check.status])).toEqual([
      ["File", "fail"],
      ["Video track", "fail"],
    ]);
  });
});

describe("formatVrVideoReport", () => {
  it("includes the file, the checks, the playback log and the result", () => {
    const text = formatVrVideoReport({
      path: "/Trips/a.mp4",
      formatId: "sbs-180",
      facts: { fileSize: 1024 * 1024, problems: [], video: { fourcc: "avc1", codecString: "avc1.640033", width: 3840, height: 1920 } },
      checks: [{ status: "pass", label: "Decode", detail: "ok" }],
      events: [{ at: 812, status: "info", text: "Playing." }],
      summary: { mode: "headset", timeToFirstFrameMs: 812, framesShown: 200, framesDropped: 4, bufferingCount: 0, watchedSeconds: 7 },
      userAgent: "TestBrowser",
    });
    expect(text).toContain("VR video test: /Trips/a.mp4");
    expect(text).toContain("180° side-by-side");
    expect(text).toContain("Video: avc1.640033 · 3840×1920");
    expect(text).toContain("[PASS] Decode: ok");
    expect(text).toContain("Playing.");
    expect(text).toContain("4 of 200 frames dropped (2.0%)");
  });

  it("says plainly when it never played", () => {
    const text = formatVrVideoReport({
      path: "/x.mp4",
      formatId: "nonsense",
      checks: [],
      events: [],
      summary: { mode: "window", bufferingCount: 0, watchedSeconds: 0 },
      userAgent: "T",
    });
    expect(text).toContain("First frame: never played");
    expect(text).toContain("frame counts unavailable");
  });
});
