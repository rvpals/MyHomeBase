import { contentRangeHeader, parseRangeHeader, type ByteRange } from "@/lib/shared/range";
import { isVideoFileName } from "./formats";

// The HTTP Range answer for one video file, over any read-only store.
//
// Range is required, not optional: a multi-GB VR file cannot be fetched whole before it
// plays, seeking needs it, and iOS refuses a video whose server does not answer 206.
// The parsing itself is the music module's, already unit-tested.

/** The two reads streaming needs. The store is built over one root; paths are inside it. */
export interface VideoFileStore {
  statFile(relative: string): Promise<{ bytes: number } | undefined>;
  openRange(relative: string, start: number, end: number): Promise<ReadableStream<Uint8Array>>;
}

export type VideoStream =
  | { kind: "missing" }
  | { kind: "unsatisfiable"; fileSize: number }
  | { kind: "full"; fileSize: number; open: () => Promise<ReadableStream<Uint8Array>> }
  | { kind: "partial"; fileSize: number; range: ByteRange; contentRange: string; open: () => Promise<ReadableStream<Uint8Array>> };

/**
 * What to answer for one request. `relative` must already be inside the store's root
 * (`locateVideo` makes it so). A missing file, or one that is not one of `VIDEO_CONTAINERS`,
 * is `missing`.
 */
export async function resolveVideoStream(
  store: VideoFileStore,
  relative: string,
  rangeHeader: string | null,
): Promise<VideoStream> {
  if (relative === "" || !isVideoFileName(relative)) return { kind: "missing" };
  const stat = await store.statFile(relative);
  if (stat === undefined) return { kind: "missing" };
  const fileSize = stat.bytes;

  const range = parseRangeHeader(rangeHeader, fileSize);
  if (range.kind === "unsatisfiable") return { kind: "unsatisfiable", fileSize };
  if (range.kind === "full") {
    return { kind: "full", fileSize, open: () => store.openRange(relative, 0, Math.max(0, fileSize - 1)) };
  }
  return {
    kind: "partial",
    fileSize,
    range: range.range,
    contentRange: contentRangeHeader(range.range, fileSize),
    open: () => store.openRange(relative, range.range.start, range.range.end),
  };
}

/** The stream route's URL for one file, by its full server path. */
export function videoStreamUrl(fullPath: string): string {
  return `/api/video/stream?file=${encodeURIComponent(fullPath)}`;
}
