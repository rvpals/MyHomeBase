// Composes one Expense section inside the one-screen shell: a heading with the section's
// description, and the section's own view. Data is loaded per section
// rather than all at once, so opening the dashboard doesn't read every
// transaction, rule and mapping.
//
// A server component, so it can talk to `deps` directly and hand plain data to
// the client views.

import { listNamedMappings } from "@/lib/csv-import";
import {
  CARD_BALANCE_IMPORT_TYPE,
  buildCardUsageReport,
  cardUsageTrendRows,
  listCardBalances,
  analyzeExpenses,
  parseAnalysisRequest,
  countUnprocessed,
  excludeCategoriesFromStats,
  excludeCategoryTotals,
  listAccounts,
  listCategories,
  listRuleTypes,
  listRules,
  listTransactions,
  listVendors,
  mergeVendorsWithTotals,
  resolveExpenseSettings,
  totalsByCategory,
  vendorSpendTotals,
  vendorTotals,
} from "@/lib/expense";
import { listModuleSettingsFor } from "@/lib/module-settings";
import { getModuleBySlug } from "@/lib/modules";
import { deps } from "@/lib/wiring";
import { ExpenseAccountsView } from "./expense-accounts-view";
import { ExpenseAnalysisView } from "./expense-analysis-view";
import { ExpenseCardUsageView } from "./expense-card-usage-view";
import { ExpenseChartsView } from "./expense-charts-view";
import { ExpenseDashboardView } from "./expense-dashboard-view";
import { ExpenseImportView } from "./expense-import-view";
import { ExpenseInstructions } from "./expense-instructions";
import { EXPENSE_SECTION_INFO, type ExpenseSection } from "./expense-sections";
import { ExpenseShell } from "./expense-shell";
import { ExpenseRulesView } from "./expense-rules-view";
import { ExpenseSettingsView } from "./expense-settings-view";
import { ExpenseTransactionsView } from "./expense-transactions-view";
import { CollapsibleCard } from "@/components/collapsible-card";

const EXPENSE_MODULE_SLUG = "expense";
const TOP_SPENDER_COUNT = 10;

function loadSettings() {
  const expenseModule = getModuleBySlug(deps.moduleRepo, EXPENSE_MODULE_SLUG);
  return resolveExpenseSettings(
    expenseModule ? listModuleSettingsFor(deps.moduleSettingsRepo, expenseModule.id) : [],
  );
}

