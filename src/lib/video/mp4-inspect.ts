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
  /** Which of the file's length fields `durationSeconds` came from. See `resolveDuration`. */
  durationSource?: Mp4DurationSource;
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

/**
 * Where a file's length was found. An mp4 can carry it in several places and recorders
 * fill in different ones, so `resolveDuration` tries them in turn:
 *   - `mvhd`      the movie header: most encoders. Zero in fragmented files.
 *   - `mehd`      the fragmented-movie header (moov/mvex/mehd), when the recorder knew the total.
 *   - `track`     the longest track's own header (mdhd): encoders that leave mvhd at 0.
 *   - `sidx`      the segment index: DASH-style downloads.
 *   - `fragments` the last fragment's start time plus its samples (or every fragment
 *                 summed): fragmented recordings that never wrote a total (OBS, screen recorders).
 */
export type Mp4DurationSource = "mvhd" | "mehd" | "track" | "sidx" | "fragments";

/** A moov box bigger than this is refused rather than read into memory. */
export const MAX_MOOV_BYTES = 64 * 1024 * 1024;
/** Of a moov too big to read whole, this much is read for its headers (mvhd comes first). */
const MOOV_HEAD_BYTES = 1024 * 1024;
/** The end of a file is searched in pieces this big for an index the box walk missed. */
const TAIL_SEARCH_CHUNK_BYTES = 1024 * 1024;
/** A fragment index (moof) or segment index (sidx) bigger than this is not read. */
const MAX_INDEX_BOX_BYTES = 4 * 1024 * 1024;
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

/** A top-level box, by where it sits in the file. */
interface FileBox {
  offset: number;
  size: number;
  headerBytes: number;
}

/** One track's clock, from its moov headers. */
interface TrackTiming {
  timescale: number;
  /** mdhd's duration, when it holds a real value. */
  duration?: number;
}

/** Every length field the walk passes, gathered for `resolveDuration`. */
interface Timing {
  movieTimescale: number;
  /** mvhd's duration, when it holds a real value. */
  movieDuration?: number;
  /** mehd's fragment_duration (movie timescale), when present. */
  fragmentDuration?: number;
  tracks: Map<number, TrackTiming>;
  /** trex default_sample_duration by track id: what a fragment's samples last when they don't say. */
  trexDefaults: Map<number, number>;
  sidx?: FileBox;
  moofs: FileBox[];
  /** The box walk reached the end of the file, so `moofs` is every fragment. */
  walkComplete: boolean;
  fileSize: number;
}

/**
 * Inspects one .mp4. Never throws: a malformed file is a result with `problems`, because
 * "this file is broken" is exactly what the card exists to report.
 */
export async function inspectMp4(read: ByteReader, fileSize: number): Promise<Mp4Facts> {
  const facts: Mp4Facts = { fileSize, problems: [] };
  const timing: Timing = {
    movieTimescale: 0,
    tracks: new Map(),
    trexDefaults: new Map(),
    moofs: [],
    walkComplete: false,
    fileSize,
  };
  try {
    await walkTopLevel(read, fileSize, facts, timing);
  } catch (error) {
    facts.problems.push(`Could not read the file: ${error instanceof Error ? error.message : String(error)}`);
  }
  try {
    await resolveDuration(read, timing, facts);
  } catch {
    // A fallback that trips on a malformed box leaves the length unknown; the walk's
    // own problems already say what is wrong with the file.
  }
  if (facts.durationSeconds !== undefined && facts.durationSeconds > 0) {
    facts.bitrateMbps = round((fileSize * 8) / facts.durationSeconds / 1_000_000, 1);
  }
  return facts;
}

