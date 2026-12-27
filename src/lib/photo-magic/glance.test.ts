import { describe, expect, it } from "vitest";
import type { AlbumRepository } from "../albums/ports";
import type { AlbumSummary } from "../albums/types";
import { describeGalleryGlance, getGalleryGlance } from "./glance";
import type { PhotoIndexRepository } from "./ports";

function photoIndex(count: number) {
  return { countIndexed: () => count } as Pick<PhotoIndexRepository, "countIndexed">;
}

function albums(count: number) {
  const summaries = Array.from({ length: count }, (_, index) => ({ id: index + 1 }) as AlbumSummary);
  return { listSummaries: () => summaries } as Pick<AlbumRepository, "listSummaries">;
}

describe("getGalleryGlance", () => {
  it("reads the indexed count and counts the albums", () => {
    expect(getGalleryGlance(photoIndex(41_206), albums(12))).toEqual({ indexedPhotoCount: 41_206, albumCount: 12 });
  });
});

describe("describeGalleryGlance", () => {
  it("says indexed photos and albums", () => {
    expect(describeGalleryGlance({ indexedPhotoCount: 41_206, albumCount: 12 })).toBe("41,206 photos indexed · 12 albums");
    expect(describeGalleryGlance({ indexedPhotoCount: 1, albumCount: 1 })).toBe("1 photo indexed · 1 album");
  });

  it("leaves out a zero album count", () => {
    expect(describeGalleryGlance({ indexedPhotoCount: 300, albumCount: 0 })).toBe("300 photos indexed");
  });

  it("says when nothing has been indexed yet", () => {
    expect(describeGalleryGlance({ indexedPhotoCount: 0, albumCount: 0 })).toBe("No photos indexed yet");
    expect(describeGalleryGlance({ indexedPhotoCount: 0, albumCount: 2 })).toBe("No photos indexed yet · 2 albums");
  });
});