function SectionBody({
  section,
  prefillRuleName,
  prefillRuleDescription,
  prefillRulePattern,
  requestedGroupBy,
  requestedGroupKey,
  requestedDate,
  requestedDateWindowDays,
  requestedTab,
  requestedAnchor,
}: {
  section: ExpenseSection;
  prefillRuleName?: string;
  prefillRuleDescription?: string;
  prefillRulePattern?: string;
  requestedGroupBy?: string;
  requestedGroupKey?: string;
  requestedDate?: string;
  requestedDateWindowDays?: number;
  requestedTab?: string;
  requestedAnchor?: string;
}) {
  switch (section) {
    case "main": {
      const transactions = listTransactions(deps.expenseRepo);
      // Statistics skip the excluded categories; the work-queue counts below keep
      // reading every row so nothing needing attention disappears.
      const excluded = loadSettings().statsExcludedCategories;
      const statTransactions = excludeCategoriesFromStats(transactions, excluded);
      return (
        <ExpenseDashboardView
          totalCents={statTransactions.reduce((sum, transaction) => sum + transaction.amountCents, 0)}
          transactionCount={transactions.length}
          unprocessedCount={countUnprocessed(deps.expenseRepo)}
          uncategorisedCount={transactions.filter((t) => t.categoryName === "").length}
          toReconcileCount={transactions.filter((t) => t.status === "new").length}
          // The rows are already in hand, so roll them up here rather than
          // re-reading the table through totalsByVendor — same pure core either way.
          //
          // `vendorSpendTotals`, not `vendorTotals`: this is a "biggest spenders"
          // list, and the plain rollup invents vendors from statement prose on
          // payment and redemption lines ("ONLINE PAYMENT THANK YOU" -> ONLINE).
          // Those net negative, so the sign filter drops them.
          topVendors={vendorSpendTotals(statTransactions).slice(0, TOP_SPENDER_COUNT)}
          topCategories={excludeCategoryTotals(
            totalsByCategory(deps.expenseRepo),
            excluded,
          ).slice(0, TOP_SPENDER_COUNT)}
          categories={listCategories(deps.expenseRepo)}
          vendors={listVendors(deps.expenseRepo)}
        />
      );
    }

    case "transactions":
      return (
        <ExpenseTransactionsView
          transactions={listTransactions(deps.expenseRepo)}
          accounts={listAccounts(deps.expenseRepo)}
          categories={listCategories(deps.expenseRepo)}
          vendors={listVendors(deps.expenseRepo)}
          requestedGroupBy={requestedGroupBy}
          requestedGroupKey={requestedGroupKey}
          requestedDate={requestedDate}
          requestedDateWindowDays={requestedDateWindowDays}
        />
      );

    case "meta-data":
      return (
        <ExpenseAccountsView
          accounts={listAccounts(deps.expenseRepo)}
          categories={listCategories(deps.expenseRepo)}
          // Saved vendors merged with the ones derived from the transactions, so
          // a vendor that only exists on a statement can still be given an icon.
          vendors={mergeVendorsWithTotals(
            listVendors(deps.expenseRepo),
            vendorTotals(listTransactions(deps.expenseRepo)),
          )}
          ruleTypes={listRuleTypes(deps.expenseRepo)}
        />
      );

    case "charts": {
      // Read once and reused: the vendor rollup and the month-over-month cards
      // both walk the whole table, and this section previously read it twice.
      const excluded = loadSettings().statsExcludedCategories;
      const transactions = excludeCategoriesFromStats(listTransactions(deps.expenseRepo), excluded);
      return (
        <ExpenseChartsView
          totals={excludeCategoryTotals(totalsByCategory(deps.expenseRepo), excluded)}
          // Rolled up from the rows in hand rather than through totalsByVendor,
          // so the vendor chart doesn't cost a second read of the table.
          vendorTotals={vendorTotals(transactions)}
          // The trend cards roll up per month client-side. Pure functions over
          // rows the section already holds, so this costs no extra read.
          transactions={transactions}
          categories={listCategories(deps.expenseRepo)}
          vendors={listVendors(deps.expenseRepo)}
        />
      );
    }

    case "credit-card-usage": {
      const accounts = listAccounts(deps.expenseRepo);
      const entries = listCardBalances(deps.cardBalanceRepo);
      const report = buildCardUsageReport(entries, accounts);
      return (
        <ExpenseCardUsageView
          entries={entries}
          accounts={accounts}
          report={report}
          trendRows={cardUsageTrendRows(report)}
          namedMappings={listNamedMappings(deps.csvImportMappingRepo, CARD_BALANCE_IMPORT_TYPE)}
        />
      );
    }

    case "analysis":
      // ?tab= is the timeframe and ?anchor= the month — the app's existing
      // "which tab" and "which period" params. Invalid values fall back to the
      // defaults inside the library rather than 404ing a stale link.
      return (
        <ExpenseAnalysisView
          analysis={analyzeExpenses(
            parseAnalysisRequest({ timeframe: requestedTab, anchorMonth: requestedAnchor }),
            deps.expenseRepo,
            { excludedCategories: loadSettings().statsExcludedCategories },
          )}
        />
      );

    // Importing still *applies* the rules — that happens in the library
    // (`importExpenseCsv` / `runCleanupBatch`), not here. Only the editing UI
    // moved out, to the transaction-rules section.
    case "import":
      return (
        <ExpenseImportView
          accounts={listAccounts(deps.expenseRepo)}
          namedMappings={listNamedMappings(deps.csvImportMappingRepo, "Expense")}
        />
      );

    case "transaction-rules":
      return (
        <ExpenseRulesView
          rules={listRules(deps.expenseRepo)}
          categories={listCategories(deps.expenseRepo)}
          vendors={listVendors(deps.expenseRepo)}
          ruleTypes={listRuleTypes(deps.expenseRepo)}
          unprocessedCount={countUnprocessed(deps.expenseRepo)}
          prefillName={prefillRuleName}
          prefillDescription={prefillRuleDescription}
          prefillPattern={prefillRulePattern}
        />
      );

    case "settings":
      return (
        <ExpenseSettingsView
          settings={loadSettings()}
          categoryNames={listCategories(deps.expenseRepo).map((category) => category.name)}
        />
      );

    default:
      return null;
  }
}