async function walkTopLevel(read: ByteReader, fileSize: number, facts: Mp4Facts, timing: Timing): Promise<void> {
  let offset = 0;
  let moovAt: number | undefined;
  let mdatAt: number | undefined;
  let last: { type: string; size: number } | undefined;
  let walkBroke = false;

  for (let count = 0; offset < fileSize; count += 1) {
    if (count >= MAX_TOP_LEVEL_BOXES) {
      walkBroke = true;
      break;
    }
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
      walkBroke = true;
      break;
    }

    if (type === "ftyp") {
      const ftyp = await read(offset + headerBytes, 4);
      if (ftyp.length === 4) facts.majorBrand = fourccAt(ftyp, 0);
    } else if (type === "mdat") {
      mdatAt ??= offset;
    } else if (type === "moov") {
      moovAt = offset;
      await readMoov(read, { offset, size, headerBytes }, facts, timing);
    } else if (type === "sidx") {
      timing.sidx ??= { offset, size, headerBytes };
    } else if (type === "moof") {
      timing.moofs.push({ offset, size, headerBytes });
    }
    last = { type, size };
    offset += size;
  }

  timing.walkComplete = !walkBroke && offset === fileSize;
  if (offset > fileSize && last !== undefined) {
    walkBroke = true;
    facts.truncation = { boxType: printable(last.type), claimedBytes: last.size, missingBytes: offset - fileSize };
    if (last.type === "moov") facts.problems.push("The index (moov) is cut off at the end of the file, so it can't be read whole.");
  }

  // The walk lost its footing (a wrong box size, often an mdat over 4 GB written with a
  // 32-bit size) before reaching an index at the end. Players recover by searching for
  // it; so does this, so the length and codec can still be read.
  if (moovAt === undefined && walkBroke) {
    const found = await findTrailingMoov(read, fileSize);
    if (found !== undefined) {
      moovAt = found.offset;
      facts.truncation = undefined;
      await readMoov(read, found, facts, timing);
    }
  }

  if (moovAt === undefined) {
    facts.problems.push("No moov box: this is not a playable mp4 (or it was cut off mid-recording).");
    return;
  }
  if (mdatAt !== undefined) facts.isFastStart = moovAt < mdatAt;
}

/** Reads the index. One too big to read whole still gives up its headers, which come first. */
async function readMoov(read: ByteReader, box: FileBox, facts: Mp4Facts, timing: Timing): Promise<void> {
  if (box.size > MAX_MOOV_BYTES) {
    facts.problems.push(`The index (moov) is ${Math.round(box.size / 1024 / 1024)} MB; too large to inspect.`);
    const head = await read(box.offset, MOOV_HEAD_BYTES);
    parseMoov(head, { type: "moov", start: box.headerBytes, end: head.length }, facts, timing);
    return;
  }
  const moov = await read(box.offset, box.size);
  parseMoov(moov, { type: "moov", start: box.headerBytes, end: moov.length }, facts, timing);
}

/**
 * Searches the end of the file, backwards, for a moov box that ends exactly where the
 * file does. Reads at most MAX_MOOV_BYTES, a chunk at a time, and only for a file whose
 * box walk broke.
 */
async function findTrailingMoov(read: ByteReader, fileSize: number): Promise<FileBox | undefined> {
  const floor = Math.max(0, fileSize - MAX_MOOV_BYTES - 8);
  for (let chunkEnd = fileSize; chunkEnd > floor; chunkEnd -= TAIL_SEARCH_CHUNK_BYTES) {
    const chunkStart = Math.max(floor, chunkEnd - TAIL_SEARCH_CHUNK_BYTES);
    // Overlap the next chunk by a header's width, so a box straddling the seam is seen.
    const buf = await read(chunkStart, Math.min(fileSize, chunkEnd + 8) - chunkStart);
    const view = viewOf(buf);
    for (let i = Math.min(buf.length, chunkEnd - chunkStart) - 1; i >= 0; i -= 1) {
      if (i + 8 > buf.length || fourccAt(buf, i + 4) !== "moov") continue;
      const size = view.getUint32(i);
      if (size >= 8 && chunkStart + i + size === fileSize) return { offset: chunkStart + i, size, headerBytes: 8 };
    }
  }
  return undefined;
}

