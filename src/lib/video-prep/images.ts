// The pictures a prepared folder gets (2026-12-27): the cover as `fanart.jpg`, and up to
// two screenshots as `<ID>_SS_01.jpg`, `<ID>_SS_02.jpg` — always JPEG on disk. A source
// that serves PNG or WebP has it converted here (the Video Library's own sharp adapter,
// loaded lazily); a JPEG is written exactly as downloaded.

import type { DecodedImage } from "@/lib/shared/image-upload";
import { downloadCover, downloadScreenshot, type DownloadedImage, type MetadataHttp } from "@/lib/video-metadata";
import type { CoverFetcher } from "./ports";

/** How many screenshots a folder gets (Min, 2026-12-27). */
export const PREP_SCREENSHOT_COUNT = 2;

/** The most screenshot URLs tried for those two, when some fail. */
export const PREP_SCREENSHOT_TRIES = 6;

/** A converted picture's longest edge: big enough never to shrink a real cover or screenshot. */
const CONVERT_MAX_EDGE = 8192;

/** `DEVR-0333_SS_01.jpg`: the name the Video Library's intake looks for. */
export function screenshotFileName(videoCode: string, index: number): string {
  return `${videoCode}_SS_${String(index).padStart(2, "0")}.jpg`;
}

/** What converts a picture to JPEG: the Video Library's `SharpVideoImageProcessor`. */
export interface JpegConverter {
  shrinkToJpeg(image: DecodedImage, maxEdge: number): Promise<{ data: Buffer }>;
}

async function asJpeg(image: DownloadedImage, converter: JpegConverter): Promise<Uint8Array> {
  if (image.format === "jpeg") return image.bytes;
  const converted = await converter.shrinkToJpeg({ data: Buffer.from(image.bytes), mimeType: `image/${image.format}` }, CONVERT_MAX_EDGE);
  return new Uint8Array(converted.data);
}

/** The real `CoverFetcher`: downloads through the covers' own client, and hands back JPEG. */
export function createImageFetcher(http: MetadataHttp, converter: JpegConverter): CoverFetcher {
  return {
    fetchCover: async (coverUrl) => asJpeg(await downloadCover(http, coverUrl), converter),
    fetchScreenshot: async (url) => asJpeg(await downloadScreenshot(http, url), converter),
  };
}
