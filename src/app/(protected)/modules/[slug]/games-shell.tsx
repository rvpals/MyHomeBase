// Games on the ONE-SCREEN shell (new_module_ui.md), converted 2026-12-25.
//
// One screen: the module name with the spin-out menu beside it, the description, and
// every section opening as a closable tab. No navigation tree and no compact bottom
// bar for this module. The `SECTION_BUILDERS` entry in `module-sections.ts` stays,
// because the tree on OTHER modules still lists these sections.
//
// Flat: two sections besides the Arcade. No editor or record routes: a game plays in a
// full-size `Modal` over the Arcade, not on a route of its own. The reader, texture and
// module reads the old hand-built `TwoTierShell` did are `OneScreenShell`'s now.

import type { ReactNode } from "react";
import { toSectionNodes } from "../../module-shell";
import { OneScreenShell } from "../../one-screen-shell";
import {
  GAMES_SECTIONS,
  GAMES_SECTION_ICONS,
  GAMES_SECTION_INFO,
  gamesSectionHref,
} from "./games-sections";

const GAMES_MODULE_SLUG = "games";

export function GamesShell({ children }: { children: ReactNode }) {
  return (
    <OneScreenShell
      slug={GAMES_MODULE_SLUG}
      fallbackName="Games"
      fallbackIcon="game"
      iconNamespace="games"
      sections={() =>
        toSectionNodes(GAMES_SECTIONS, GAMES_SECTION_INFO, GAMES_SECTION_ICONS, gamesSectionHref)
      }
    >
      {children}
    </OneScreenShell>
  );
}
