// Tools on the two-tier shell.
//
// Everything every module shares — the reader, the tree, the compact bar, the
// background picture — is `ModuleShell`. This file supplies only what is Tools'
// own: its slug, fallbacks, icon namespace and flat section list.

import type { ReactNode } from "react";
import { ModuleShell, toSectionNodes } from "../../module-shell";
import {
  TOOLS_SECTIONS,
  TOOLS_SECTION_ICONS,
  TOOLS_SECTION_INFO,
  toolsSectionHref,
} from "./tools-sections";

const TOOLS_MODULE_SLUG = "tools";

export async function ToolsShell({ children }: { children: ReactNode }) {
  return (
    <ModuleShell
      slug={TOOLS_MODULE_SLUG}
      fallbackName="Tools"
      fallbackIcon="tool"
      iconNamespace="tools"
      sections={() =>
        toSectionNodes(TOOLS_SECTIONS, TOOLS_SECTION_INFO, TOOLS_SECTION_ICONS, toolsSectionHref)
      }
    >
      {children}
    </ModuleShell>
  );
}
