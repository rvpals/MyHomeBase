import { describe, expect, it } from "vitest";
import { parseBoxHeader, parseMvhdCreation, readMp4CreationTime } from "./mp4-date";

const MP4_EPOCH_OFFSET = 2_082_844_800;

function box(type: string, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + payload.length);
  new DataView(out.buffer).setUint32(0, out.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(payload, 8);
  return out;
}

function mvhd(unixSeconds: number, version: 0 | 1 = 0): Uint8Array {
  const payload = new Uint8Array(version === 1 ? 28 : 20);
  const view = new DataView(payload.buffer);
  payload[0] = version;
  const seconds = unixSeconds === 0 ? 0 : unixSeconds + MP4_EPOCH_OFFSET;
  if (version === 1) view.setBigUint64(4, BigInt(seconds));
  else view.setUint32(4, seconds);
  return box("mvhd", payload);
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

const reader = (bytes: Uint8Array) => async (offset: number, length: number) =>
  bytes.slice(offset, offset + length);

// 2026-10-06T13:50:30Z
const WHEN = Date.UTC(2026, 9, 6, 13, 50, 30) / 1000;

describe("readMp4CreationTime", () => {
  it("finds mvhd inside a moov that comes AFTER the media data", async () => {
    const file = concat(
      box("ftyp", new Uint8Array(12)),
      box("mdat", new Uint8Array(5000)),
      box("moov", concat(mvhd(WHEN), box("trak", new Uint8Array(40)))),
    );
    const created = await readMp4CreationTime(reader(file), file.length);
    expect(created?.getTime()).toBe(WHEN * 1000);
  });

  it("reads a version-1 (64-bit) mvhd", async () => {
    const file = concat(box("ftyp", new Uint8Array(4)), box("moov", mvhd(WHEN, 1)));
    expect((await readMp4CreationTime(reader(file), file.length))?.getTime()).toBe(WHEN * 1000);
  });

  it("is undefined for an unset (zero) time", async () => {
    const file = box("moov", mvhd(0));
    expect(await readMp4CreationTime(reader(file), file.length)).toBeUndefined();
  });

  it("is undefined for a file that isn't ISO base media", async () => {
    const junk = new TextEncoder().encode("this is not a video at all, just text");
    expect(await readMp4CreationTime(reader(junk), junk.length)).toBeUndefined();
  });

  it("is undefined when there is no moov", async () => {
    const file = box("mdat", new Uint8Array(100));
    expect(await readMp4CreationTime(reader(file), file.length)).toBeUndefined();
  });
});

describe("parsers", () => {
  it("parseBoxHeader reads a 64-bit largesize", () => {
    const header = new Uint8Array(16);
    const view = new DataView(header.buffer);
    view.setUint32(0, 1);
    header.set([0x6d, 0x64, 0x61, 0x74], 4); // mdat
    view.setBigUint64(8, BigInt(5_000_000_000));
    expect(parseBoxHeader(header, 6_000_000_000)).toEqual({ type: "mdat", size: 5_000_000_000, headerSize: 16 });
  });

  it("parseBoxHeader rejects a size smaller than its own header", () => {
    const header = new Uint8Array(8);
    new DataView(header.buffer).setUint32(0, 4);
    expect(parseBoxHeader(header, 100)).toBeUndefined();
  });

  it("parseMvhdCreation rejects a pre-1990 clock", () => {
    const payload = new Uint8Array(12);
    new DataView(payload.buffer).setUint32(4, 100);
    expect(parseMvhdCreation(payload)).toBeUndefined();
  });
});
