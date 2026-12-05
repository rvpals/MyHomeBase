// Reads what a browser needs to know about an .mp4 BEFORE it tries to play it: the
// video codec string, the frame size and rate, whether the file is stream-optimised,
// and any spherical (VR) metadata the camera or encoder wrote.
//
// Why bother, when a <video> element would find out by itself: an 8K HEVC file that a
// phone cannot decode fails as a black sphere with no reason given. With the exact
// codec string (`hvc1.2.4.L183.B0`) and size, the card can ask the browser's own
// `mediaCapabilities.decodingInfo` whether THIS file will play here, and say so.
//
// Pure: it takes a byte reader, never a path, so it is unit-tested with hand-built
// boxes. It reads only box headers plus the `moov` box (the index, typically a few
// hundred KB to a few MB) -- never the media data, which is gigabytes for a VR file.

/** Reads `length` bytes from `start`. Shorter at end of file. */
export type ByteReader = (start: number, length: number) => Promise<Uint8Array>;

export type StereoLayout = "mono" | "top-bottom" | "side-by-side";

export interface Mp4VideoTrack {
  /** The sample entry's four-character code: `avc1`, `hvc1`, `hev1`, `av01`, `vp09`... */
  fourcc: string;
  /** The RFC 6381 codec string for `canPlayType` / `decodingInfo`, when derivable. */
  codecString?: string;
  width: number;
  height: number;
  frameCount?: number;
  frameRate?: number;
  /** From `st3d` (Google Spherical Video V2), when present. */
  stereo?: StereoLayout;
  /** Horizontal field of view from `sv3d`'s `equi` bounds, when present. */
  fieldOfView?: 180 | 360;
  /** `equirectangular`, `cubemap`, `mesh` -- from `sv3d`'s `proj`, when present. */
  projection?: string;
}

export interface Mp4Facts {
  fileSize: number;
  majorBrand?: string;
  /** `moov` before `mdat`: playback can start without reading the end of the file. */
  isFastStart?: boolean;
  durationSeconds?: number;
  bitrateMbps?: number;
  video?: Mp4VideoTrack;
  /** The first audio track's four-character code (`mp4a`, `Opus`...), when present. */
  audioFourcc?: string;
  /**
   * Set when the last top-level box claims more bytes than the file holds -- an
   * interrupted copy or download, or a recording not closed cleanly. NOT a problem when
   * that box is media data (`mdat`): the index is intact, so the video plays and only
   * its tail is missing. A cut-off `moov` is reported in `problems` as well.
   */
  truncation?: Mp4Truncation;
  /** Things wrong with the file that stop it playing, in plain words. Empty when it parsed cleanly. */
  problems: string[];
}

export interface Mp4Truncation {
  /** The box that runs past the end, e.g. `mdat`. */
  boxType: string;
  /** How long that box says it is, header included. */
  claimedBytes: number;
  /** How much of it is not in the file. */
  missingBytes: number;
}

/** A moov box bigger than this is refused rather than read into memory. */
export const MAX_MOOV_BYTES = 64 * 1024 * 1024;
/** A file with more top-level boxes than this is not a sane mp4. */
const MAX_TOP_LEVEL_BOXES = 10_000;
/** The visual sample entry's fixed fields before its child boxes begin. */
const VISUAL_SAMPLE_ENTRY_FIXED_BYTES = 78;

interface BoxRef {
  type: string;
  /** Where the box's content starts (after its header). */
  start: number;
  /** Exclusive end of the box. */
  end: number;
}

/**
 * Inspects one .mp4. Never throws: a malformed file is a result with `problems`, because
 * "this file is broken" is exactly what the card exists to report.
 */
