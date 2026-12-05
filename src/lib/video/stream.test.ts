import { describe, expect, it } from "vitest";
import { resolveVideoStream, videoStreamUrl, type VideoFileStore } from "./stream";

function fakeStore() {
  const opened: [string, number, number][] = [];
  const store: VideoFileStore = {
    statFile: async (relative) => (relative === "Trips/a.MP4" ? { bytes: 1000 } : undefined),
    openRange: async (relative, start, end) => {
      opened.push([relative, start, end]);
      return new ReadableStream();
    },
  };
  return { store, opened };
}

describe("resolveVideoStream", () => {
  it("answers a Range request with a partial stream of exactly that window", async () => {
    const { store, opened } = fakeStore();
    const stream = await resolveVideoStream(store, "Trips/a.MP4", "bytes=100-199");

    expect(stream.kind).toBe("partial");
    if (stream.kind !== "partial") return;
    expect(stream.contentRange).toBe("bytes 100-199/1000");
    await stream.open();
    expect(opened).toEqual([["Trips/a.MP4", 100, 199]]);
  });

  it("serves the whole file without a Range header, and 416s past the end", async () => {
    const { store } = fakeStore();
    expect((await resolveVideoStream(store, "Trips/a.MP4", null)).kind).toBe("full");
    expect(await resolveVideoStream(store, "Trips/a.MP4", "bytes=5000-")).toEqual({ kind: "unsatisfiable", fileSize: 1000 });
  });

  it("is missing for a non-mp4, the root itself, or a vanished file, and opens nothing", async () => {
    const { store, opened } = fakeStore();
    for (const relative of ["Trips/notes.txt", "", "Trips/gone.mp4"]) {
      expect(await resolveVideoStream(store, relative, null)).toEqual({ kind: "missing" });
    }
    expect(opened).toEqual([]);
  });
});

describe("videoStreamUrl", () => {
  it("encodes the full path as one query value", () => {
    expect(videoStreamUrl("//NAS/Media/a b&c.mp4")).toBe("/api/video/stream?file=%2F%2FNAS%2FMedia%2Fa%20b%26c.mp4");
  });
});