function parseMoov(buf: Uint8Array, moov: BoxRef, facts: Mp4Facts, timing: Timing): void {
  for (const child of childrenOf(buf, moov)) {
    if (child.type === "mvhd") {
      const time = readTimeFields(buf, child);
      if (time !== undefined) {
        timing.movieTimescale = time.timescale;
        timing.movieDuration = knownDuration(time.duration);
      }
    } else if (child.type === "mvex") {
      readMovieExtends(buf, child, timing);
    } else if (child.type === "trak") {
      recordTrackTiming(buf, child, timing);
      parseTrak(buf, child, facts);
    }
  }
}

/** mvex: mehd (the whole fragmented movie's length) and each track's trex defaults. */
function readMovieExtends(buf: Uint8Array, mvex: BoxRef, timing: Timing): void {
  const view = viewOf(buf);
  for (const box of childrenOf(buf, mvex)) {
    if (box.type === "mehd" && box.start + 8 <= box.end) {
      const duration = buf[box.start] === 1 && box.start + 12 <= box.end
        ? Number(view.getBigUint64(box.start + 4))
        : view.getUint32(box.start + 4);
      timing.fragmentDuration = knownDuration(duration);
    } else if (box.type === "trex" && box.start + 16 <= box.end) {
      // version/flags, track_ID, default_sample_description_index, default_sample_duration
      timing.trexDefaults.set(view.getUint32(box.start + 4), view.getUint32(box.start + 12));
    }
  }
}

/** A track's id (tkhd) and clock (mdhd), for the length fallbacks. */
function recordTrackTiming(buf: Uint8Array, trak: BoxRef, timing: Timing): void {
  const tkhd = findChild(buf, trak, "tkhd");
  const mdia = findChild(buf, trak, "mdia");
  const mdhd = mdia === undefined ? undefined : findChild(buf, mdia, "mdhd");
  if (tkhd === undefined || mdhd === undefined) return;
  const idAt = tkhd.start + (buf[tkhd.start] === 1 ? 20 : 12);
  if (idAt + 4 > tkhd.end) return;
  const time = readTimeFields(buf, mdhd);
  if (time === undefined) return;
  timing.tracks.set(viewOf(buf).getUint32(idAt), { timescale: time.timescale, duration: knownDuration(time.duration) });
}

/**
 * The file's length from the first of its length fields that holds one. A fragmented
 * file (one with moof boxes) is asked its fragment fields first: its mvhd covers only the
 * samples in moov, which is often none and sometimes just the first few seconds.
 */
async function resolveDuration(read: ByteReader, timing: Timing, facts: Mp4Facts): Promise<void> {
  const fromMovie = (duration: number | undefined) =>
    duration !== undefined && timing.movieTimescale > 0 ? duration / timing.movieTimescale : undefined;
  const steps: [Mp4DurationSource, () => Promise<number | undefined> | number | undefined][] = [
    ["mvhd", () => fromMovie(timing.movieDuration)],
    ["mehd", () => fromMovie(timing.fragmentDuration)],
    ["track", () => longestTrack(timing)],
    ["sidx", () => sidxDuration(read, timing.sidx)],
    ["fragments", () => fragmentsDuration(read, timing)],
  ];
  const fragmented = timing.moofs.length > 0;
  const order: Mp4DurationSource[] = fragmented
    ? ["mehd", "fragments", "sidx", "mvhd", "track"]
    : ["mvhd", "track", "sidx", "mehd"];
  for (const source of order) {
    const seconds = await steps.find(([name]) => name === source)?.[1]();
    if (seconds !== undefined && Number.isFinite(seconds) && seconds > 0) {
      facts.durationSeconds = round(seconds, 2);
      facts.durationSource = source;
      return;
    }
  }
}

function longestTrack(timing: Timing): number | undefined {
  let longest: number | undefined;
  for (const track of timing.tracks.values()) {
    if (track.duration === undefined || track.timescale <= 0) continue;
    longest = Math.max(longest ?? 0, track.duration / track.timescale);
  }
  return longest;
}

