// Picture Gallery's at-a-glance line, in the one-screen hero beside the module name
// (new_module_ui.md §1c): "41,206 photos indexed · 12 albums".
//
// "Indexed", not "photos": the count is what the Magic List scan has recorded, so it
// says how far the scan has got, not how many files sit on the NAS. Both reads are
// database rows (a COUNT and the album list); nothing here walks the NAS, which is
// the expensive part of this module.

import type { AlbumRepository } from "../albums/ports";
import { formatCount } from "../shared/glance";
import type { PhotoIndexRepository } from "./ports";

export interface GalleryGlance {
  indexedPhotoCount: number;
  albumCount: number;
}

export function getGalleryGlance(
  photoIndexRepo: Pick<PhotoIndexRepository, "countIndexed">,
  albumRepo: Pick<AlbumRepository, "listSummaries">,
): GalleryGlance {
  return {
    indexedPhotoCount: photoIndexRepo.countIndexed(),
    albumCount: albumRepo.listSummaries().length,
  };
}

export function describeGalleryGlance(glance: GalleryGlance): string {
  const photos =
    glance.indexedPhotoCount === 0
      ? "No photos indexed yet"
      : `${formatCount(glance.indexedPhotoCount, "photo", "photos")} indexed`;
  // No albums is not worth a "0 albums"; the photos alone say enough.
  return glance.albumCount === 0 ? photos : `${photos} · ${formatCount(glance.albumCount, "album", "albums")}`;
}
