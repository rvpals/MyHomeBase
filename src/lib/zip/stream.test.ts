import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { crc32 } from "./zip";
import { ZipStreamWriter, toDosDateTime, type ZipSink } from "./stream";

// The streaming writer is checked by reading its output back with a small reader written
// here from the spec: find the end record (ZIP64 or not), walk the central directory,
// then follow each entry's offset to its local header and data. Reading it back is the
// only test that means anything — a writer can't be checked against its own idea of
// the format.

function collectingSink(): ZipSink & { bytes(): Buffer } {
  const chunks: Buffer[] = [];
  return {
    async write(chunk) {
      chunks.push(Buffer.from(chunk));
    },
    bytes: () => Buffer.concat(chunks),
  };
}

async function* chunksOf(...parts: string[]): AsyncIterable<Uint8Array> {
  for (const part of parts) yield Buffer.from(part, "utf8");
}

interface ReadEntry {
  name: string;
  method: number;
  isFolder: boolean;
  data: Buffer;
  crc: number;
  versionNeeded: number;
}

/** Parses a whole archive. Throws on anything structurally wrong. */
function readZip(archive: Buffer): { entries: ReadEntry[]; usedZip64End: boolean } {
  const eocd = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error("no end record");
  let count = archive.readUInt16LE(eocd + 10);
  let directoryOffset = archive.readUInt32LE(eocd + 16);
  let usedZip64End = false;

  const locator = eocd - 20;
  if (locator >= 0 && archive.readUInt32LE(locator) === 0x07064b50) {
    const zip64End = Number(archive.readBigUInt64LE(locator + 8));
    if (archive.readUInt32LE(zip64End) !== 0x06064b50) throw new Error("bad zip64 end record");
    count = Number(archive.readBigUInt64LE(zip64End + 32));
    directoryOffset = Number(archive.readBigUInt64LE(zip64End + 48));
    usedZip64End = true;
  }

  const entries: ReadEntry[] = [];
  let position = directoryOffset;
  for (let index = 0; index < count; index += 1) {
    if (archive.readUInt32LE(position) !== 0x02014b50) throw new Error(`bad central record ${index}`);
    const versionNeeded = archive.readUInt16LE(position + 6);
    const method = archive.readUInt16LE(position + 10);
    const crc = archive.readUInt32LE(position + 16);
    let compressedSize = archive.readUInt32LE(position + 20);
    let uncompressedSize = archive.readUInt32LE(position + 24);
    const nameLength = archive.readUInt16LE(position + 28);
    const extraLength = archive.readUInt16LE(position + 30);
    const commentLength = archive.readUInt16LE(position + 32);
    const external = archive.readUInt32LE(position + 38);
    let offset = archive.readUInt32LE(position + 42);
    const name = archive.toString("utf8", position + 46, position + 46 + nameLength);

    // The ZIP64 extra lists only the fields that were set to 0xFFFFFFFF, in this order.
    let extra = position + 46 + nameLength;
    const extraEnd = extra + extraLength;
    while (extra < extraEnd) {
      const tag = archive.readUInt16LE(extra);
      const size = archive.readUInt16LE(extra + 2);
      if (tag === 0x0001) {
        let field = extra + 4;
        if (uncompressedSize === 0xffffffff) { uncompressedSize = Number(archive.readBigUInt64LE(field)); field += 8; }
        if (compressedSize === 0xffffffff) { compressedSize = Number(archive.readBigUInt64LE(field)); field += 8; }
        if (offset === 0xffffffff) { offset = Number(archive.readBigUInt64LE(field)); field += 8; }
      }
      extra += 4 + size;
    }
    position = extraEnd + commentLength;

    if (archive.readUInt32LE(offset) !== 0x04034b50) throw new Error(`bad local header for ${name}`);
    const localNameLength = archive.readUInt16LE(offset + 26);
    const localExtraLength = archive.readUInt16LE(offset + 28);
    const dataStart = offset + 30 + localNameLength + localExtraLength;
    const raw = archive.subarray(dataStart, dataStart + compressedSize);
    const data = method === 8 ? inflateRawSync(raw) : Buffer.from(raw);
    if (data.length !== uncompressedSize) throw new Error(`size mismatch for ${name}`);

    entries.push({ name, method, isFolder: (external & 0x10) !== 0, data, crc, versionNeeded });
  }
  return { entries, usedZip64End };
}

describe("crc32 continuation", () => {
  it("gives the same checksum in chunks as in one piece", () => {
    const whole = Buffer.from("The quick brown fox jumps over the lazy dog");
    const split = crc32(whole.subarray(10), crc32(whole.subarray(0, 10)));
    expect(split).toBe(crc32(whole));
    expect(split).toBe(0x414fa339);
  });
});