/** sidx: the sum of its references' subsegment durations, over its own timescale. */
async function sidxDuration(read: ByteReader, sidx: FileBox | undefined): Promise<number | undefined> {
  if (sidx === undefined || sidx.size > MAX_INDEX_BOX_BYTES) return undefined;
  const buf = await read(sidx.offset, sidx.size);
  const view = viewOf(buf);
  const start = sidx.headerBytes;
  // version/flags (4), reference_ID (4), timescale (4), earliest + first_offset (8 or 16), reserved (2), count (2)
  const version = buf[start];
  const timescale = view.getUint32(start + 8);
  let at = start + 12 + (version === 1 ? 16 : 8) + 2;
  const count = view.getUint16(at);
  at += 2;
  let total = 0;
  for (let i = 0; i < count && at + 12 <= buf.length; i += 1, at += 12) total += view.getUint32(at + 4);
  return timescale > 0 && total > 0 ? total / timescale : undefined;
}

/** One fragment's samples, by track: its decode start time (tfdt), when given, and their total length. */
type FragmentSpans = Map<number, { base?: number; samples: number }>;

/**
 * The length of a fragmented movie from its fragments, per track, longest track wins:
 * the last fragment's end (its tfdt plus its samples) less the first's start, plus
 * whatever samples moov itself holds. Two small reads. A file whose fragments carry no
 * tfdt has every fragment read and summed instead.
 *
 * When the box walk stopped short (MAX_TOP_LEVEL_BOXES, a broken size), the last
 * fragment it saw is not the file's last, so the real one is found through the
 * fragment index at the end of the file (mfra); without one, no length is guessed.
 */
async function fragmentsDuration(read: ByteReader, timing: Timing): Promise<number | undefined> {
  const { moofs } = timing;
  if (moofs.length === 0) return undefined;
  const lastMoof = timing.walkComplete ? moofs[moofs.length - 1] : await lastMoofFromMfra(read, timing.fileSize);
  if (lastMoof === undefined) return undefined;
  const first = await fragmentSpans(read, moofs[0], timing);
  const last = lastMoof.offset === moofs[0].offset ? first : await fragmentSpans(read, lastMoof, timing);

  const ticksByTrack = new Map<number, number>();
  let needsSum = false;
  for (const [trackId, end] of last) {
    const start = first.get(trackId);
    if (end.base === undefined || start?.base === undefined) {
      needsSum = true;
      continue;
    }
    ticksByTrack.set(trackId, end.base + end.samples - start.base);
  }
  if (needsSum || ticksByTrack.size === 0) {
    if (!timing.walkComplete) return undefined; // summing needs every fragment
    ticksByTrack.clear();
    for (const moof of moofs) {
      for (const [trackId, span] of await fragmentSpans(read, moof, timing)) {
        ticksByTrack.set(trackId, (ticksByTrack.get(trackId) ?? 0) + span.samples);
      }
    }
  }

  let longest: number | undefined;
  for (const [trackId, ticks] of ticksByTrack) {
    const track = timing.tracks.get(trackId);
    if (track === undefined || track.timescale <= 0) continue;
    const total = ticks + (track.duration ?? 0);
    longest = Math.max(longest ?? 0, total / track.timescale);
  }
  return longest;
}

/**
 * The file's last fragment, from the random-access index (mfra) that fragmenting
 * encoders put at the end: its last 16 bytes are an mfro box giving mfra's size, and
 * mfra's tfra tables list every fragment's offset.
 */
