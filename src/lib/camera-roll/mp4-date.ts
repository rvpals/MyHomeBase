// The creation time inside an MP4 / MOV file.
//
// Phone and camera videos copied to the NAS often lose their real last-modified time
// (the copy stamps a new one), but an ISO base-media file records when it was made in
// the `mvhd` box inside `moov`. Reading it means walking the top-level boxes by their
// headers — 8 or 16 bytes each — and skipping the payloads, so a 2 GB video costs a
// handful of tiny reads, not a download. `moov` is often at the END of a camera file
// (written once recording stops), which is why this seeks rather than reading a prefix.
//
//   [size:u32][type:4cc][largesize:u64 if size == 1] payload…
//   moov → mvhd: [version:u8][flags:3] then creation_time — u32 (v0) or u64 (v1),
//   seconds since 1904-01-01 UTC.
//
// The parsing is pure (bytes in, numbers out); the walk takes a `read` callback, so
// the tests run on hand-built buffers and the file store supplies real ranged reads.

/** Seconds between 1904-01-01 (the MP4 epoch) and 1970-01-01. */
const MP4_EPOCH_OFFSET_SECONDS = 2_082_844_800;

/** A walk that hasn't found `moov` after this many boxes is not a file worth reading. */
const MAX_BOXES = 64;

export type RangeReader = (offset: number, length: number) => Promise<Uint8Array>;

export interface BoxHeader {
  type: string;
  /** Header plus payload, in bytes. */
  size: number;
  headerSize: number;
}

/** A box header at the start of `bytes`, or `undefined` when there isn't a usable one. */
export function parseBoxHeader(bytes: Uint8Array, fileRemaining: number): BoxHeader | undefined {
  if (bytes.length < 8) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size32 = view.getUint32(0);
  const type = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  if (size32 === 1) {
    if (bytes.length < 16) return undefined;
    const size = Number(view.getBigUint64(8));
    return size < 16 ? undefined : { type, size, headerSize: 16 };
  }
  if (size32 === 0) return { type, size: fileRemaining, headerSize: 8 }; // to end of file
  return size32 < 8 ? undefined : { type, size: size32, headerSize: 8 };
}

/**
 * The creation instant in an `mvhd` payload (the bytes after its header).
 * `undefined` for a zero time — "not set", which many encoders write.
 */
export function parseMvhdCreation(payload: Uint8Array): Date | undefined {
  if (payload.length < 8) return undefined;
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const version = payload[0];
  let seconds: number;
  if (version === 1) {
    if (payload.length < 12) return undefined;
    seconds = Number(view.getBigUint64(4));
  } else {
    seconds = view.getUint32(4);
  }
  if (seconds === 0) return undefined;
  const unixSeconds = seconds - MP4_EPOCH_OFFSET_SECONDS;
  // Before 1990 is a clock that was never set, not a real recording.
  if (unixSeconds < 631_152_000) return undefined;
  return new Date(unixSeconds * 1000);
}

/** Finds a box of `type` among the boxes in [start, end). */
async function findBox(
  read: RangeReader,
  start: number,
  end: number,
  type: string,
): Promise<{ offset: number; header: BoxHeader } | undefined> {
  let offset = start;
  for (let count = 0; count < MAX_BOXES && offset + 8 <= end; count += 1) {
    const header = parseBoxHeader(await read(offset, 16), end - offset);
    if (header === undefined) return undefined;
    if (header.type === type) return { offset, header };
    offset += header.size;
  }
  return undefined;
}

/**
 * The recording's creation time, or `undefined` when the file has none or isn't an
 * ISO base-media file at all. Never throws for a malformed file; a failed READ does.
 */
export async function readMp4CreationTime(
  read: RangeReader,
  fileSize: number,
): Promise<Date | undefined> {
  const moov = await findBox(read, 0, fileSize, "moov");
  if (moov === undefined) return undefined;
  const moovEnd = Math.min(fileSize, moov.offset + moov.header.size);
  const mvhd = await findBox(read, moov.offset + moov.header.headerSize, moovEnd, "mvhd");
  if (mvhd === undefined) return undefined;
  const payload = await read(mvhd.offset + mvhd.header.headerSize, 12);
  return parseMvhdCreation(payload);
}