describe("toDosDateTime", () => {
  it("packs a local date and time, at two-second resolution", () => {
    const { dosTime, dosDate } = toDosDateTime(new Date(2026, 11, 15, 13, 45, 31));
    expect(dosDate).toBe(((2026 - 1980) << 9) | (12 << 5) | 15);
    expect(dosTime).toBe((13 << 11) | (45 << 5) | 15);
  });

  it("clamps a date before 1980 to the DOS epoch", () => {
    expect(toDosDateTime(new Date(1970, 0, 1))).toEqual({ dosTime: 0, dosDate: (1 << 5) | 1 });
  });
});

describe("ZipStreamWriter", () => {
  it("round-trips stored, deflated and folder entries with UTF-8 names", async () => {
    const sink = collectingSink();
    const writer = new ZipStreamWriter(sink);
    const text = "hello ".repeat(5000);
    const modifiedAt = new Date(2025, 5, 9, 10, 0, 0);

    await writer.addFolder("Strawberry Festival – 2019", modifiedAt);
    await writer.addFile("Strawberry Festival – 2019/notes.txt", chunksOf(text.slice(0, 7), text.slice(7)), {
      modifiedAt,
      compress: true,
      sizeHint: text.length,
    });
    await writer.addFile("photo.jpg", chunksOf("not really a jpeg"), { modifiedAt, compress: false, sizeHint: 17 });
    await writer.finish();

    const archive = sink.bytes();
    expect(archive.length).toBe(writer.bytesWritten);
    const { entries, usedZip64End } = readZip(archive);
    expect(usedZip64End).toBe(false);
    expect(entries.map((entry) => entry.name)).toEqual([
      "Strawberry Festival – 2019/",
      "Strawberry Festival – 2019/notes.txt",
      "photo.jpg",
    ]);
    expect(entries[0].isFolder).toBe(true);
    expect(entries[1].method).toBe(8);
    expect(entries[1].data.toString()).toBe(text);
    expect(entries[1].crc).toBe(crc32(Buffer.from(text)));
    // Deflate actually shrank the repetitive text.
    expect(archive.length).toBeLessThan(text.length / 10);
    expect(entries[2].method).toBe(0);
    expect(entries[2].data.toString()).toBe("not really a jpeg");
    // Ordinary entries stay plain ZIP — older extractors prefer it.
    expect(entries.every((entry) => entry.versionNeeded === 20)).toBe(true);
  });

  it("reports each chunk's size as it is read", async () => {
    const writer = new ZipStreamWriter(collectingSink());
    const seen: number[] = [];
    await writer.addFile("a.txt", chunksOf("abc", "de"), {
      modifiedAt: new Date(),
      compress: false,
      sizeHint: 5,
      onBytes: (bytes) => seen.push(bytes),
    });
    expect(seen).toEqual([3, 2]);
  });

  it("writes an entry of unknown size as ZIP64, and it still reads back", async () => {
    const sink = collectingSink();
    const writer = new ZipStreamWriter(sink);
    await writer.addFile("unknown.bin", chunksOf("some bytes"), { modifiedAt: new Date(), compress: true });
    await writer.finish();

    const { entries } = readZip(sink.bytes());
    expect(entries[0].versionNeeded).toBe(45);
    expect(entries[0].data.toString()).toBe("some bytes");
  });

  it("switches to the ZIP64 end record past 65,535 entries", async () => {
    const sink = collectingSink();
    const writer = new ZipStreamWriter(sink);
    const when = new Date(2024, 0, 1);
    for (let index = 0; index < 65_540; index += 1) await writer.addFolder(`f${index}`, when);
    await writer.finish();

    const { entries, usedZip64End } = readZip(sink.bytes());
    expect(usedZip64End).toBe(true);
    expect(entries).toHaveLength(65_540);
    expect(entries.at(-1)?.name).toBe("f65539/");
  });

  it("refuses a duplicate name rather than writing two", async () => {
    const writer = new ZipStreamWriter(collectingSink());
    await writer.addFolder("same", new Date());
    await expect(writer.addFolder("same/", new Date())).rejects.toThrow(/Duplicate/);
  });

  it("refuses a name that would extract outside the archive", async () => {
    const writer = new ZipStreamWriter(collectingSink());
    await expect(writer.addFolder("../escape", new Date())).rejects.toThrow(/traverse/);
  });

  it("stops between chunks when its signal is aborted", async () => {
    const writer = new ZipStreamWriter(collectingSink());
    const controller = new AbortController();
    async function* slow(): AsyncIterable<Uint8Array> {
      yield Buffer.from("first");
      controller.abort();
      yield Buffer.from("second");
    }
    await expect(
      writer.addFile("a.txt", slow(), { modifiedAt: new Date(), compress: true, sizeHint: 11, signal: controller.signal }),
    ).rejects.toThrow();
  });

  it("refuses to add after finishing", async () => {
    const writer = new ZipStreamWriter(collectingSink());
    await writer.finish();
    await expect(writer.addFolder("late", new Date())).rejects.toThrow(/already finished/);
  });
});