async function lastMoofFromMfra(read: ByteReader, fileSize: number): Promise<FileBox | undefined> {
  if (fileSize < 16) return undefined;
  const mfro = await read(fileSize - 16, 16);
  if (mfro.length < 16 || fourccAt(mfro, 4) !== "mfro") return undefined;
  const mfraSize = viewOf(mfro).getUint32(12);
  if (mfraSize < 16 || mfraSize > fileSize || mfraSize > MAX_INDEX_BOX_BYTES) return undefined;
  const buf = await read(fileSize - mfraSize, mfraSize);
  if (fourccAt(buf, 4) !== "mfra") return undefined;
  const view = viewOf(buf);

  let lastOffset: number | undefined;
  for (const tfra of childrenOf(buf, { type: "mfra", start: 8, end: buf.length })) {
    if (tfra.type !== "tfra" || tfra.start + 16 > tfra.end) continue;
    const version = buf[tfra.start];
    const sizes = view.getUint32(tfra.start + 8);
    // traf_number, trun_number and sample_number are each (n + 1) bytes, n in 2 bits.
    const tail = (((sizes >> 4) & 3) + 1) + (((sizes >> 2) & 3) + 1) + ((sizes & 3) + 1);
    const count = view.getUint32(tfra.start + 12);
    const stride = (version === 1 ? 16 : 8) + tail;
    let entry = tfra.start + 16;
    for (let i = 0; i < count && entry + stride <= tfra.end; i += 1, entry += stride) {
      const offset = version === 1 ? Number(view.getBigUint64(entry + 8)) : view.getUint32(entry + 4);
      lastOffset = Math.max(lastOffset ?? 0, offset);
    }
  }
  if (lastOffset === undefined) return undefined;
  const header = await read(lastOffset, 16);
  if (header.length < 8 || fourccAt(header, 4) !== "moof") return undefined;
  const size = viewOf(header).getUint32(0);
  if (size === 1 && header.length >= 16) return { offset: lastOffset, size: Number(viewOf(header).getBigUint64(8)), headerBytes: 16 };
  return size >= 8 ? { offset: lastOffset, size, headerBytes: 8 } : undefined;
}

async function fragmentSpans(read: ByteReader, moof: FileBox, timing: Timing): Promise<FragmentSpans> {
  const spans: FragmentSpans = new Map();
  if (moof.size > MAX_INDEX_BOX_BYTES) return spans;
  const buf = await read(moof.offset, moof.size);
  const view = viewOf(buf);
  for (const traf of childrenOf(buf, { type: "moof", start: moof.headerBytes, end: buf.length })) {
    if (traf.type !== "traf") continue;
    const tfhd = findChild(buf, traf, "tfhd");
    if (tfhd === undefined || tfhd.start + 8 > tfhd.end) continue;
    const tfhdFlags = view.getUint32(tfhd.start) & 0xffffff;
    const trackId = view.getUint32(tfhd.start + 4);
    let at = tfhd.start + 8;
    if (tfhdFlags & 0x01) at += 8; // base_data_offset
    if (tfhdFlags & 0x02) at += 4; // sample_description_index
    const defaultDuration = tfhdFlags & 0x08 && at + 4 <= tfhd.end ? view.getUint32(at) : (timing.trexDefaults.get(trackId) ?? 0);

    const tfdt = findChild(buf, traf, "tfdt");
    let base: number | undefined;
    if (tfdt !== undefined && tfdt.start + 8 <= tfdt.end) {
      base = buf[tfdt.start] === 1 && tfdt.start + 12 <= tfdt.end
        ? Number(view.getBigUint64(tfdt.start + 4))
        : view.getUint32(tfdt.start + 4);
    }

    let samples = 0;
    for (const trun of childrenOf(buf, traf)) {
      if (trun.type !== "trun" || trun.start + 8 > trun.end) continue;
      const flags = view.getUint32(trun.start) & 0xffffff;
      const count = view.getUint32(trun.start + 4);
      if (!(flags & 0x100)) {
        samples += count * defaultDuration;
        continue;
      }
      let entry = trun.start + 8;
      if (flags & 0x01) entry += 4; // data_offset
      if (flags & 0x04) entry += 4; // first_sample_flags
      const stride = [0x100, 0x200, 0x400, 0x800].filter((bit) => flags & bit).length * 4;
      for (let i = 0; i < count && entry + 4 <= trun.end; i += 1, entry += stride) samples += view.getUint32(entry);
    }

    const span = spans.get(trackId) ?? { base, samples: 0 };
    span.samples += samples;
    spans.set(trackId, span);
  }
  return spans;
}

/** A length field's value, or undefined for the "unknown" markers: 0 and all-ones. */
function knownDuration(duration: number): number | undefined {
  if (duration <= 0 || duration === 0xffffffff || duration >= Number.MAX_SAFE_INTEGER) return undefined;
  return duration;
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
