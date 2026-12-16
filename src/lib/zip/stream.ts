// A streaming ZIP writer: files go in one chunk at a time and come out the other side
// as they are read, so an archive of a 40 GB folder never sits in memory.
//
// Why a third writer beside `buildZip` and `buildGzippedZip`: both of those take the
// whole input as bytes and return the whole archive as bytes. That is right for a few
// receipts or one database file and wrong for Tools → File Center, which zips whatever
// a reader ticks on the NAS — several videos at once is the ordinary case. Hand-written
// for the reason `zip.ts` gives: this app is deployed by copying a folder to a NAS, and
// every dependency is weight there (Min chose this over `yazl`, 2026-12-15).
//
// What it supports, and why each piece is here:
// - DEFLATE or STORE per entry. The caller chooses; File Center stores what is already
//   compressed (video, JPEG, MP3, zip) because deflating it burns NAS CPU for nothing.
// - Data descriptors (flag bit 3). A file's CRC and compressed size are only known
//   after it has been read, and a stream cannot seek back to patch the local header, so
//   they follow the data instead. Every mainstream extractor reads this.
// - ZIP64, but only where it is needed: an entry whose size could pass 4 GiB, an entry
//   that starts past the 4 GiB mark, or an archive whose directory does. An archive of
//   ordinary files is written exactly as a plain ZIP, which older extractors prefer.
// - Folder entries (`name/`), so an empty folder survives the round trip.
// - UTF-8 names (flag bit 11) and real modification times.
//
// Server-only: imports `node:zlib` and `node:events`. Never import it from a client
// component.

import { once } from "node:events";
import type { Writable } from "node:stream";
import * as zlib from "node:zlib";
import { assertSafeName, crc32 } from "./zip";

/** Where the archive's bytes go. Resolving the promise is the writer's backpressure. */
export interface ZipSink {
  write(chunk: Uint8Array): Promise<void>;
}

/**
 * A sink over a Node `Writable` that waits for `drain` when the stream's buffer is full.
 *
 * It listens for `error` itself: a stream that errors with no listener throws on the
 * process, which would take the whole server down over one full disk. The error is
 * kept and thrown from the next `write` instead.
 */
export function writableSink(target: Writable): ZipSink {
  let failure: unknown;
  target.on("error", (error) => {
    failure ??= error;
  });
  return {
    async write(chunk) {
      if (failure !== undefined) throw failure;
      if (!target.write(chunk)) await once(target, "drain");
      if (failure !== undefined) throw failure;
    },
  };
}

export interface ZipFileOptions {
  /** Stamped on the entry; extractors restore it. */
  modifiedAt: Date;
  /** Deflate this entry (`true`) or store it as it is (`false`). */
  compress: boolean;
  /**
   * The file's size, when known. Decides whether the entry is written as ZIP64: an
   * unknown size is assumed to be big, which costs 20 bytes and is always correct.
   */
  sizeHint?: number;
  /** Stops the write between chunks. The archive is then unusable; delete it. */
  signal?: AbortSignal;
  /** Called with each chunk's length as it is read, for a progress bar. */
  onBytes?: (bytes: number) => void;
}

const LOCAL_FILE_HEADER = 0x04034b50;
const DATA_DESCRIPTOR = 0x08074b50;
const CENTRAL_DIRECTORY_HEADER = 0x02014b50;
const ZIP64_END_OF_CENTRAL_DIRECTORY = 0x06064b50;
const ZIP64_END_LOCATOR = 0x07064b50;
const END_OF_CENTRAL_DIRECTORY = 0x06054b50;

const ZIP64_EXTRA_TAG = 0x0001;
const MAX_UINT16 = 0xffff;
const MAX_UINT32 = 0xffffffff;

/** 2.0 reads deflate; 4.5 is the first version that knows ZIP64. */
const VERSION_DEFAULT = 20;
const VERSION_ZIP64 = 45;

const METHOD_STORE = 0;
const METHOD_DEFLATE = 8;

const FLAG_DATA_DESCRIPTOR = 0x0008;
const FLAG_UTF8_NAMES = 0x0800;

/** MS-DOS "directory" attribute, so extractors make a folder rather than an empty file. */
const DOS_DIRECTORY_ATTRIBUTE = 0x10;

