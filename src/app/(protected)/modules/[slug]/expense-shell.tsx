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
//
// The hero row (2026-12-26, new_module_ui.md §1c): "1,240 transactions · latest dated
// 2 days ago · 12 awaiting rules" and "+ Add transaction", which opens Transactions with
// its Add card open (`?new=1`, read and then dropped by the view). No hero search:
// Transactions searches inside its grid, not through the URL.

import type { ReactNode } from "react";
import { Button } from "@/components/button";
import { describeExpenseGlance, getExpenseGlance } from "@/lib/expense";
import { todayIsoLocal } from "@/lib/shared/date";
import { deps } from "@/lib/wiring";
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
  const glance = getExpenseGlance(deps.expenseRepo, todayIsoLocal());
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
      heroSummary={describeExpenseGlance(glance)}
      heroPrimaryAction={
        // The label hides on a phone; the "+" stays, and title/aria-label say what it does.
        <Button
          href={`${expenseSectionHref("transactions")}?new=1`}
          size="sm"
          title="Add a transaction"
          ariaLabel="Add a transaction"
        >
          +<span className="max-lg:hidden"> Add transaction</span>
        </Button>
      }
    >
      {children}
    </OneScreenShell>
  );
}
