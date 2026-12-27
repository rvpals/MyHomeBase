// My Journal on the ONE-SCREEN shell (new_module_ui.md), converted 2026-12-24.
//
// One screen: the module name with the spin-out menu beside it, the description, and
// every section opening as a closable tab. No navigation tree and no compact bottom
// bar for this module. The `SECTION_BUILDERS` entry in `module-sections.ts` stays,
// because the tree on OTHER modules still lists these sections.
//
// Grouped, like the Video Library, but with a lead: the six sections no group lists
// (New Journal Entry through Report) come first, and `menuLayout` fills
// them across the two columns row by row. Then Data Management and Configuration, one
// column each. The heading ids are the ones the tree already used, so their icon slots
// (`journal_section_import_group`, `journal_section_configuration_group`) carry over.
//
// Two record pages open as tabs too, each ONE tab that follows the reader from record
// to record (the viewer's Previous/Next): an entry, and a saved place's entries. Both
// close back to the tab that opened them. New Journal Entry is a section, not an
// editor route, but its tab closes back to its opener the same way.
//
// The hero row (2026-12-26): search beside the menu button, then on the right the
// at-a-glance line ("8,361 entries · last written today") and "+ New entry".

import type { ReactNode } from "react";
import { Button } from "@/components/button";
import type { SectionNode } from "@/components/section-panel";
import { describeJournalGlance, getJournalGlance } from "@/lib/journal";
import { todayIsoLocal } from "@/lib/shared/date";
import { deps } from "@/lib/wiring";
import { OneScreenShell, type OneScreenEditorRoute } from "../../one-screen-shell";
import { HeroSearch } from "@/components/hero-search";
import {
  JOURNAL_CONFIGURATION_SECTIONS,
  JOURNAL_DATA_MANAGEMENT_SECTIONS,
  JOURNAL_SECTIONS,
  JOURNAL_SECTION_ICONS,
  JOURNAL_SECTION_INFO,
  journalSectionHref,
  type JournalSection,
} from "./journal-sections";

const JOURNAL_MODULE_SLUG = "journal";

/** The record pages, matched as `path/<id>`. Never `path` itself: that is a section. */
const JOURNAL_RECORD_TABS: OneScreenEditorRoute[] = [
  { id: "entry", label: "Entry", path: journalSectionHref("entries"), match: "prefix", icon: "quote" },
  {
    id: "saved-location",
    label: "Saved location",
    path: journalSectionHref("saved-locations"),
    match: "prefix",
    icon: "pin",
  },
];

/** Sections whose tab closes back to the tab that opened it. */
const JOURNAL_OPENER_SECTIONS: readonly JournalSection[] = ["new-entry"];

function toNode(section: JournalSection): SectionNode {
  return {
    id: section,
    label: JOURNAL_SECTION_INFO[section].label,
    href: journalSectionHref(section),
    hint: JOURNAL_SECTION_INFO[section].description,
    icon: JOURNAL_SECTION_ICONS[section],
  };
}

function journalSectionNodes(): SectionNode[] {
  const grouped = new Set<string>([...JOURNAL_CONFIGURATION_SECTIONS, ...JOURNAL_DATA_MANAGEMENT_SECTIONS]);
  return [
    ...JOURNAL_SECTIONS.filter((section) => !grouped.has(section)).map(toNode),
    {
      id: "import-group",
      label: "Data Management",
      hint: "Bring entries in, and tidy what's there.",
      icon: "upload",
      children: JOURNAL_DATA_MANAGEMENT_SECTIONS.map(toNode),
    },
    {
      id: "configuration-group",
      label: "Configuration",
      hint: "How your journal works.",
      icon: "gear",
      children: JOURNAL_CONFIGURATION_SECTIONS.map(toNode),
    },
  ];
}

export function JournalShell({ children }: { children: ReactNode }) {
  const glance = getJournalGlance(deps.journalRepo, todayIsoLocal());
  return (
    <OneScreenShell
      slug={JOURNAL_MODULE_SLUG}
      fallbackName="My Journal"
      fallbackIcon="journal"
      iconNamespace="journal"
      sections={journalSectionNodes}
      editorRoutes={JOURNAL_RECORD_TABS}
      openerSections={JOURNAL_OPENER_SECTIONS}
      heroActions={
        <HeroSearch
          targetHref={journalSectionHref("entries")}
          placeholder="Search titles, content, categories, tags, or places…"
          label="Search journal entries"
        />
      }
      heroSummary={describeJournalGlance(glance)}
      heroPrimaryAction={
        // The label hides on a phone, where the row has no room for it; the "+"
        // stays, and the title and aria-label still say what it does.
        <Button
          href={journalSectionHref("new-entry")}
          size="sm"
          title="New journal entry"
          ariaLabel="New journal entry"
        >
          +<span className="max-lg:hidden"> New entry</span>
        </Button>
      }
    >
      {children}
    </OneScreenShell>
  );
}
