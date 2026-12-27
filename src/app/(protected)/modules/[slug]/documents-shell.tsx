// The Document Library on the ONE-SCREEN shell (new_module_ui.md): the pilot module.
//
// One screen: the module name with the spin-out menu beside it, the description, and
// every section opening as a closable tab. No navigation tree and no compact bottom
// bar for this module. The `SECTION_BUILDERS` entry in `module-sections.ts` stays,
// because the tree on OTHER modules still lists these sections.
//
// The editor routes open as tabs too, and close back to the tab that opened them.
//
// The hero row (2026-12-26, new_module_ui.md §1c): search beside the menu button
// (lands on the home tab's `?search=`), then "312 documents · last filed 3 days ago"
// and "+ File document" on the right.

import type { ReactNode } from "react";
import { Button } from "@/components/button";
import { HeroSearch } from "@/components/hero-search";
import { describeDocumentsGlance, getDocumentsGlance } from "@/lib/documents";
import { todayIsoLocal } from "@/lib/shared/date";
import { deps } from "@/lib/wiring";
import { toSectionNodes } from "../../module-shell";
import { OneScreenShell, type OneScreenEditorRoute } from "../../one-screen-shell";
import {
  DOCUMENTS_SECTIONS,
  DOCUMENTS_SECTION_ICONS,
  DOCUMENTS_SECTION_INFO,
  documentsEditorHref,
  documentsSectionHref,
} from "./documents-sections";

/** The editor's tabs. `edit` is keyed by `?edit=<id>`, so two documents can be open at once. */
const DOCUMENTS_EDITOR_TABS: OneScreenEditorRoute[] = [
  { id: "new", label: "New document", path: documentsEditorHref(), icon: "plus" },
  { id: "edit", label: "Edit document", path: "/modules/documents/edit", keyParam: "edit", icon: "pencil" },
];

export function DocumentsShell({ children }: { children: ReactNode }) {
  const glance = getDocumentsGlance(deps.documentsRepo, todayIsoLocal());
  return (
    <OneScreenShell
      slug="documents"
      fallbackName="Documents"
      fallbackIcon="folder"
      iconNamespace="documents"
      sections={() =>
        toSectionNodes(
          DOCUMENTS_SECTIONS,
          DOCUMENTS_SECTION_INFO,
          DOCUMENTS_SECTION_ICONS,
          documentsSectionHref,
        )
      }
      editorRoutes={DOCUMENTS_EDITOR_TABS}
      heroActions={
        <HeroSearch
          targetHref={documentsSectionHref("main")}
          placeholder="Search titles and descriptions…"
          label="Search documents"
        />
      }
      heroSummary={describeDocumentsGlance(glance)}
      heroPrimaryAction={
        // The label hides on a phone; the "+" stays, and title/aria-label say what it does.
        <Button href={documentsEditorHref()} size="sm" title="File a document" ariaLabel="File a document">
          +<span className="max-lg:hidden"> File document</span>
        </Button>
      }
    >
      {children}
    </OneScreenShell>
  );
}
