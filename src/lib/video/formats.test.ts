import { describe, expect, it } from "vitest";
import { VIDEO_MODES, guessVrFormatFromName, isVrMode, videoModeLabel } from "./formats";

describe("VIDEO_MODES", () => {
  it("offers flat first, then every VR layout, with unique ids", () => {
    const ids = VIDEO_MODES.map((mode) => mode.id);
    expect(ids[0]).toBe("flat");
    expect(new Set(ids).size).toBe(ids.length);
    expect(isVrMode("flat")).toBe(false);
    expect(isVrMode("sbs-180")).toBe(true);
    expect(isVrMode("nonsense")).toBe(false);
  });

  it("labels flat and VR modes, and an unknown id as the VR default", () => {
    expect(videoModeLabel("flat")).toBe("Flat (regular video)");
    expect(videoModeLabel("tb-360")).toBe("360° top-bottom (stereo)");
    expect(videoModeLabel("nonsense")).toBe("180° side-by-side (stereo)");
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