export async function ExpenseSection({
  section,
  prefillRuleName,
  prefillRuleDescription,
  prefillRulePattern,
  requestedGroupBy,
  requestedGroupKey,
  requestedDate,
  requestedDateWindowDays,
  requestedTab,
  requestedAnchor,
}: {
  section: ExpenseSection;
  /**
   * From ?name= / ?description= / ?vendorDescription= — seeds a new rule so the
   * screen is linkable.
   */
  prefillRuleName?: string;
  prefillRuleDescription?: string;
  prefillRulePattern?: string;
  /**
   * From ?groupBy= / ?group= — opens the Transactions screen on one grouping
   * with one group expanded, which is how the Meta Data cards link through.
   */
  requestedGroupBy?: string;
  requestedGroupKey?: string;
  /**
   * From ?date= / ?days= — opens the Transactions screen with the day dialog
   * already showing what was spent around that date, across every card. This is
   * the entry point other modules link to; the Journal's entry viewer and
   * calendar build it with `expenseDateHref`.
   *
   * Left raw, like ?groupBy=: the view resolves the window with the library's
   * own function and shows the dialog's error line on a date it can't read, so a
   * stale or hand-mangled link lands on the Transactions screen rather than 404ing.
   */
  requestedDate?: string;
  requestedDateWindowDays?: number;
  /** From ?tab= — the Analysis timeframe (`1M`, `3M`, `6M`, `12M`, `YTD`). */
  requestedTab?: string;
  /** From ?anchor= — the Analysis period's last month (YYYY-MM). */
  requestedAnchor?: string;
}) {
  // Defensive: an unknown section would otherwise crash on info.label. The route
  // already validates, so this only catches a future caller getting it wrong.
  const info = EXPENSE_SECTION_INFO[section] ?? EXPENSE_SECTION_INFO.main;

  return (
    // The one-screen shell: the hero, the spin-out menu and the tabs, all placed
    // by `ExpenseShell`. See new_module_ui.md.
    <ExpenseShell>
      {/* The Home screen draws no title (the hero names the module) and has no
          controls row, so it starts straight at the Instruction card. */}
      {section !== "main" && (
        <>
          <h2 className="font-display text-2xl font-semibold text-ink">{info.label}</h2>
          <p className="mt-1 text-sm text-muted">{info.description}</p>
          <div className="mt-3 h-px w-full bg-line" />
        </>
      )}

      {/* Each section gets only the guidance that applies to it — the whole
          document above every screen was noise between the heading and the
          content. No top margin on Home, where nothing sits above it. */}
      <div className={section === "main" ? undefined : "mt-6"}>
        <CollapsibleCard title="Instruction">
          <ExpenseInstructions section={section} />
        </CollapsibleCard>
      </div>

      <div className="mt-6">
        <SectionBody
          section={section}
          prefillRuleName={prefillRuleName}
          prefillRuleDescription={prefillRuleDescription}
          prefillRulePattern={prefillRulePattern}
          requestedGroupBy={requestedGroupBy}
          requestedGroupKey={requestedGroupKey}
          requestedDate={requestedDate}
          requestedDateWindowDays={requestedDateWindowDays}
          requestedTab={requestedTab}
          requestedAnchor={requestedAnchor}
        />
      </div>
    </ExpenseShell>
  );
}
