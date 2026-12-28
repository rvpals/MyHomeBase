import { describe, expect, it } from "vitest";
import type { MetadataHttp } from "@/lib/video-metadata";
import { createImageFetcher, screenshotFileName, type JpegConverter } from "./images";

/** `size` bytes that start like the given format. */
function picture(format: "jpeg" | "png", size = 20 * 1024): Uint8Array {
  const bytes = new Uint8Array(size).fill(3);
  bytes.set(format === "jpeg" ? [0xff, 0xd8, 0xff] : [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return bytes;
}

function httpServing(bytes: Uint8Array): MetadataHttp {
  return {
    getText: async () => ({ status: 404, contentType: "", body: "" }),
    getBytes: async () => ({ status: 200, contentType: "image/*", bytes }),
    postForm: async () => ({ status: 404, contentType: "", body: "" }),
  };
}

function recordingConverter() {
  const calls: string[] = [];
  const converter: JpegConverter = {
    async shrinkToJpeg(image) {
      calls.push(image.mimeType);
      return { data: Buffer.from([0xff, 0xd8, 0xff, 7]) };
    },
  };
  return { converter, calls };
}

describe("createImageFetcher", () => {
  it("hands a JPEG back exactly as downloaded", async () => {
    const jpeg = picture("jpeg");
    const { converter, calls } = recordingConverter();
    const fetcher = createImageFetcher(httpServing(jpeg), converter);
    expect(await fetcher.fetchCover("https://example.test/c.jpg")).toBe(jpeg);
    expect(await fetcher.fetchScreenshot("https://example.test/s.jpg")).toBe(jpeg);
    expect(calls).toEqual([]);
  });

  it("converts a PNG to JPEG", async () => {
    const { converter, calls } = recordingConverter();
    const fetcher = createImageFetcher(httpServing(picture("png")), converter);
    expect(Array.from(await fetcher.fetchScreenshot("https://example.test/s.png"))).toEqual([0xff, 0xd8, 0xff, 7]);
    expect(calls).toEqual(["image/png"]);
  });

  it("refuses a page that is not a picture", async () => {
    const { converter } = recordingConverter();
    const fetcher = createImageFetcher(httpServing(new TextEncoder().encode("<html>not a picture</html>")), converter);
    await expect(fetcher.fetchCover("https://example.test/c.jpg")).rejects.toThrow("not a JPEG, PNG or WebP picture");
  });
});

describe("screenshotFileName", () => {
  it("names screenshots the way the Video Library's intake looks for them", () => {
    expect(screenshotFileName("DEVR-0333", 1)).toBe("DEVR-0333_SS_01.jpg");
    expect(screenshotFileName("DEVR-0333", 2)).toBe("DEVR-0333_SS_02.jpg");
  });
});