/**
 * Below this many bytes an entry is written without ZIP64. The margin is for deflate:
 * incompressible input grows by a few bytes per 16 KiB block (about 0.03%), so a file
 * just under 4 GiB could come out just over it. 16 MiB clears that with room to spare.
 */
const ZIP64_ENTRY_THRESHOLD = MAX_UINT32 - 16 * 1024 * 1024;

/** What the central directory needs to remember about one entry. */
interface WrittenEntry {
  name: Buffer;
  method: number;
  flags: number;
  crc: number;
  compressedSize: number;
  uncompressedSize: number;
  offset: number;
  dosTime: number;
  dosDate: number;
  isFolder: boolean;
  /** The entry's sizes were written as ZIP64 (local header and data descriptor). */
  zip64Sizes: boolean;
}

/**
 * zlib's native CRC-32 where the running Node has one (22.2 and later), else ours.
 *
 * Feature-detected rather than assumed because the NAS's Node version is not this
 * machine's. The JavaScript table loop is correct but several times slower, and a CRC
 * runs over every byte of every file zipped.
 */
const nativeCrc32 = (zlib as unknown as { crc32?: (data: Uint8Array, value?: number) => number }).crc32;
function updateCrc(data: Uint8Array, previous: number): number {
  return nativeCrc32 ? nativeCrc32(data, previous) >>> 0 : crc32(data, previous);
}

