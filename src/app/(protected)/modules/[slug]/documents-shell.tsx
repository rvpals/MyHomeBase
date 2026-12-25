// The Document Library on the ONE-SCREEN shell (new_module_ui.md): the pilot module.
//
// One screen: the module name with the spin-out menu beside it, the description, and
// every section opening as a closable tab. No navigation tree and no compact bottom
// bar for this module. The `SECTION_BUILDERS` entry in `module-sections.ts` stays,
// because the tree on OTHER modules still lists these sections.
//
// The editor routes open as tabs too, and close back to the tab that opened them.

import type { ReactNode } from "react";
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
    >
      {children}
    </OneScreenShell>
  );
}
