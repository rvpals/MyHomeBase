// Code Library on the ONE-SCREEN shell (new_module_ui.md), converted 2026-12-25.
//
// One screen: the module name with the spin-out menu beside it, the description, and
// every section opening as a closable tab. No navigation tree and no compact bottom
// bar for this module. The `SECTION_BUILDERS` entry in `module-sections.ts` stays,
// because the tree on OTHER modules still lists these sections.
//
// Flat: two sections besides the Home screen. No editor or record routes: the snippet
// editor is a dialog, and the filters only change the query string (which the tab
// remembers). The slot namespace is `code_library` (`CODE_LIBRARY_ICON_NAMESPACE`),
// never the slug. The reader, texture and module reads the old hand-built
// `TwoTierShell` did are `OneScreenShell`'s now.
//
// The hero row (2026-12-26, new_module_ui.md §1c): search beside the menu button
// (lands on the home tab's `?search=`), then "87 snippets · last added 5 days ago" and
// "+ New snippet", which opens the editor dialog in place on any tab.

import type { ReactNode } from "react";
import { HeroSearch } from "@/components/hero-search";
import { describeCodeLibraryGlance, getCodeLibraryGlance } from "@/lib/code-library";
import { todayIsoLocal } from "@/lib/shared/date";
import { deps } from "@/lib/wiring";
import { toSectionNodes } from "../../module-shell";
import { OneScreenShell } from "../../one-screen-shell";
import {
  CODE_LIBRARY_ICON_NAMESPACE,
  CODE_LIBRARY_SECTIONS,
  CODE_LIBRARY_SECTION_ICONS,
  CODE_LIBRARY_SECTION_INFO,
  codeLibrarySectionHref,
} from "./code-library-sections";
import { NewSnippetButton } from "./code-library-editor";

const CODE_LIBRARY_MODULE_SLUG = "code-library";

export function CodeLibraryShell({ children }: { children: ReactNode }) {
  const glance = getCodeLibraryGlance(deps.codeLibraryRepo, todayIsoLocal());
  return (
    <OneScreenShell
      slug={CODE_LIBRARY_MODULE_SLUG}
      fallbackName="Code Library"
      fallbackIcon="book"
      iconNamespace={CODE_LIBRARY_ICON_NAMESPACE}
      sections={() =>
        toSectionNodes(
          CODE_LIBRARY_SECTIONS,
          CODE_LIBRARY_SECTION_INFO,
          CODE_LIBRARY_SECTION_ICONS,
          codeLibrarySectionHref,
        )
      }
      heroActions={
        <HeroSearch
          targetHref={codeLibrarySectionHref("main")}
          placeholder="Search titles and code…"
          label="Search snippets"
        />
      }
      heroSummary={describeCodeLibraryGlance(glance)}
      heroPrimaryAction={<NewSnippetButton variant="hero" />}
    >
      {children}
    </OneScreenShell>
  );
}