/** A date as the two 16-bit MS-DOS fields. Dates before 1980 clamp to the DOS epoch. */
export function toDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  if (Number.isNaN(date.getTime()) || date.getFullYear() < 1980) {
    return { dosTime: 0, dosDate: (1 << 5) | 1 };
  }
  const year = Math.min(date.getFullYear(), 2107);
  return {
    dosTime: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    dosDate: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

/** A little-endian record builder, sized up front. */
class Record {
  readonly buffer: Buffer;
  private position = 0;

  constructor(size: number) {
    this.buffer = Buffer.alloc(size);
  }

  u16(value: number): this {
    this.position = this.buffer.writeUInt16LE(value, this.position);
    return this;
  }

  u32(value: number): this {
    this.position = this.buffer.writeUInt32LE(value >>> 0, this.position);
    return this;
  }

  u64(value: number): this {
    this.position = this.buffer.writeBigUInt64LE(BigInt(value), this.position);
    return this;
  }

  bytes(data: Uint8Array): this {
    this.buffer.set(data, this.position);
    this.position += data.length;
    return this;
  }

  /** Throws if the size arithmetic and the writes disagree — that is a bug, not data. */
  done(): Buffer {
    if (this.position !== this.buffer.length) {
      throw new Error(`Zip record wrote ${this.position} of ${this.buffer.length} bytes — this is a bug.`);
    }
    return this.buffer;
  }
}

/**
 * Writes one ZIP archive to a sink, entry by entry.
 *
 * Call `addFolder` / `addFile` in any order, one at a time (each must finish before the
 * next starts), then `finish` once. Names use forward slashes and must be unique; a
 * duplicate is refused rather than written, because which copy an extractor keeps is
 * up to the extractor.
 */
export class ZipStreamWriter {
  private readonly entries: WrittenEntry[] = [];
  private readonly names = new Set<string>();
  private offset = 0;
  private finished = false;

  constructor(private readonly sink: ZipSink) {}

  /** Bytes written to the sink so far. */
  get bytesWritten(): number {
    return this.offset;
  }

  private async put(chunk: Uint8Array): Promise<void> {
    await this.sink.write(chunk);
    this.offset += chunk.length;
  }

  private claimName(name: string): Buffer {
    if (this.finished) throw new Error("This zip is already finished.");
    assertSafeName(name);
    if (this.names.has(name)) throw new Error(`Duplicate zip entry name: ${name}`);
    this.names.add(name);
    return Buffer.from(name, "utf8");
  }

  /** An empty folder entry. `name` gets its trailing slash added if it lacks one. */
  async addFolder(name: string, modifiedAt: Date): Promise<void> {
    const folderName = name.endsWith("/") ? name : `${name}/`;
    const nameBytes = this.claimName(folderName);
    const { dosTime, dosDate } = toDosDateTime(modifiedAt);
    const entry: WrittenEntry = {
      name: nameBytes,
      method: METHOD_STORE,
      flags: FLAG_UTF8_NAMES,
      crc: 0,
      compressedSize: 0,
      uncompressedSize: 0,
      offset: this.offset,
      dosTime,
      dosDate,
      isFolder: true,
      zip64Sizes: false,
    };
    await this.put(this.localHeader(entry));
    this.entries.push(entry);
  }

  /**
   * One file, read from `source` as it streams. Resolves once its data descriptor is
   * written. A throw (an abort, a read error) leaves the archive unusable.
   */
  async addFile(name: string, source: AsyncIterable<Uint8Array>, options: ZipFileOptions): Promise<void> {
    const nameBytes = this.claimName(name);
    const { dosTime, dosDate } = toDosDateTime(options.modifiedAt);
    const zip64Sizes = options.sizeHint === undefined || options.sizeHint >= ZIP64_ENTRY_THRESHOLD;
    const entry: WrittenEntry = {
      name: nameBytes,
      method: options.compress ? METHOD_DEFLATE : METHOD_STORE,
      flags: FLAG_UTF8_NAMES | FLAG_DATA_DESCRIPTOR,
      crc: 0,
      compressedSize: 0,
      uncompressedSize: 0,
      offset: this.offset,
      dosTime,
      dosDate,
      isFolder: false,
      zip64Sizes,
    };
    await this.put(this.localHeader(entry));

    if (options.compress) await this.writeDeflated(entry, source, options);
    else await this.writeStored(entry, source, options);

    if (!zip64Sizes && (entry.compressedSize > MAX_UINT32 || entry.uncompressedSize > MAX_UINT32)) {
      // Only reachable when the size hint was wrong — the file grew while it was being
      // read. A header that wraps would extract as garbage, so fail instead.
      throw new Error(`${name} grew past 4 GB while it was being zipped. Try again once it has finished changing.`);
    }

    const descriptor = zip64Sizes
      ? new Record(24).u32(DATA_DESCRIPTOR).u32(entry.crc).u64(entry.compressedSize).u64(entry.uncompressedSize)
      : new Record(16).u32(DATA_DESCRIPTOR).u32(entry.crc).u32(entry.compressedSize).u32(entry.uncompressedSize);
    await this.put(descriptor.done());
    this.entries.push(entry);
  }

  private async writeStored(entry: WrittenEntry, source: AsyncIterable<Uint8Array>, options: ZipFileOptions) {
    for await (const chunk of source) {
      options.signal?.throwIfAborted();
      entry.crc = updateCrc(chunk, entry.crc);
      entry.uncompressedSize += chunk.length;
      options.onBytes?.(chunk.length);
      await this.put(chunk);
    }
    entry.compressedSize = entry.uncompressedSize;
  }

  private async writeDeflated(entry: WrittenEntry, source: AsyncIterable<Uint8Array>, options: ZipFileOptions) {
    const deflater = zlib.createDeflateRaw({ level: 6 });
    // Drains the compressor into the sink concurrently with feeding it. Started before
    // the first write so a full output buffer can never stall the input side.
    const drained = (async () => {
      for await (const compressed of deflater as AsyncIterable<Buffer>) {
        entry.compressedSize += compressed.length;
        await this.put(compressed);
      }
    })();

    try {
      for await (const chunk of source) {
        options.signal?.throwIfAborted();
        entry.crc = updateCrc(chunk, entry.crc);
        entry.uncompressedSize += chunk.length;
        options.onBytes?.(chunk.length);
        // Racing `drained` means a sink failure surfaces here instead of leaving this
        // loop waiting for a `drain` that will never come.
        if (!deflater.write(chunk)) await Promise.race([once(deflater, "drain"), drained]);
      }
      deflater.end();
      await drained;
    } catch (error) {
      deflater.destroy();
      await drained.catch(() => undefined);
      throw error;
    }
  }

  private localHeader(entry: WrittenEntry): Buffer {
    const extraLength = entry.zip64Sizes ? 20 : 0;
    const record = new Record(30 + entry.name.length + extraLength)
      .u32(LOCAL_FILE_HEADER)
      .u16(entry.zip64Sizes ? VERSION_ZIP64 : VERSION_DEFAULT)
      .u16(entry.flags)
      .u16(entry.method)
      .u16(entry.dosTime)
      .u16(entry.dosDate)
      // CRC and sizes follow in the data descriptor (zero here); a ZIP64 entry marks its
      // sizes 0xFFFFFFFF so readers look in the extra field, as APPNOTE 4.5.3 requires.
      .u32(0)
      .u32(entry.zip64Sizes ? MAX_UINT32 : 0)
      .u32(entry.zip64Sizes ? MAX_UINT32 : 0)
      .u16(entry.name.length)
      .u16(extraLength)
      .bytes(entry.name);
    if (entry.zip64Sizes) record.u16(ZIP64_EXTRA_TAG).u16(16).u64(0).u64(0);
    return record.done();
  }

  private centralRecord(entry: WrittenEntry): Buffer {
    const offsetOverflows = entry.offset >= MAX_UINT32;
    // The ZIP64 extra holds, in this fixed order, only the fields set to 0xFFFFFFFF.
    const extraFields: number[] = [];
    if (entry.zip64Sizes) extraFields.push(entry.uncompressedSize, entry.compressedSize);
    if (offsetOverflows) extraFields.push(entry.offset);
    const extraLength = extraFields.length > 0 ? 4 + extraFields.length * 8 : 0;
    const version = extraLength > 0 ? VERSION_ZIP64 : VERSION_DEFAULT;

    const record = new Record(46 + entry.name.length + extraLength)
      .u32(CENTRAL_DIRECTORY_HEADER)
      .u16(version) // made by (MS-DOS host)
      .u16(version) // needed to extract
      .u16(entry.flags)
      .u16(entry.method)
      .u16(entry.dosTime)
      .u16(entry.dosDate)
      .u32(entry.crc)
      .u32(entry.zip64Sizes ? MAX_UINT32 : entry.compressedSize)
      .u32(entry.zip64Sizes ? MAX_UINT32 : entry.uncompressedSize)
      .u16(entry.name.length)
      .u16(extraLength)
      .u16(0) // comment length
      .u16(0) // disk number
      .u16(0) // internal attributes
      .u32(entry.isFolder ? DOS_DIRECTORY_ATTRIBUTE : 0)
      .u32(offsetOverflows ? MAX_UINT32 : entry.offset)
      .bytes(entry.name);
    if (extraLength > 0) {
      record.u16(ZIP64_EXTRA_TAG).u16(extraFields.length * 8);
      for (const value of extraFields) record.u64(value);
    }
    return record.done();
  }

  /** Writes the central directory and end records. The archive is complete after this. */
  async finish(): Promise<void> {
    if (this.finished) throw new Error("This zip is already finished.");
    this.finished = true;

    const directoryOffset = this.offset;
    for (const entry of this.entries) await this.put(this.centralRecord(entry));
    const directorySize = this.offset - directoryOffset;
    const count = this.entries.length;

    const needsZip64 = count > MAX_UINT16 || directoryOffset >= MAX_UINT32 || directorySize >= MAX_UINT32;
    if (needsZip64) {
      const zip64EndOffset = this.offset;
      await this.put(
        new Record(56)
          .u32(ZIP64_END_OF_CENTRAL_DIRECTORY)
          .u64(44) // size of the rest of this record
          .u16(VERSION_ZIP64)
          .u16(VERSION_ZIP64)
          .u32(0)
          .u32(0)
          .u64(count)
          .u64(count)
          .u64(directorySize)
          .u64(directoryOffset)
          .done(),
      );
      await this.put(new Record(20).u32(ZIP64_END_LOCATOR).u32(0).u64(zip64EndOffset).u32(1).done());
    }

    await this.put(
      new Record(22)
        .u32(END_OF_CENTRAL_DIRECTORY)
        .u16(0)
        .u16(0)
        .u16(Math.min(count, MAX_UINT16))
        .u16(Math.min(count, MAX_UINT16))
        .u32(Math.min(directorySize, MAX_UINT32))
        .u32(Math.min(directoryOffset, MAX_UINT32))
        .u16(0)
        .done(),
    );
  }
}
