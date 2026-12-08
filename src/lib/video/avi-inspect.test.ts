import { describe, expect, it } from "vitest";
import { inspectAvi } from "./avi-inspect";

// Tiny AVI headers built by hand, chunk by chunk.

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));
const u32 = (value: number) => [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff];

function chunk(id: string, data: number[]): number[] {
  return [...ascii(id), ...u32(data.length), ...data, ...(data.length % 2 ? [0] : [])];
}

function list(type: string, children: number[]): number[] {
  return chunk("LIST", [...ascii(type), ...children]);
}

/** `avih`: 56 bytes, with the two fields this reads filled in. */
function avih(microsecondsPerFrame: number, totalFrames: number): number[] {
  const data = new Array(56).fill(0);
  data.splice(0, 4, ...u32(microsecondsPerFrame));
  data.splice(16, 4, ...u32(totalFrames));
  return chunk("avih", data);
}

function aviFile(hdrlChildren: number[], movieBytes = 64): Uint8Array {
  const body = [...ascii("AVI "), ...list("hdrl", hdrlChildren), ...list("movi", new Array(movieBytes).fill(9))];
  return new Uint8Array([...ascii("RIFF"), ...u32(body.length), ...body]);
}

function reader(bytes: Uint8Array) {
  return async (start: number, length: number) => bytes.subarray(start, Math.min(bytes.length, start + length));
}

describe("inspectAvi", () => {
  it("reads the length from avih: frames × microseconds per frame", async () => {
    // 25 fps (40 000 µs a frame), 90 000 frames: one hour.
    const bytes = aviFile([...avih(40_000, 90_000), ...list("strl", chunk("strh", new Array(56).fill(0)))]);
    const facts = await inspectAvi(reader(bytes), bytes.length);
    expect(facts.durationSeconds).toBeCloseTo(3600, 3);
    expect(facts.problems).toEqual([]);
  });

  it("prefers the OpenDML total for a file over 1 GB, where avih counts only the first section", async () => {
    const bytes = aviFile([...avih(40_000, 1_000), ...list("odml", chunk("dmlh", [...u32(180_000), ...new Array(244).fill(0)]))]);
    const facts = await inspectAvi(reader(bytes), bytes.length);
    expect(facts.durationSeconds).toBeCloseTo(7200, 3);
  });

  it("reports a header without a frame count, and a file that isn't AVI, without throwing", async () => {
    const noFrames = aviFile(avih(40_000, 0));
    expect((await inspectAvi(reader(noFrames), noFrames.length)).problems[0]).toMatch("frame rate and frame count");

    const notAvi = new Uint8Array([...ascii("RIFF"), ...u32(4), ...ascii("WAVE"), ...new Array(16).fill(0)]);
    const facts = await inspectAvi(reader(notAvi), notAvi.length);
    expect(facts.durationSeconds).toBeUndefined();
    expect(facts.problems[0]).toMatch("not an AVI file");
  });

  it("turns a failed read into a problem, not an exception", async () => {
    const facts = await inspectAvi(async () => {
      throw new Error("SMB went away");
    }, 1000);
    expect(facts.problems[0]).toMatch("SMB went away");
  });
});
