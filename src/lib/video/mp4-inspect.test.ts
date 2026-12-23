import { describe, expect, it } from "vitest";
import { inspectMp4, type ByteReader } from "./mp4-inspect";

// Hand-built ISO-BMFF boxes: just enough structure for the parser's paths.

function u32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function u16(value: number): number[] {
  return [(value >>> 8) & 0xff, value & 0xff];
}

function ascii(text: string): number[] {
  return Array.from(text, (char) => char.charCodeAt(0));
}

function box(type: string, ...payload: number[][]): number[] {
  const body = payload.flat();
  return [...u32(body.length + 8), ...ascii(type), ...body];
}

function fullBox(type: string, ...payload: number[][]): number[] {
  return box(type, [0, 0, 0, 0], ...payload);
}

function visualSampleEntry(fourcc: string, width: number, height: number, ...children: number[][]): number[] {
  const fixed = [
    ...new Array(6).fill(0), ...u16(1), // reserved, data_reference_index
    ...new Array(16).fill(0), // pre_defined + reserved
    ...u16(width), ...u16(height),
    ...new Array(78 - 28).fill(0), // resolution, frame count, compressor name, depth...
  ];
  return box(fourcc, fixed, ...children);
}

function videoTrak(entry: number[], frameCount: number, timescale: number, duration: number): number[] {
  return box(
    "trak",
    box(
      "mdia",
      fullBox("mdhd", u32(0), u32(0), u32(timescale), u32(duration)),
      fullBox("hdlr", u32(0), ascii("vide"), new Array(12).fill(0)),
      box(
        "minf",
        box("stbl", fullBox("stsd", u32(1), entry), fullBox("stsz", u32(0), u32(frameCount))),
      ),
    ),
  );
}

function audioTrak(): number[] {
  return box(
    "trak",
    box(
      "mdia",
      fullBox("hdlr", u32(0), ascii("soun"), new Array(12).fill(0)),
      box("minf", box("stbl", fullBox("stsd", u32(1), box("mp4a", new Array(28).fill(0))))),
    ),
  );
}

function moov(...traks: number[][]): number[] {
  return box("moov", fullBox("mvhd", u32(0), u32(0), u32(1000), u32(10_000)), ...traks);
}

function readerOf(bytes: number[]): ByteReader {
  const data = Uint8Array.from(bytes);
  return async (start, length) => data.subarray(start, Math.min(data.length, start + length));
}

const ftyp = box("ftyp", ascii("isom"), u32(0x200), ascii("isomavc1"));
const mdat = box("mdat", new Array(64).fill(0x55));

describe("inspectMp4", () => {
  it("reads an H.264 file's codec string, size, frame rate, audio and fast-start", async () => {
    const avcC = box("avcC", [1, 0x64, 0x00, 0x33, 0xff]);
    const file = [...ftyp, ...moov(videoTrak(visualSampleEntry("avc1", 3840, 1920, avcC), 300, 30_000, 300_000), audioTrak()), ...mdat];

    const facts = await inspectMp4(readerOf(file), file.length);

    expect(facts.problems).toEqual([]);
    expect(facts.majorBrand).toBe("isom");
    expect(facts.isFastStart).toBe(true);
    expect(facts.durationSeconds).toBe(10);
    expect(facts.audioFourcc).toBe("mp4a");
    expect(facts.video).toMatchObject({ fourcc: "avc1", codecString: "avc1.640033", width: 3840, height: 1920, frameCount: 300, frameRate: 30 });
  });

  it("derives an HEVC codec string from hvcC", async () => {
    // Main 10 (profile 2), compat flags 0x20000000 -> reversed 4, tier L, level 153, constraint 0xB0.
    const hvcC = box("hvcC", [1, 0x02, ...u32(0x20000000), 0xb0, 0, 0, 0, 0, 0, 153, ...new Array(10).fill(0)]);
    const file = [...ftyp, ...moov(videoTrak(visualSampleEntry("hvc1", 7680, 3840, hvcC), 60, 60, 1)), ...mdat];

    const facts = await inspectMp4(readerOf(file), file.length);

    expect(facts.video?.codecString).toBe("hvc1.2.4.L153.B0");
    expect(facts.video?.width).toBe(7680);
  });

  it("reads Google spherical V2 metadata: stereo mode and a 180° equirect", async () => {
    const st3d = fullBox("st3d", [2]); // left-right
    const half = 0x40000000; // 0.25 cropped each side -> 180°
    const sv3d = box("sv3d", box("proj", fullBox("equi", u32(0), u32(0), u32(half), u32(half))));
    const file = [...ftyp, ...moov(videoTrak(visualSampleEntry("avc1", 4096, 2048, st3d, sv3d), 1, 1, 1)), ...mdat];

    const facts = await inspectMp4(readerOf(file), file.length);

    expect(facts.video).toMatchObject({ stereo: "side-by-side", projection: "equirectangular", fieldOfView: 180 });
  });

  it("notices an index at the end of the file (not stream-optimised)", async () => {
    const file = [...ftyp, ...mdat, ...moov(videoTrak(visualSampleEntry("avc1", 1920, 1080), 1, 1, 1))];

    const facts = await inspectMp4(readerOf(file), file.length);

    expect(facts.isFastStart).toBe(false);
    expect(facts.video?.width).toBe(1920);
  });

  it("measures a file whose media data is cut short, without calling it unplayable", async () => {
    const file = [...ftyp, ...moov(videoTrak(visualSampleEntry("avc1", 3840, 1920), 1, 1, 1)), ...mdat];
    const cut = file.slice(0, file.length - 40);

    const facts = await inspectMp4(readerOf(cut), cut.length);

    expect(facts.problems).toEqual([]);
    expect(facts.truncation).toEqual({ boxType: "mdat", claimedBytes: mdat.length, missingBytes: 40 });
    expect(facts.video?.width).toBe(3840);
  });

  it("treats a cut-off index (moov last) as a problem", async () => {
    const file = [...ftyp, ...mdat, ...moov(videoTrak(visualSampleEntry("avc1", 1920, 1080), 1, 1, 1))];
    const cut = file.slice(0, file.length - 10);

    const facts = await inspectMp4(readerOf(cut), cut.length);

    expect(facts.truncation?.boxType).toBe("moov");
    expect(facts.problems.join(" ")).toMatch(/index \(moov\) is cut off/);
  });

  it("reports a file with no moov as a problem instead of throwing", async () => {
    const file = [...ftyp, ...mdat];

    const facts = await inspectMp4(readerOf(file), file.length);

    expect(facts.video).toBeUndefined();
    expect(facts.problems.join(" ")).toMatch(/No moov box/);
  });

  it("says a normal file's length came from mvhd", async () => {
    const file = [...ftyp, ...moov(videoTrak(visualSampleEntry("avc1", 1920, 1080), 1, 1, 1)), ...mdat];

    const facts = await inspectMp4(readerOf(file), file.length);

    expect(facts).toMatchObject({ durationSeconds: 10, durationSource: "mvhd" });
  });

  it("reports an impossible box size, and a reader that throws, as problems", async () => {
    const broken = [...u32(3), ...ascii("junk"), 0, 0, 0, 0];
    expect((await inspectMp4(readerOf(broken), broken.length)).problems.join(" ")).toMatch(/impossible size/);

    const failing: ByteReader = async () => {
      throw new Error("EIO");
    };
    expect((await inspectMp4(failing, 1000)).problems.join(" ")).toMatch(/EIO/);
  });
});

