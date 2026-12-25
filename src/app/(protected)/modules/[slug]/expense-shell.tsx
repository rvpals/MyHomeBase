// Expense on the ONE-SCREEN shell (new_module_ui.md).
//
// One screen: the module name with the spin-out menu beside it, the description, and
// every section opening as a closable tab. No navigation tree and no compact bottom
// bar for this module. The `SECTION_BUILDERS` entry in `module-sections.ts` stays,
// because the tree on OTHER modules still lists these sections.
//
// Flat: seven sections plus Home fit the spiral. No editor or record routes: every
// link inside Expense goes to a section (with its query string), so no
// `editorRoutes` and no `openerSections`.

import type { ReactNode } from "react";
import { toSectionNodes } from "../../module-shell";
import { OneScreenShell } from "../../one-screen-shell";
import {
  EXPENSE_SECTIONS,
  EXPENSE_SECTION_ICONS,
  EXPENSE_SECTION_INFO,
  expenseSectionHref,
} from "./expense-sections";

const EXPENSE_MODULE_SLUG = "expense";

export function ExpenseShell({ children }: { children: ReactNode }) {
  return (
    <OneScreenShell
      slug={EXPENSE_MODULE_SLUG}
      fallbackName="Expense"
      fallbackIcon="wallet"
      iconNamespace="expense"
      sections={() =>
        toSectionNodes(
          EXPENSE_SECTIONS,
          EXPENSE_SECTION_INFO,
          EXPENSE_SECTION_ICONS,
          expenseSectionHref,
        )
      }
    >
      {children}
    </OneScreenShell>
  );
}
