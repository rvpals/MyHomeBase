// Household on the ONE-SCREEN shell (new_module_ui.md), converted 2026-12-24.
//
// One screen: the module name with the spin-out menu beside it, the description, and
// every section opening as a closable tab. No navigation tree and no compact bottom
// bar for this module. The `SECTION_BUILDERS` entry in `module-sections.ts` stays,
// because the tree on OTHER modules still lists these sections.
//
// Grouped, with a lead: Configuration is the one section no group lists, so it sits
// beside Home on the menu's first row (admins only), then Recipes, HSA Tracker and Home
// Products as one column each. The heading ids are the ones the tree already used, so
// their icon slots (`household_section_<group>_group`) carry over.
//
// No editor routes: the HSA, product and document editors are dialogs inside their
// section, so nothing navigates away from a section tab.

import type { ReactNode } from "react";
import type { SectionNode } from "@/components/section-panel";
import type { ModuleShellContext } from "../../module-shell";
import { OneScreenShell } from "../../one-screen-shell";
import {
  HOUSEHOLD_GROUPS,
  HOUSEHOLD_HSA_SECTIONS,
  HOUSEHOLD_PRODUCT_SECTIONS,
  HOUSEHOLD_RECIPE_SECTIONS,
  HOUSEHOLD_SECTIONS,
  HOUSEHOLD_SECTION_ICONS,
  HOUSEHOLD_SECTION_INFO,
  householdSectionHref,
  type HouseholdSection,
} from "./household-sections";

const HOUSEHOLD_MODULE_SLUG = "household";

function toNode(section: HouseholdSection): SectionNode {
  return {
    id: section,
    label: HOUSEHOLD_SECTION_INFO[section].label,
    href: householdSectionHref(section),
    hint: HOUSEHOLD_SECTION_INFO[section].description,
    icon: HOUSEHOLD_SECTION_ICONS[section],
  };
}

function householdSectionNodes({ isAdmin }: ModuleShellContext): SectionNode[] {
  const grouped = new Set<string>([
    ...HOUSEHOLD_RECIPE_SECTIONS,
    ...HOUSEHOLD_HSA_SECTIONS,
    ...HOUSEHOLD_PRODUCT_SECTIONS,
  ]);
  return [
    // `main` (the pinned tab, which the menu leaves out) and Configuration. Configuration
    // is admin-only; `household-section.tsx` 404s it for anyone else, which is the real
    // guard. Hiding it here only keeps a non-admin's menu honest.
    ...HOUSEHOLD_SECTIONS.filter(
      (section) => !grouped.has(section) && (isAdmin || section !== "configuration"),
    ).map(toNode),
    { ...HOUSEHOLD_GROUPS.recipes, children: HOUSEHOLD_RECIPE_SECTIONS.map(toNode) },
    { ...HOUSEHOLD_GROUPS.hsa, children: HOUSEHOLD_HSA_SECTIONS.map(toNode) },
    { ...HOUSEHOLD_GROUPS.products, children: HOUSEHOLD_PRODUCT_SECTIONS.map(toNode) },
  ];
}

export function HouseholdShell({ children }: { children: ReactNode }) {
  return (
    <OneScreenShell
      slug={HOUSEHOLD_MODULE_SLUG}
      fallbackName="Household"
      fallbackIcon="household"
      iconNamespace="household"
      sections={householdSectionNodes}
    >
      {children}
    </OneScreenShell>
  );
}
