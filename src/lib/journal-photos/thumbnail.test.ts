import { describe, expect, it } from "vitest";
import { createConcurrencyLimit } from "@/lib/shared/concurrency";
import { FAKE_PREVIEW, buildJpegWithPreview } from "./embedded-thumbnail.fixture";
import { buildJpegWithExif } from "./exif.fixture";
import type { PhotoFileStore, PhotoThumbnailRenderer } from "./ports";
import { PHOTO_THUMBNAIL_SIZES, THUMBNAIL_SIZE, readPhotoThumbnail } from "./thumbnail";
import type { PhotoRootCheck } from "./types";

// The use-case only reads a header and, failing that, the whole photo. The fake
// implements those two honestly and throws on everything else.

const PATH = "2019/2019-06-09 Von Thun Farm/DSC00123.jpg";
const ORIGINAL = new Uint8Array([0xff, 0xd8, 9, 9, 9, 0xff, 0xd9]);

class FakeStore implements PhotoFileStore {
  photoReads = 0;
  /** Most reads in flight at once -- only meaningful with `readDelayMs` set. */
  peakConcurrentReads = 0;
  private concurrentReads = 0;
  constructor(
    private readonly header: Uint8Array | undefined,
    // `null`, not `undefined`, means "the photo can't be read": passing `undefined`
    // explicitly would trigger the default and hand back ORIGINAL instead.
    private readonly photo: Uint8Array | null = ORIGINAL,
    /** Makes a read slow enough that overlapping reads genuinely overlap. */
    private readonly readDelayMs = 0,
  ) {}
  async readHeader(): Promise<Uint8Array | undefined> {
    return this.header;
  }
  async readPhoto(): Promise<{ data: Uint8Array; mimeType: string } | undefined> {
    this.photoReads += 1;
    if (this.readDelayMs > 0) {
      this.concurrentReads += 1;
      this.peakConcurrentReads = Math.max(this.peakConcurrentReads, this.concurrentReads);
      await new Promise((resolve) => setTimeout(resolve, this.readDelayMs));
      this.concurrentReads -= 1;
    }
    return this.photo === null ? undefined : { data: this.photo, mimeType: "image/jpeg" };
  }
  async isRootAvailable(): Promise<boolean> {
    throw new Error("not needed");
  }
  async checkRoot(): Promise<PhotoRootCheck> {
    throw new Error("not needed");
  }
  async folderExists(): Promise<boolean> {
    throw new Error("not needed");
  }
  async listFolderNames(): Promise<string[]> {
    throw new Error("not needed");
  }
  async listPhotoNames(): Promise<string[]> {
    throw new Error("not needed");
  }
  async statPhoto(): Promise<{ bytes: number; mtime: string } | undefined> {
    throw new Error("not needed");
  }
}

/** Records what it was asked to do and returns a marker, or throws when "unavailable". */
class FakeRenderer implements PhotoThumbnailRenderer {
  calls: Parameters<PhotoThumbnailRenderer["render"]>[] = [];
  constructor(private readonly isAvailable = true) {}
  async render(...args: Parameters<PhotoThumbnailRenderer["render"]>): Promise<Uint8Array> {
    this.calls.push(args);
    if (!this.isAvailable) throw new Error("sharp failed to load");
    return new Uint8Array([0xaa]);
  }
}

function deps(store: FakeStore, renderer = new FakeRenderer(), resizeOriginals = true) {
  return { store, renderer, limit: createConcurrencyLimit(3), resizeOriginals };
}

