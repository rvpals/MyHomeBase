// Clips on the ONE-SCREEN shell (new_module_ui.md), converted 2026-12-25.
//
// One screen: the module name with the spin-out menu beside it, the description, and
// every section opening as a closable tab. No navigation tree and no compact bottom
// bar for this module. The `SECTION_BUILDERS` entry in `module-sections.ts` stays,
// because the tree on OTHER modules still lists these sections.
//
// Flat: three sections besides the Home screen. No editor or record routes: the clip
// editor and viewer are dialogs, and the filters only change the query string (which
// the tab remembers). The reader, texture and module reads the old hand-built
// `TwoTierShell` did are `OneScreenShell`'s now.

import type { ReactNode } from "react";
import { toSectionNodes } from "../../module-shell";
import { OneScreenShell } from "../../one-screen-shell";
import { CLIPS_SECTIONS, CLIPS_SECTION_ICONS, CLIPS_SECTION_INFO, clipsSectionHref } from "./clips-sections";

const CLIPS_MODULE_SLUG = "clips";

export function ClipsShell({ children }: { children: ReactNode }) {
  return (
    <OneScreenShell
      slug={CLIPS_MODULE_SLUG}
      fallbackName="Clips"
      fallbackIcon="folder"
      iconNamespace="clips"
      sections={() =>
        toSectionNodes(CLIPS_SECTIONS, CLIPS_SECTION_INFO, CLIPS_SECTION_ICONS, clipsSectionHref)
      }
    >
      {children}
    </OneScreenShell>
  );
}
