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
//
// The hero row (2026-12-26, new_module_ui.md §1c): search beside the menu button
// (lands on the home tab's `?search=`), then "214 clips · last kept yesterday" and
// "+ New clip", which opens the home tab's composer (`?new=1`, read and then dropped by
// the view).

import type { ReactNode } from "react";
import { Button } from "@/components/button";
import { HeroSearch } from "@/components/hero-search";
import { describeClipsGlance, getClipsGlance } from "@/lib/clips";
import { todayIsoLocal } from "@/lib/shared/date";
import { deps } from "@/lib/wiring";
import { toSectionNodes } from "../../module-shell";
import { OneScreenShell } from "../../one-screen-shell";
import { CLIPS_SECTIONS, CLIPS_SECTION_ICONS, CLIPS_SECTION_INFO, clipsSectionHref } from "./clips-sections";

const CLIPS_MODULE_SLUG = "clips";

export function ClipsShell({ children }: { children: ReactNode }) {
  const glance = getClipsGlance(deps.clipsRepo, todayIsoLocal());
  return (
    <OneScreenShell
      slug={CLIPS_MODULE_SLUG}
      fallbackName="Clips"
      fallbackIcon="folder"
      iconNamespace="clips"
      sections={() =>
        toSectionNodes(CLIPS_SECTIONS, CLIPS_SECTION_INFO, CLIPS_SECTION_ICONS, clipsSectionHref)
      }
      heroActions={
        <HeroSearch targetHref={clipsSectionHref("main")} placeholder="Title or body text…" label="Search clips" />
      }
      heroSummary={describeClipsGlance(glance)}
      heroPrimaryAction={
        // The label hides on a phone; the "+" stays, and title/aria-label say what it does.
        <Button href={`${clipsSectionHref("main")}?new=1`} size="sm" title="New clip" ariaLabel="New clip">
          +<span className="max-lg:hidden"> New clip</span>
        </Button>
      }
    >
      {children}
    </OneScreenShell>
  );
}
