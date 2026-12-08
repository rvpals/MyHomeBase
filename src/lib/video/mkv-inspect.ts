// The length of a Matroska (.mkv) or WebM (.webm) file, read from its header (V19).
//
// Both are EBML: elements of [ID][size][data], where ID and size are variable-length
// integers. The length lives in Segment → Info → Duration (a float, in Timecode Scale
// units, which default to 1 ms). Info sits near the start in practice, after the
// SeekHead, so this reads element headers from the front and stops at the first Cluster
// (the media itself), never reading the picture data. Every read is a small range, so it
// is as cheap over SMB as `inspectMp4`.
//
// Never throws: a file it can't read is a result with `problems`, and filing then goes
// ahead with an unknown length (Min, 2026-12-07), the same as a broken .mp4.

import type { ByteReader } from "./mp4-inspect";

export interface MatroskaFacts {
  fileSize: number;
  /** `matroska` or `webm`, from the EBML header. */
  docType?: string;
  durationSeconds?: number;
  /** What stopped the read short, in words. Empty when the length was found. */
  problems: string[];
}

const ID_EBML = 0x1a45dfa3;
const ID_DOC_TYPE = 0x4282;
const ID_SEGMENT = 0x18538067;
const ID_INFO = 0x1549a966;
const ID_TIMECODE_SCALE = 0x2ad7b1;
const ID_DURATION = 0x4489;
const ID_CLUSTER = 0x1f43b675;

/** The most element headers walked at Segment level before giving up. */
const MAX_SEGMENT_CHILDREN = 4096;
/** An Info bigger than this is not one this reader will trust. */
const MAX_INFO_BYTES = 1_000_000;

interface Vint {
  value: number;
  length: number;
  /** A size of all ones: "unknown", used for live streams and still-growing files. */
  isUnknown: boolean;
}

/**
 * One EBML variable-length integer at `offset`. IDs keep their length marker (that is how
 * IDs are written down: 0x1A45DFA3); sizes drop it.
 */
export function readVint(bytes: Uint8Array, offset: number, keepMarker: boolean): Vint | undefined {
  const first = bytes[offset];
  if (first === undefined || first === 0) return undefined;
  let length = 1;
  let mask = 0x80;
  while ((first & mask) === 0) {
    mask >>= 1;
    length += 1;
  }
  if (offset + length > bytes.length) return undefined;
  let value = keepMarker ? first : first & (mask - 1);
  let allOnes = (first & (mask - 1)) === mask - 1;
  for (let index = 1; index < length; index += 1) {
    const byte = bytes[offset + index];
    value = value * 256 + byte;
    if (byte !== 0xff) allOnes = false;
  }
  return { value, length, isUnknown: !keepMarker && allOnes };
}

interface ElementHeader {
  id: number;
  dataStart: number;
  /** undefined: an unknown size, which runs to the end of its parent. */
  size: number | undefined;
}

async function readHeader(read: ByteReader, position: number, fileSize: number): Promise<ElementHeader | undefined> {
  const available = Math.min(12, fileSize - position);
  if (available <= 0) return undefined;
  const bytes = await read(position, available);
  const id = readVint(bytes, 0, true);
  if (id === undefined) return undefined;
  const size = readVint(bytes, id.length, false);
  if (size === undefined) return undefined;
  return { id: id.value, dataStart: position + id.length + size.length, size: size.isUnknown ? undefined : size.value };
}

/** The children of an element already in memory, as [id, data] pairs. Stops at anything malformed. */
function* childrenOf(bytes: Uint8Array): Generator<[number, Uint8Array]> {
  let offset = 0;
  while (offset < bytes.length) {
    const id = readVint(bytes, offset, true);
    if (id === undefined) return;
    const size = readVint(bytes, offset + id.length, false);
    if (size === undefined || size.isUnknown) return;
    const start = offset + id.length + size.length;
    if (start + size.value > bytes.length) return;
    yield [id.value, bytes.subarray(start, start + size.value)];
    offset = start + size.value;
  }
}

function readUnsigned(data: Uint8Array): number {
  let value = 0;
  for (const byte of data) value = value * 256 + byte;
  return value;
}

function readFloat(data: Uint8Array): number | undefined {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.length === 4) return view.getFloat32(0, false);
  if (data.length === 8) return view.getFloat64(0, false);
  return undefined;
}

/** Reads a Matroska / WebM file's type and length. Never throws. */
export async function inspectMatroska(read: ByteReader, fileSize: number): Promise<MatroskaFacts> {
  const facts: MatroskaFacts = { fileSize, problems: [] };
  try {
    const ebml = await readHeader(read, 0, fileSize);
    if (ebml === undefined || ebml.id !== ID_EBML || ebml.size === undefined) {
      facts.problems.push("This is not a Matroska or WebM file: it has no EBML header.");
      return facts;
    }
    for (const [id, data] of childrenOf(await read(ebml.dataStart, Math.min(ebml.size, 512)))) {
      if (id === ID_DOC_TYPE) facts.docType = new TextDecoder().decode(data).replace(/\0+$/, "");
    }

    const segment = await readHeader(read, ebml.dataStart + ebml.size, fileSize);
    if (segment === undefined || segment.id !== ID_SEGMENT) {
      facts.problems.push("There is no Segment after the EBML header.");
      return facts;
    }
    const end = segment.size === undefined ? fileSize : Math.min(fileSize, segment.dataStart + segment.size);

    let position = segment.dataStart;
    for (let step = 0; position < end && step < MAX_SEGMENT_CHILDREN; step += 1) {
      const child = await readHeader(read, position, fileSize);
      if (child === undefined || child.id === ID_CLUSTER) break;
      if (child.id === ID_INFO) {
        if (child.size === undefined || child.size > MAX_INFO_BYTES) {
          facts.problems.push("The file's Info element is too large or has no size.");
          break;
        }
        let timecodeScale = 1_000_000;
        let duration: number | undefined;
        for (const [id, data] of childrenOf(await read(child.dataStart, child.size))) {
          if (id === ID_TIMECODE_SCALE) timecodeScale = readUnsigned(data) || timecodeScale;
          if (id === ID_DURATION) duration = readFloat(data);
        }
        if (duration !== undefined && Number.isFinite(duration) && duration > 0) {
          facts.durationSeconds = (duration * timecodeScale) / 1e9;
        }
        break;
      }
      // An unknown-size element other than a Cluster can't be stepped over.
      if (child.size === undefined) break;
      position = child.dataStart + child.size;
    }
    if (facts.durationSeconds === undefined && facts.problems.length === 0) {
      // Common for a recording that was never finalised (a browser's MediaRecorder output).
      facts.problems.push("The file doesn't record its length.");
    }
  } catch (error) {
    facts.problems.push(`The file could not be read: ${error instanceof Error ? error.message : String(error)}`);
  }
  return facts;
}