describe("readPhotoThumbnail", () => {
  it("serves an upright EXIF preview as-is, without reading the whole photo", async () => {
    const store = new FakeStore(buildJpegWithPreview());
    const renderer = new FakeRenderer();
    const result = await readPhotoThumbnail(deps(store, renderer), { relativePath: PATH });

    expect(result?.source).toBe("embedded");
    expect([...result!.data]).toEqual(FAKE_PREVIEW);
    expect(store.photoReads).toBe(0);
    expect(renderer.calls).toHaveLength(0);
  });

  it("turns a sideways preview with the original's orientation", async () => {
    const store = new FakeStore(buildJpegWithPreview({ orientation: 6 }));
    const renderer = new FakeRenderer();
    const result = await readPhotoThumbnail(deps(store, renderer), { relativePath: PATH });

    expect(result?.source).toBe("embedded");
    expect(renderer.calls[0][1]).toEqual({
      size: THUMBNAIL_SIZE,
      transform: { rotate: 90, flop: false, flip: false },
    });
    expect(store.photoReads).toBe(0);
  });

  it("shrinks the original when there is no preview", async () => {
    const store = new FakeStore(buildJpegWithExif({ dateTimeOriginal: "2019:06:09 14:35:01" }));
    const renderer = new FakeRenderer();
    const result = await readPhotoThumbnail(deps(store, renderer), { relativePath: PATH });

    expect(result?.source).toBe("rendered");
    expect(store.photoReads).toBe(1);
    // No transform: the renderer orients an original from its own EXIF.
    expect(renderer.calls[0][1]).toEqual({ size: THUMBNAIL_SIZE });
  });

  it("serves the original as-is when image processing is unavailable", async () => {
    const store = new FakeStore(undefined);
    const result = await readPhotoThumbnail(deps(store, new FakeRenderer(false)), {
      relativePath: PATH,
    });

    expect(result?.source).toBe("original");
    expect([...result!.data]).toEqual([...ORIGINAL]);
  });

  it("falls back to the original rather than serve a sideways preview it could not turn", async () => {
    const store = new FakeStore(buildJpegWithPreview({ orientation: 6 }));
    const result = await readPhotoThumbnail(deps(store, new FakeRenderer(false)), {
      relativePath: PATH,
    });

    expect(result?.source).toBe("original");
    expect(store.photoReads).toBe(1);
  });

  it("reports a photo that cannot be read at all as undefined", async () => {
    const store = new FakeStore(undefined, null);
    expect(await readPhotoThumbnail(deps(store), { relativePath: PATH })).toBeUndefined();
  });

  it("refuses an unsafe path without touching the store", async () => {
    const store = new FakeStore(buildJpegWithPreview());
    expect(await readPhotoThumbnail(deps(store), { relativePath: "../../etc/passwd.jpg" })).toBeUndefined();
    expect(store.photoReads).toBe(0);
  });

  it("builds originals through the shared limit, so a burst cannot exceed it", async () => {
    let running = 0;
    let peak = 0;
    const slowRenderer: PhotoThumbnailRenderer = {
      async render() {
        running += 1;
        peak = Math.max(peak, running);
        await new Promise((resolve) => setTimeout(resolve, 5));
        running -= 1;
        return new Uint8Array([0xaa]);
      },
    };
    const store = new FakeStore(undefined);
    const shared = {
      store,
      renderer: slowRenderer,
      limit: createConcurrencyLimit(2),
      resizeOriginals: true,
    };

    await Promise.all(
      Array.from({ length: 6 }, () => readPhotoThumbnail(shared, { relativePath: PATH })),
    );
    expect(peak).toBe(2);
  });

  // The home screen's "From the archive" card asks for `size: "card"`: a 160x120 preview
  // stretched to the card's width was soft, so a small preview is skipped there.
  describe("at the card size", () => {
    const CARD = PHOTO_THUMBNAIL_SIZES.card.size;

    /** A preview whose frame header declares `width` x `height`. */
    function previewOf(width: number, height: number): number[] {
      return [
        0xff, 0xd8,
        0xff, 0xc0, 0x00, 0x0b, 0x08,
        (height >> 8) & 0xff, height & 0xff,
        (width >> 8) & 0xff, width & 0xff,
        0x01, 0x01, 0x11, 0x00,
        0xff, 0xd9,
      ];
    }

    it("skips a small embedded preview and shrinks the original to the card size", async () => {
      const store = new FakeStore(buildJpegWithPreview({ thumbnail: previewOf(160, 120) }));
      const renderer = new FakeRenderer();
      const result = await readPhotoThumbnail(deps(store, renderer), {
        relativePath: PATH,
        size: "card",
      });

      expect(result?.source).toBe("rendered");
      expect(store.photoReads).toBe(1);
      expect(renderer.calls[0][1]).toEqual({ size: CARD });
    });

    it("uses an embedded preview that is already big enough, without reading the photo", async () => {
      const preview = previewOf(640, 480);
      const store = new FakeStore(buildJpegWithPreview({ thumbnail: preview }));
      const renderer = new FakeRenderer();
      const result = await readPhotoThumbnail(deps(store, renderer), {
        relativePath: PATH,
        size: "card",
      });

      expect(result?.source).toBe("embedded");
      expect([...result!.data]).toEqual(preview);
      expect(store.photoReads).toBe(0);
    });

    it("treats a preview whose size can't be read as too small", async () => {
      const store = new FakeStore(buildJpegWithPreview()); // FAKE_PREVIEW has no frame header
      const result = await readPhotoThumbnail(deps(store), { relativePath: PATH, size: "card" });

      expect(result?.source).toBe("rendered");
      expect(store.photoReads).toBe(1);
    });

    it("sends the original when resizing is switched off rather than a soft preview", async () => {
      const store = new FakeStore(buildJpegWithPreview({ thumbnail: previewOf(160, 120) }));
      const renderer = new FakeRenderer();
      const result = await readPhotoThumbnail(deps(store, renderer, false), {
        relativePath: PATH,
        size: "card",
      });

      expect(result?.source).toBe("original");
      expect(renderer.calls).toEqual([]);
    });

    it("leaves the strip default untouched: a small preview is still used there", async () => {
      const store = new FakeStore(buildJpegWithPreview({ thumbnail: previewOf(160, 120) }));
      const result = await readPhotoThumbnail(deps(store), { relativePath: PATH, size: "strip" });

      expect(result?.source).toBe("embedded");
      expect(store.photoReads).toBe(0);
    });
  });

  // The `photo_thumbnail_resize` switch (migrations/0185). Only reaches a photo with no
  // embedded preview; the preview path above is never gated.
  describe("with resizing switched off", () => {
    it("serves a preview-less photo as the original, without shrinking it", async () => {
      const store = new FakeStore(undefined);
      const renderer = new FakeRenderer();
      const result = await readPhotoThumbnail(deps(store, renderer, false), {
        relativePath: PATH,
      });

      expect(result?.source).toBe("original");
      expect(renderer.calls).toEqual([]);
      expect(store.photoReads).toBe(1);
    });

    it("does not queue that read behind the resize gate", async () => {
      // A gate of 1 would serialise all six if the off path still went through it.
      const store = new FakeStore(undefined, ORIGINAL, 5);
      await Promise.all(
        Array.from({ length: 6 }, () =>
          readPhotoThumbnail(
            {
              store,
              renderer: new FakeRenderer(),
              limit: createConcurrencyLimit(1),
              resizeOriginals: false,
            },
            { relativePath: PATH },
          ),
        ),
      );

      expect(store.photoReads).toBe(6);
      expect(store.peakConcurrentReads).toBeGreaterThan(1);
    });

    it("still serves an upright embedded preview, which the switch never gates", async () => {
      const store = new FakeStore(buildJpegWithPreview());
      const renderer = new FakeRenderer();
      const result = await readPhotoThumbnail(deps(store, renderer, false), {
        relativePath: PATH,
      });

      expect(result?.source).toBe("embedded");
      expect(store.photoReads).toBe(0);
      expect(renderer.calls).toEqual([]);
    });

    it("still rotates a sideways embedded preview, because sideways is wrong output", async () => {
      const store = new FakeStore(buildJpegWithPreview({ orientation: 6 }));
      const renderer = new FakeRenderer();
      const result = await readPhotoThumbnail(deps(store, renderer, false), {
        relativePath: PATH,
      });

      expect(result?.source).toBe("embedded");
      expect(renderer.calls).toHaveLength(1);
      expect(renderer.calls[0][1].transform).toBeDefined();
      expect(store.photoReads).toBe(0);
    });

    it("reports an unreadable photo as undefined, as it does when on", async () => {
      const store = new FakeStore(undefined, null);
      expect(
        await readPhotoThumbnail(deps(store, new FakeRenderer(), false), { relativePath: PATH }),
      ).toBeUndefined();
    });
  });
});