// --- Length fallbacks: files whose mvhd holds no length --------------------------------

function flagged(type: string, flags: number, ...payload: number[][]): number[] {
  return box(type, [0, (flags >>> 16) & 0xff, (flags >>> 8) & 0xff, flags & 0xff], ...payload);
}

/** A trak with an id (tkhd) and its own clock (mdhd), all the fallbacks read. */
function timedTrak(id: number, timescale: number, duration: number): number[] {
  return box(
    "trak",
    fullBox("tkhd", u32(0), u32(0), u32(id), u32(0), u32(0)),
    box("mdia", fullBox("mdhd", u32(0), u32(0), u32(timescale), u32(duration)), fullBox("hdlr", u32(0), ascii("vide"), new Array(12).fill(0))),
  );
}

function movie(mvhdDuration: number, ...children: number[][]): number[] {
  return box("moov", fullBox("mvhd", u32(0), u32(0), u32(1000), u32(mvhdDuration)), ...children);
}

function mvex(...children: number[][]): number[] {
  return box("mvex", ...children);
}

function trex(trackId: number, defaultDuration: number): number[] {
  return fullBox("trex", u32(trackId), u32(1), u32(defaultDuration), u32(0), u32(0));
}

/** One fragment of one track: a tfdt when `base` is given, explicit durations or a count at the default. */
function moof(trackId: number, opts: { base?: number; durations?: number[]; count?: number; defaultDuration?: number }): number[] {
  const tfhd = opts.defaultDuration === undefined
    ? flagged("tfhd", 0, u32(trackId))
    : flagged("tfhd", 0x08, u32(trackId), u32(opts.defaultDuration));
  const tfdt = opts.base === undefined ? [] : fullBox("tfdt", u32(opts.base));
  const trun = opts.durations === undefined
    ? flagged("trun", 0, u32(opts.count ?? 0))
    : flagged("trun", 0x100, u32(opts.durations.length), ...opts.durations.map(u32));
  return box("moof", box("traf", tfhd, tfdt, trun));
}

const smallMdat = box("mdat", new Array(16).fill(0x55));

