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
//
// The hero row (2026-12-26, new_module_ui.md §1c): the ticker search beside the menu
// button, moved up from the Dashboard's controls row so it works from every tab, and
// "14 holdings · last captured today" on the right. No primary action: recording a
// transaction is a card inside the Transactions tab, not a route.

import type { ReactNode } from "react";
import type { SectionNode } from "@/components/section-panel";
import { todayIsoLocal } from "@/lib/shared/date";
import { describeInvestmentsGlance, getInvestmentsGlance } from "@/lib/stock-positions";
import { deps } from "@/lib/wiring";
import { OneScreenShell } from "../../one-screen-shell";
import { StockTickerSearch } from "./stock-ticker-search";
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
  const glance = getInvestmentsGlance(deps.stockPositionRepo, deps.stockDailySnapshotRepo, todayIsoLocal());
  return (
    <OneScreenShell
      slug={INVESTMENTS_MODULE_SLUG}
      fallbackName="Investments"
      fallbackIcon="chart"
      iconNamespace="stock"
      sections={stockSectionNodes}
      heroActions={<StockTickerSearch />}
      heroSummary={describeInvestmentsGlance(glance)}
    >
      {children}
    </OneScreenShell>
  );
}
