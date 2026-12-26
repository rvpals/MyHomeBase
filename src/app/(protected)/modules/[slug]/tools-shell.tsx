// Tools on the ONE-SCREEN shell (new_module_ui.md), converted 2026-12-25.
//
// One screen: the module name with the spin-out menu beside it, the description, and
// every section opening as a closable tab. No navigation tree and no compact bottom
// bar for this module. The `SECTION_BUILDERS` entry in `module-sections.ts` stays,
// because the tree on OTHER modules still lists these sections.
//
// Flat: six sections besides the Dashboard fit the spiral. No editor or record routes:
// every Tools screen is a section (the Dashboard's "Open" cards link to them), so no
// `editorRoutes` and no `openerSections`.

import type { ReactNode } from "react";
import { toSectionNodes } from "../../module-shell";
import { OneScreenShell } from "../../one-screen-shell";
import {
  TOOLS_SECTIONS,
  TOOLS_SECTION_ICONS,
  TOOLS_SECTION_INFO,
  toolsSectionHref,
} from "./tools-sections";

const TOOLS_MODULE_SLUG = "tools";

export function ToolsShell({ children }: { children: ReactNode }) {
  return (
    <OneScreenShell
      slug={TOOLS_MODULE_SLUG}
      fallbackName="Tools"
      fallbackIcon="tool"
      iconNamespace="tools"
      sections={() =>
        toSectionNodes(TOOLS_SECTIONS, TOOLS_SECTION_INFO, TOOLS_SECTION_ICONS, toolsSectionHref)
      }
    >
      {children}
    </OneScreenShell>
  );
}
