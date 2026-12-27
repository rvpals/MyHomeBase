// Picture Gallery on the ONE-SCREEN shell (new_module_ui.md), converted 2026-12-25.
//
// One screen: the module name with the spin-out menu beside it, the description, and
// every section opening as a closable tab. No navigation tree and no compact bottom
// bar for this module. The `SECTION_BUILDERS` entry in `module-sections.ts` stays,
// because the tree on OTHER modules still lists these sections.
//
// Flat: three sections besides the Home screen. No editor or record routes. The
// full-screen `PhotoViewer` portals into `document.body` at z-50, so it sits above the
// floating cluster without help. The slot namespace is `gallery`, not the slug
// (coding-guide.md's namespace table). The reader, texture and module reads the old
// hand-built `TwoTierShell` did are `OneScreenShell`'s now.
//
// The hero row (2026-12-26, new_module_ui.md §1c): only the summary, "41,206 photos
// indexed · 12 albums". No search (the gallery has none) and no primary action
// (nothing is uploaded; New album is a dialog inside Albums).

import type { ReactNode } from "react";
import { describeGalleryGlance, getGalleryGlance } from "@/lib/photo-magic";
import { deps } from "@/lib/wiring";
import { toSectionNodes } from "../../module-shell";
import { OneScreenShell } from "../../one-screen-shell";
import {
  GALLERY_SECTIONS,
  GALLERY_SECTION_ICONS,
  GALLERY_SECTION_INFO,
  gallerySectionHref,
} from "./gallery-sections";

const PICTURE_GALLERY_MODULE_SLUG = "picture-gallery";

export function GalleryShell({ children }: { children: ReactNode }) {
  const glance = getGalleryGlance(deps.photoIndexRepo, deps.albumRepo);
  return (
    <OneScreenShell
      slug={PICTURE_GALLERY_MODULE_SLUG}
      fallbackName="Picture Gallery"
      fallbackIcon="photo"
      iconNamespace="gallery"
      sections={() =>
        toSectionNodes(GALLERY_SECTIONS, GALLERY_SECTION_INFO, GALLERY_SECTION_ICONS, gallerySectionHref)
      }
      heroSummary={describeGalleryGlance(glance)}
    >
      {children}
    </OneScreenShell>
  );
}