describe("inspectMp4 length fallbacks", () => {
  it("falls back to the longest track when mvhd says 0", async () => {
    const file = [...ftyp, ...movie(0, timedTrak(1, 600, 6_000), timedTrak(2, 48_000, 528_000)), ...mdat];

    const facts = await inspectMp4(readerOf(file), file.length);

    expect(facts).toMatchObject({ durationSeconds: 11, durationSource: "track" });
  });

  it("treats an all-ones mvhd as unknown rather than 49 days", async () => {
    const file = [...ftyp, ...movie(0xffffffff, timedTrak(1, 1000, 7_500)), ...mdat];

    const facts = await inspectMp4(readerOf(file), file.length);

    expect(facts).toMatchObject({ durationSeconds: 7.5, durationSource: "track" });
  });

  it("reads a fragmented file's mehd before its partial mvhd", async () => {
    const file = [
      ...ftyp,
      ...movie(2_000, timedTrak(1, 1000, 0), mvex(fullBox("mehd", u32(95_000)), trex(1, 0))),
      ...moof(1, { base: 0, durations: [1000] }),
      ...smallMdat,
    ];

    const facts = await inspectMp4(readerOf(file), file.length);

    expect(facts).toMatchObject({ durationSeconds: 95, durationSource: "mehd" });
  });

  it("measures a fragmented recording from its first and last fragment's tfdt", async () => {
    const file = [
      ...ftyp,
      ...movie(0, timedTrak(1, 90_000, 0), mvex(trex(1, 3000))),
      ...moof(1, { base: 0, durations: [3000, 3000] }), ...smallMdat,
      ...moof(1, { base: 6000, durations: [3000, 3000] }), ...smallMdat,
      ...moof(1, { base: 2_691_000, count: 3 }), ...smallMdat, // trex default 3000 x 3
    ];

    const facts = await inspectMp4(readerOf(file), file.length);

    expect(facts).toMatchObject({ durationSeconds: 30, durationSource: "fragments" });
  });

  it("sums every fragment when they carry no tfdt, using tfhd's then trex's default", async () => {
    const file = [
      ...ftyp,
      ...movie(0, timedTrak(1, 1000, 0), mvex(trex(1, 500))),
      ...moof(1, { count: 4 }), ...smallMdat, // 4 x trex 500
      ...moof(1, { count: 2, defaultDuration: 1500 }), ...smallMdat, // 2 x tfhd 1500
      ...moof(1, { durations: [1000] }), ...smallMdat,
    ];

    const facts = await inspectMp4(readerOf(file), file.length);

    expect(facts).toMatchObject({ durationSeconds: 6, durationSource: "fragments" });
  });

  it("reads a segment index (sidx)", async () => {
    const sidx = fullBox("sidx", u32(1), u32(1000), u32(0), u32(0), u16(0), u16(2), u32(100), u32(4_000), u32(0), u32(100), u32(2_500), u32(0));
    const file = [...ftyp, ...movie(0), ...sidx, ...mdat];

    const facts = await inspectMp4(readerOf(file), file.length);

    expect(facts).toMatchObject({ durationSeconds: 6.5, durationSource: "sidx" });
  });

  it("finds an end-of-file index past an mdat whose size is wrong (a >4 GB size written in 32 bits)", async () => {
    const wrongMdat = [...u32(16), ...ascii("mdat"), ...new Array(64).fill(0x55)]; // claims 16, holds 72
    const file = [...ftyp, ...wrongMdat, ...moov(videoTrak(visualSampleEntry("avc1", 1920, 1080), 1, 1, 1))];

    const facts = await inspectMp4(readerOf(file), file.length);

    expect(facts).toMatchObject({ durationSeconds: 10, durationSource: "mvhd", isFastStart: false });
    expect(facts.truncation).toBeUndefined();
    expect(facts.video?.width).toBe(1920);
    expect(facts.problems.join(" ")).not.toMatch(/No moov/);
  });

  it("finds the last fragment through mfra when the box walk stops short", async () => {
    const head = [...ftyp, ...movie(0, timedTrak(1, 1000, 0), mvex(trex(1, 0)))];
    const first = moof(1, { base: 0, durations: [1000] });
    const junk = [...u32(3), ...ascii("junk")]; // an impossible size: the walk stops here
    const lastAt = head.length + first.length + smallMdat.length + junk.length;
    const last = moof(1, { base: 41_000, durations: [1000] });
    const tfra = fullBox("tfra", u32(1), u32(0), u32(2), u32(0), u32(head.length), [1, 1, 1], u32(41_000), u32(lastAt), [1, 1, 1]);
    const mfraSize = 8 + tfra.length + 16;
    const mfra = box("mfra", tfra, fullBox("mfro", u32(mfraSize)));
    const file = [...head, ...first, ...smallMdat, ...junk, ...last, ...smallMdat, ...mfra];

    const facts = await inspectMp4(readerOf(file), file.length);

    expect(facts).toMatchObject({ durationSeconds: 42, durationSource: "fragments" });
  });

  it("guesses no length from fragments when the walk stopped short and there is no mfra", async () => {
    const file = [
      ...ftyp,
      ...movie(0, timedTrak(1, 1000, 0), mvex(trex(1, 0))),
      ...moof(1, { base: 0, durations: [1000] }), ...smallMdat,
      ...u32(3), ...ascii("junk"),
      ...moof(1, { base: 41_000, durations: [1000] }), ...smallMdat,
    ];

    const facts = await inspectMp4(readerOf(file), file.length);

    expect(facts.durationSeconds).toBeUndefined();
    expect(facts.problems.join(" ")).toMatch(/impossible size/);
  });
});
