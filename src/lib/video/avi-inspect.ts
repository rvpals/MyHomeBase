// The length of an AVI file, read from its header (2026-12-07, so AVIs can be catalogued
// even though no browser plays them).
//
// AVI is RIFF: chunks of [four-char id][little-endian u32 size][data], padded to an even
// length, with LIST chunks holding more chunks. The length lives at the very front:
//
//   RIFF 'AVI '
//     LIST 'hdrl'
//       avih            dwMicroSecPerFrame (offset 0), dwTotalFrames (offset 16)
//       LIST 'strl' …   one per stream
//       LIST 'odml'     (OpenDML, files over 1 GB)
//         dmlh          dwTotalFrames (offset 0): the whole file's, where `avih` counts
//                       only the first RIFF section
//
// Only the `hdrl` list is read. Never throws: a file it can't read is a result with
// `problems`, and filing then goes ahead with the length unknown, as for other formats.

import type { ByteReader } from "./mp4-inspect";

export interface AviFacts {
  fileSize: number;
  durationSeconds?: number;
  /** What stopped the read short, in words. Empty when the length was found. */
  problems: string[];
}

/** The most of `hdrl` this will read. Real ones are a few KB; an OpenDML index can add more. */
const MAX_HEADER_LIST_BYTES = 1_000_000;

const fourcc = (bytes: Uint8Array, offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
const u32 = (bytes: Uint8Array, offset: number) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, true);

/** The chunks directly inside `bytes`, as [id, data, listType?] (listType for a LIST). */
function* chunksOf(bytes: Uint8Array): Generator<{ id: string; data: Uint8Array; listType?: string }> {
  let offset = 0;
  while (offset + 8 <= bytes.length) {
    const id = fourcc(bytes, offset);
    const size = u32(bytes, offset + 4);
    const start = offset + 8;
    if (start + size > bytes.length) return;
    if (id === "LIST" && size >= 4) {
      yield { id, listType: fourcc(bytes, start), data: bytes.subarray(start + 4, start + size) };
    } else {
      yield { id, data: bytes.subarray(start, start + size) };
    }
    offset = start + size + (size % 2);
  }
}

/** Reads an AVI's length from its header. Never throws. */
export async function inspectAvi(read: ByteReader, fileSize: number): Promise<AviFacts> {
  const facts: AviFacts = { fileSize, problems: [] };
  try {
    const head = await read(0, Math.min(24, fileSize));
    if (head.length < 24 || fourcc(head, 0) !== "RIFF" || fourcc(head, 8) !== "AVI ") {
      facts.problems.push("This is not an AVI file: it has no RIFF 'AVI ' header.");
      return facts;
    }
    if (fourcc(head, 12) !== "LIST" || fourcc(head, 20) !== "hdrl") {
      facts.problems.push("The AVI header list (hdrl) is not where it should be.");
      return facts;
    }
    const listSize = u32(head, 16);
    if (listSize < 4 || listSize > MAX_HEADER_LIST_BYTES) {
      facts.problems.push("The AVI header list is too large to read.");
      return facts;
    }
    // The list's data after its 'hdrl' type: the header chunks themselves.
    const headerList = await read(24, listSize - 4);

    let microsecondsPerFrame: number | undefined;
    let frames: number | undefined;
    let openDmlFrames: number | undefined;
    for (const chunk of chunksOf(headerList)) {
      if (chunk.id === "avih" && chunk.data.length >= 20) {
        microsecondsPerFrame = u32(chunk.data, 0);
        frames = u32(chunk.data, 16);
      }
      if (chunk.id === "LIST" && chunk.listType === "odml") {
        for (const inner of chunksOf(chunk.data)) {
          if (inner.id === "dmlh" && inner.data.length >= 4) openDmlFrames = u32(inner.data, 0);
        }
      }
    }

    const totalFrames = Math.max(frames ?? 0, openDmlFrames ?? 0);
    if (microsecondsPerFrame === undefined || microsecondsPerFrame === 0 || totalFrames === 0) {
      facts.problems.push("The AVI header doesn't record its frame rate and frame count.");
      return facts;
    }
    facts.durationSeconds = (totalFrames * microsecondsPerFrame) / 1_000_000;
  } catch (error) {
    facts.problems.push(`The file could not be read: ${error instanceof Error ? error.message : String(error)}`);
  }
  return facts;
}
