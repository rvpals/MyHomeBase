import { describe, expect, it } from "vitest";
import { inspectMatroska, readVint } from "./mkv-inspect";

// Tiny Matroska files built by hand, element by element, so each test names exactly the
// structure it exercises.

/** An ID's bytes as written (the marker is part of the ID). */
function idBytes(id: number): number[] {
  const bytes: number[] = [];
  for (let value = id; value > 0; value = Math.floor(value / 256)) bytes.unshift(value % 256);
  return bytes;
}

/** A size as an 8-byte vint (always valid), or all ones for "unknown". */
function sizeBytes(size: number | "unknown"): number[] {
  if (size === "unknown") return [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff];
  const bytes = [0x01, 0, 0, 0, 0, 0, 0, 0];
  for (let index = 7, value = size; index > 0; index -= 1, value = Math.floor(value / 256)) bytes[index] = value % 256;
  return bytes;
}

function element(id: number, data: number[], size: number | "unknown" = data.length): number[] {
  return [...idBytes(id), ...sizeBytes(size), ...data];
}

const float64 = (value: number) => {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setFloat64(0, value, false);
  return [...bytes];
};
const float32 = (value: number) => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setFloat32(0, value, false);
  return [...bytes];
};
const text = (value: string) => [...new TextEncoder().encode(value)];
const uint = (value: number, length: number) => {
  const bytes: number[] = [];
  for (let index = 0, rest = value; index < length; index += 1, rest = Math.floor(rest / 256)) bytes.unshift(rest % 256);
  return bytes;
};

const EBML = 0x1a45dfa3;
const DOC_TYPE = 0x4282;
const SEGMENT = 0x18538067;
const SEEK_HEAD = 0x114d9b74;
const VOID = 0xec;
const INFO = 0x1549a966;
const TIMECODE_SCALE = 0x2ad7b1;
const DURATION = 0x4489;
const CLUSTER = 0x1f43b675;

function file(docType: string, segmentChildren: number[], segmentSize: "known" | "unknown" = "known"): Uint8Array {
  return new Uint8Array([
    ...element(EBML, element(DOC_TYPE, text(docType))),
    ...element(SEGMENT, segmentChildren, segmentSize === "known" ? segmentChildren.length : "unknown"),
  ]);
}

/** A ByteReader over bytes in memory that counts what it was asked for. */
function reader(bytes: Uint8Array) {
  const reads: number[] = [];
  return {
    reads,
    read: async (start: number, length: number) => {
      reads.push(start);
      return bytes.subarray(start, Math.min(bytes.length, start + length));
    },
  };
}

describe("readVint", () => {
  it("reads IDs with their marker and sizes without it, and spots an unknown size", () => {
    expect(readVint(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]), 0, true)).toEqual({ value: 0x1a45dfa3, length: 4, isUnknown: false });
    expect(readVint(new Uint8Array([0x81]), 0, false)).toEqual({ value: 1, length: 1, isUnknown: false });
    expect(readVint(new Uint8Array([0x40, 0x02]), 0, false)?.value).toBe(2);
    expect(readVint(new Uint8Array([0xff]), 0, false)?.isUnknown).toBe(true);
    expect(readVint(new Uint8Array([0x00]), 0, false)).toBeUndefined();
  });
});

describe("inspectMatroska", () => {
  it("reads the length past a SeekHead and a Void, in the default millisecond scale", async () => {
    const bytes = file("matroska", [
      ...element(SEEK_HEAD, [0, 0, 0, 0]),
      ...element(VOID, new Array(20).fill(0)),
      ...element(INFO, element(DURATION, float64(5_025_500))),
      ...element(CLUSTER, new Array(64).fill(7)),
    ]);
    const { read } = reader(bytes);

    const facts = await inspectMatroska(read, bytes.length);

    expect(facts.docType).toBe("matroska");
    expect(facts.durationSeconds).toBeCloseTo(5025.5, 3);
    expect(facts.problems).toEqual([]);
  });

  it("applies a Timecode Scale, reads a float32 duration, and copes with an unknown-size Segment", async () => {
    const bytes = file(
      "webm",
      [...element(INFO, [...element(TIMECODE_SCALE, uint(1_000_000_000, 4)), ...element(DURATION, float32(90))])],
      "unknown",
    );
    const facts = await inspectMatroska(reader(bytes).read, bytes.length);

    expect(facts.docType).toBe("webm");
    expect(facts.durationSeconds).toBeCloseTo(90, 3);
  });

  it("stops at the first Cluster rather than reading the media", async () => {
    const media = new Array(4096).fill(1);
    const bytes = file("matroska", [...element(CLUSTER, media), ...element(INFO, element(DURATION, float64(1000)))]);
    const { read, reads } = reader(bytes);

    const facts = await inspectMatroska(read, bytes.length);

    expect(facts.durationSeconds).toBeUndefined();
    expect(facts.problems).toEqual(["The file doesn't record its length."]);
    // Header reads only: the EBML header, its children, the Segment and the Cluster's header.
    expect(reads.length).toBeLessThanOrEqual(4);
  });

  it("reports a file with no duration, and one that isn't Matroska at all, without throwing", async () => {
    const noDuration = file("webm", element(INFO, element(TIMECODE_SCALE, uint(1_000_000, 3))));
    expect((await inspectMatroska(reader(noDuration).read, noDuration.length)).problems).toEqual([
      "The file doesn't record its length.",
    ]);

    const mp4ish = new Uint8Array([0, 0, 0, 0x18, ...text("ftypisom"), 0, 0, 0, 0]);
    const facts = await inspectMatroska(reader(mp4ish).read, mp4ish.length);
    expect(facts.durationSeconds).toBeUndefined();
    expect(facts.problems[0]).toMatch("not a Matroska or WebM file");
  });

  it("turns a read that fails into a problem, not an exception", async () => {
    const facts = await inspectMatroska(async () => {
      throw new Error("SMB went away");
    }, 1000);
    expect(facts.problems[0]).toMatch("SMB went away");
  });
});