export async function inspectMp4(read: ByteReader, fileSize: number): Promise<Mp4Facts> {
  const facts: Mp4Facts = { fileSize, problems: [] };
  try {
    await walkTopLevel(read, fileSize, facts);
  } catch (error) {
    facts.problems.push(`Could not read the file: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (facts.durationSeconds !== undefined && facts.durationSeconds > 0) {
    facts.bitrateMbps = round((fileSize * 8) / facts.durationSeconds / 1_000_000, 1);
  }
  return facts;
}

async function walkTopLevel(read: ByteReader, fileSize: number, facts: Mp4Facts): Promise<void> {
  let offset = 0;
  let moovAt: number | undefined;
  let mdatAt: number | undefined;
  let last: { type: string; size: number } | undefined;

  for (let count = 0; offset < fileSize && count < MAX_TOP_LEVEL_BOXES; count += 1) {
    const header = await read(offset, 16);
    if (header.length < 8) break;
    const view = viewOf(header);
    let size = view.getUint32(0);
    const type = fourccAt(header, 4);
    let headerBytes = 8;
    if (size === 1) {
      if (header.length < 16) break;
      size = Number(view.getBigUint64(8));
      headerBytes = 16;
    } else if (size === 0) {
      size = fileSize - offset;
    }
    if (size < headerBytes) {
      facts.problems.push(`Box "${printable(type)}" at byte ${offset} has an impossible size (${size}).`);
      return;
    }

    if (type === "ftyp") {
      const ftyp = await read(offset + headerBytes, 4);
      if (ftyp.length === 4) facts.majorBrand = fourccAt(ftyp, 0);
    } else if (type === "mdat") {
      mdatAt ??= offset;
    } else if (type === "moov") {
      moovAt = offset;
      if (size > MAX_MOOV_BYTES) {
        facts.problems.push(`The index (moov) is ${Math.round(size / 1024 / 1024)} MB; too large to inspect.`);
      } else {
        const moov = await read(offset, size);
        parseMoov(moov, { type, start: headerBytes, end: moov.length }, facts);
      }
    }
    last = { type, size };
    offset += size;
  }

  if (offset > fileSize && last !== undefined) {
    facts.truncation = { boxType: printable(last.type), claimedBytes: last.size, missingBytes: offset - fileSize };
    if (last.type === "moov") facts.problems.push("The index (moov) is cut off at the end of the file, so it can't be read whole.");
  }

  if (moovAt === undefined) {
    facts.problems.push("No moov box: this is not a playable mp4 (or it was cut off mid-recording).");
    return;
  }
  if (mdatAt !== undefined) facts.isFastStart = moovAt < mdatAt;
}

function parseMoov(buf: Uint8Array, moov: BoxRef, facts: Mp4Facts): void {
  for (const child of childrenOf(buf, moov)) {
    if (child.type === "mvhd") {
      const time = readTimeFields(buf, child);
      if (time !== undefined && time.timescale > 0) {
        facts.durationSeconds = round(time.duration / time.timescale, 2);
      }
    } else if (child.type === "trak") {
      parseTrak(buf, child, facts);
    }
  }
}

function parseTrak(buf: Uint8Array, trak: BoxRef, facts: Mp4Facts): void {
  const mdia = findChild(buf, trak, "mdia");
  if (mdia === undefined) return;
  const hdlr = findChild(buf, mdia, "hdlr");
  const handler = hdlr === undefined ? "" : fourccAt(buf, hdlr.start + 8);
  const stbl = findPath(buf, mdia, ["minf", "stbl"]);
  const stsd = stbl === undefined ? undefined : findChild(buf, stbl, "stsd");
  if (stsd === undefined) return;
  // stsd: version/flags (4), entry_count (4), then the first sample entry box.
  const entries = childrenOf(buf, { type: "stsd", start: stsd.start + 8, end: stsd.end });
  const entry = entries[0];
  if (entry === undefined) return;

  if (handler === "soun") {
    facts.audioFourcc ??= entry.type;
    return;
  }
  if (handler !== "vide" || facts.video !== undefined) return;

  const view = viewOf(buf);
  const video: Mp4VideoTrack = {
    fourcc: entry.type,
    width: view.getUint16(entry.start + 24),
    height: view.getUint16(entry.start + 26),
  };

  const boxes = childrenOf(buf, {
    type: entry.type,
    start: entry.start + VISUAL_SAMPLE_ENTRY_FIXED_BYTES,
    end: entry.end,
  });
  for (const box of boxes) {
    const codec = codecStringFrom(buf, entry.type, box);
    if (codec !== undefined) video.codecString = codec;
    if (box.type === "st3d") video.stereo = stereoFrom(buf[box.start + 4]);
    if (box.type === "sv3d") readSphericalProjection(buf, box, video);
  }

  const stsz = stbl === undefined ? undefined : findChild(buf, stbl, "stsz");
  if (stsz !== undefined && stsz.start + 12 <= stsz.end) {
    video.frameCount = view.getUint32(stsz.start + 8);
  }
  const mdhd = findChild(buf, mdia, "mdhd");
  const time = mdhd === undefined ? undefined : readTimeFields(buf, mdhd);
  if (video.frameCount !== undefined && time !== undefined && time.timescale > 0 && time.duration > 0) {
    video.frameRate = round(video.frameCount / (time.duration / time.timescale), 2);
  }
  facts.video = video;
}

/** RFC 6381 codec strings, as `canPlayType` and `decodingInfo` expect them. */
function codecStringFrom(buf: Uint8Array, fourcc: string, box: BoxRef): string | undefined {
  const c = box.start;
  if (box.type === "avcC" && box.end - c >= 4) {
    return `${fourcc}.${hex2(buf[c + 1])}${hex2(buf[c + 2])}${hex2(buf[c + 3])}`;
  }
  if (box.type === "hvcC" && box.end - c >= 13) {
    const view = viewOf(buf);
    const byte1 = buf[c + 1];
    const space = ["", "A", "B", "C"][byte1 >> 6];
    const tier = (byte1 >> 5) & 1 ? "H" : "L";
    const profile = byte1 & 0x1f;
    const compat = reverseBits32(view.getUint32(c + 2)).toString(16).toUpperCase();
    const level = buf[c + 12];
    const constraints = Array.from(buf.subarray(c + 6, c + 12));
    while (constraints.length > 0 && constraints[constraints.length - 1] === 0) constraints.pop();
    const tail = constraints.map((byte) => `.${byte.toString(16).toUpperCase()}`).join("");
    return `${fourcc}.${space}${profile}.${compat}.${tier}${level}${tail}`;
  }
  if (box.type === "av1C" && box.end - c >= 3) {
    const profile = buf[c + 1] >> 5;
    const level = buf[c + 1] & 0x1f;
    const tier = buf[c + 2] >> 7 ? "H" : "M";
    const highBitDepth = (buf[c + 2] >> 6) & 1;
    const twelveBit = (buf[c + 2] >> 5) & 1;
    const bitDepth = highBitDepth ? (twelveBit ? 12 : 10) : 8;
    return `av01.${profile}.${pad2(level)}${tier}.${pad2(bitDepth)}`;
  }
  if (box.type === "vpcC" && box.end - c >= 7) {
    // Full box: version/flags (4), profile, level, bitDepth(4 bits)|...
    return `${fourcc}.${pad2(buf[c + 4])}.${pad2(buf[c + 5])}.${pad2(buf[c + 6] >> 4)}`;
  }
  return undefined;
}

function stereoFrom(mode: number | undefined): StereoLayout | undefined {
  if (mode === 0) return "mono";
  if (mode === 1) return "top-bottom";
  if (mode === 2) return "side-by-side";
  return undefined;
}

/** `sv3d` -> `proj` -> `equi` | `cbmp` | `mshp`. Equirect bounds give the field of view. */
function readSphericalProjection(buf: Uint8Array, sv3d: BoxRef, video: Mp4VideoTrack): void {
  const proj = findChild(buf, sv3d, "proj");
  if (proj === undefined) return;
  for (const box of childrenOf(buf, proj)) {
    if (box.type === "equi") {
      video.projection = "equirectangular";
      if (box.start + 20 <= box.end) {
        const view = viewOf(buf);
        // Full box (4), then top, bottom, left, right as 0.32 fixed-point fractions cut off.
        const left = view.getUint32(box.start + 12) / 2 ** 32;
        const right = view.getUint32(box.start + 16) / 2 ** 32;
        video.fieldOfView = 1 - left - right < 0.75 ? 180 : 360;
      }
    } else if (box.type === "cbmp") {
      video.projection = "cubemap";
    } else if (box.type === "mshp") {
      video.projection = "mesh";
    }
  }
}

/** mvhd / mdhd: version 0 has 32-bit times, version 1 has 64-bit. */
function readTimeFields(buf: Uint8Array, box: BoxRef): { timescale: number; duration: number } | undefined {
  const view = viewOf(buf);
  const version = buf[box.start];
  if (version === 1) {
    if (box.start + 32 > box.end) return undefined;
    return { timescale: view.getUint32(box.start + 20), duration: Number(view.getBigUint64(box.start + 24)) };
  }
  if (box.start + 20 > box.end) return undefined;
  return { timescale: view.getUint32(box.start + 12), duration: view.getUint32(box.start + 16) };
}

function childrenOf(buf: Uint8Array, parent: BoxRef): BoxRef[] {
  const view = viewOf(buf);
  const boxes: BoxRef[] = [];
  let offset = parent.start;
  while (offset + 8 <= parent.end) {
    let size = view.getUint32(offset);
    const type = fourccAt(buf, offset + 4);
    let headerBytes = 8;
    if (size === 1) {
      if (offset + 16 > parent.end) break;
      size = Number(view.getBigUint64(offset + 8));
      headerBytes = 16;
    } else if (size === 0) {
      size = parent.end - offset;
    }
    if (size < headerBytes || offset + size > parent.end) break;
    boxes.push({ type, start: offset + headerBytes, end: offset + size });
    offset += size;
  }
  return boxes;
}

function findChild(buf: Uint8Array, parent: BoxRef, type: string): BoxRef | undefined {
  return childrenOf(buf, parent).find((box) => box.type === type);
}

function findPath(buf: Uint8Array, parent: BoxRef, path: string[]): BoxRef | undefined {
  let current: BoxRef | undefined = parent;
  for (const type of path) {
    if (current === undefined) return undefined;
    current = findChild(buf, current, type);
  }
  return current;
}

function viewOf(buf: Uint8Array): DataView {
  return new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
}

function fourccAt(buf: Uint8Array, offset: number): string {
  return String.fromCharCode(buf[offset] ?? 0, buf[offset + 1] ?? 0, buf[offset + 2] ?? 0, buf[offset + 3] ?? 0);
}

function printable(type: string): string {
  return type.replace(/[^\x20-\x7e]/g, "?");
}

function reverseBits32(value: number): number {
  let result = 0;
  for (let bit = 0; bit < 32; bit += 1) {
    result = (result << 1) | ((value >>> bit) & 1);
  }
  return result >>> 0;
}

function hex2(value: number | undefined): string {
  return (value ?? 0).toString(16).toUpperCase().padStart(2, "0");
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}
