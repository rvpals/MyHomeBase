// Expense on the two-tier shell — the fourth module migrated off `TreeNav`.
//
// Everything every module shares — the reader, the tree, the compact bar, the
// background picture — is `ModuleShell`. This file supplies only what is Expense's
// own: its slug, fallbacks, icon namespace and flat section list.

import type { ReactNode } from "react";
import { ModuleShell, toSectionNodes } from "../../module-shell";
import {
  EXPENSE_SECTIONS,
  EXPENSE_SECTION_ICONS,
  EXPENSE_SECTION_INFO,
  expenseSectionHref,
} from "./expense-sections";

const EXPENSE_MODULE_SLUG = "expense";

export async function ExpenseShell({ children }: { children: ReactNode }) {
  return (
    <ModuleShell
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
    </ModuleShell>
  );
}
