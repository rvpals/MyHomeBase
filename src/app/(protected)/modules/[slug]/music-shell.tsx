// Music Library on the ONE-SCREEN shell (new_module_ui.md), converted 2026-12-25.
//
// One screen: the module name with the spin-out menu beside it, the description, and
// every section opening as a closable tab. No navigation tree and no compact bottom
// bar for this module. The `SECTION_BUILDERS` entry in `module-sections.ts` stays,
// because the tree on OTHER modules still lists these sections.
//
// Flat: five sections besides the Library. No editor or record routes: the Library's
// nine views live in `?view=`, which the tab remembers. The app's music player belongs
// to the app, not to this shell, so it keeps its place. The slot namespace is
// `music`, not the slug (coding-guide.md's namespace table). The reader, texture and
// module reads the old hand-built `TwoTierShell` did are `OneScreenShell`'s now.
//
// The hero row (2026-12-26, new_module_ui.md §1c): search beside the menu button
// (lands on the Library's All Songs with `?q=`), then "4,210 tracks · last scanned 3
// days ago" and "+ Scan music", which opens Scan Music: new music comes in there.

import type { ReactNode } from "react";
import { Button } from "@/components/button";
import { HeroSearch } from "@/components/hero-search";
import { describeMusicGlance, getMusicGlance } from "@/lib/music";
import { todayIsoLocal } from "@/lib/shared/date";
import { deps } from "@/lib/wiring";
import { toSectionNodes } from "../../module-shell";
import { OneScreenShell } from "../../one-screen-shell";
import { MUSIC_SECTIONS, MUSIC_SECTION_ICONS, MUSIC_SECTION_INFO, musicSectionHref } from "./music-sections";

const MUSIC_LIBRARY_SLUG = "music-library";

export function MusicShell({ children }: { children: ReactNode }) {
  const glance = getMusicGlance(deps.musicRepo, todayIsoLocal());
  return (
    <OneScreenShell
      slug={MUSIC_LIBRARY_SLUG}
      fallbackName="Music Library"
      fallbackIcon="music"
      iconNamespace="music"
      sections={() =>
        toSectionNodes(MUSIC_SECTIONS, MUSIC_SECTION_INFO, MUSIC_SECTION_ICONS, musicSectionHref)
      }
      heroActions={
        <HeroSearch
          targetHref={musicSectionHref("main")}
          param="q"
          extraParams={{ view: "all-songs" }}
          placeholder="Search title, artist, album or filename…"
          label="Search the library"
        />
      }
      heroSummary={describeMusicGlance(glance)}
      heroPrimaryAction={
        // The label hides on a phone; the "+" stays, and title/aria-label say what it does.
        <Button href={musicSectionHref("scan")} size="sm" title="Scan for new music" ariaLabel="Scan for new music">
          +<span className="max-lg:hidden"> Scan music</span>
        </Button>
      }
    >
      {children}
    </OneScreenShell>
  );
}
