// Investments on the ONE-SCREEN shell (new_module_ui.md), converted 2026-12-24.
//
// One screen: the module name with the spin-out menu beside it, the description, and
// every section opening as a closable tab. No navigation tree and no compact bottom
// bar for this module. The `SECTION_BUILDERS` entry in `module-sections.ts` stays,
// because the tree on OTHER modules still lists these sections.
//
// Grouped, like the Video Library: Portfolio and Research are heading nodes (no href),
// and the menu draws each as a column under its heading. The Dashboard (`main`) is in
// neither; it is the pinned tab. Any section a group forgets still shows, ungrouped,
// rather than vanishing.
//
// No editor routes: every screen Investments navigates to is a section, so each one is
// a tab of its own. The slug is `investments`; the icon-slot namespace stays `stock`
// (migration 0108 renamed the module, not its slots).

import type { ReactNode } from "react";
import type { SectionNode } from "@/components/section-panel";
import { OneScreenShell } from "../../one-screen-shell";
import {
  STOCK_GROUPS,
  STOCK_SECTIONS,
  STOCK_SECTION_ICONS,
  STOCK_SECTION_INFO,
  stockSectionHref,
  type StockSection,
} from "./stock-sections";

const INVESTMENTS_MODULE_SLUG = "investments";

function toNode(section: StockSection): SectionNode {
  return {
    id: section,
    label: STOCK_SECTION_INFO[section].label,
    href: stockSectionHref(section),
    hint: STOCK_SECTION_INFO[section].description,
    icon: STOCK_SECTION_ICONS[section],
  };
}

function stockSectionNodes(): SectionNode[] {
  const grouped = new Set<string>(STOCK_GROUPS.flatMap((group) => [...group.sections]));
  return [
    // `main` first: the pinned tab, which the menu leaves out.
    ...STOCK_SECTIONS.filter((section) => !grouped.has(section)).map(toNode),
    ...STOCK_GROUPS.map(
      (group): SectionNode => ({
        id: group.id,
        label: group.label,
        hint: group.hint,
        icon: group.icon,
        children: group.sections.map(toNode),
      }),
    ),
  ];
}

export function StockShell({ children }: { children: ReactNode }) {
  return (
    <OneScreenShell
      slug={INVESTMENTS_MODULE_SLUG}
      fallbackName="Investments"
      fallbackIcon="chart"
      iconNamespace="stock"
      sections={stockSectionNodes}
    >
      {children}
    </OneScreenShell>
  );
}
