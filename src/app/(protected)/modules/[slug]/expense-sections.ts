// The Expense module's section list and metadata.
//
// Deliberately NOT a "use client" module: server components (the section pages
// and the shell) read these values directly. Exporting them from the client
// nav module instead would hand the server client-reference proxies rather than
// the real objects, so a lookup like EXPENSE_SECTION_INFO[section] would come
// back undefined.

export const EXPENSE_SECTIONS = [
  "main",
  "transactions",
  "meta-data",
  "charts",
  "credit-card-usage",
  "analysis",
  "import",
  "transaction-rules",
  "settings",
] as const;

export type ExpenseSection = (typeof EXPENSE_SECTIONS)[number];

export function isExpenseSection(value: string): value is ExpenseSection {
  return (EXPENSE_SECTIONS as readonly string[]).includes(value);
}

/** Title and one-line description, used in the nav and as the page heading. */
export const EXPENSE_SECTION_INFO: Record<ExpenseSection, { label: string; description: string }> = {
  main: {
    label: "Home screen",
    description: "At-a-glance totals and what still needs your attention.",
  },
  transactions: {
    label: "Transactions",
    description: "Browse, search and edit every transaction, or add one by hand.",
  },
  "meta-data": {
    label: "Meta Data",
    description:
      "The credit cards, categories and rule types everything else refers to.",
  },
  charts: {
    label: "Charts",
    description: "Where the money went, by category — and how this month compares to last.",
  },
  "credit-card-usage": {
    label: "Credit Card Usage",
    description:
      "What each card's statement says is due, recorded once a month — totals by month and the trend.",
  },
  analysis: {
    label: "Analysis",
    description:
      "Spikes, steady rises, subscriptions and price hikes — worked out from your own history.",
  },
  import: {
    label: "Import Transaction",
    description: "Bring in statement CSVs. The rules that tidy them up live in Transaction Rules.",
  },
  "transaction-rules": {
    label: "Transaction Rules",
    description: "The post-import rules that fill in vendor, category, status and notes.",
  },
  settings: {
    label: "Settings",
    description: "Automatic import folder and how often it runs.",
  },
};

/** Section → nav icon key, resolved by TreeIcon. */
export const EXPENSE_SECTION_ICONS: Record<ExpenseSection, string> = {
  main: "grid",
  transactions: "list",
  "meta-data": "database",
  charts: "chart",
  "credit-card-usage": "chart",
  analysis: "search",
  import: "upload",
  "transaction-rules": "clip",
  settings: "sliders",
};

const BASE_PATH = "/modules/expense";

/** The dashboard is the module root; every other section is a child route. */
export function expenseSectionHref(section: ExpenseSection): string {
  return section === "main" ? BASE_PATH : `${BASE_PATH}/${section}`;
}

/**
 * A link to the Transactions section with one group already open — what the Meta
 * Data cards use, so clicking a card, category or vendor lands on just its rows.
 *
 * The grouping and the group key travel in the URL rather than in client state so
 * the result is a real address: bookmarkable, shareable, and surviving a refresh
 * or the back button. Same reasoning as the Journal's ?filter=.
 *
 * `groupKey` comes from the matching helper in `@/lib/expense` (`accountGroupKey`
 * and friends) — don't hand-build the string here, or this and the grouping can
 * drift apart and every link quietly opens nothing.
 */
export function expenseGroupHref(groupBy: string, groupKey: string): string {
  const params = new URLSearchParams({ groupBy, group: groupKey });
  return `${expenseSectionHref("transactions")}?${params.toString()}`;
}

/**
 * A link to the Analysis section for one timeframe ending on one month.
 *
 * `?tab=` and `?anchor=` are the app's existing "which tab" and "which period"
 * params, not new names for the same ideas. Either is omitted when absent, so the
 * bare section URL opens on the library's defaults (1M, last complete month).
 */
export function expenseAnalysisHref(timeframe?: string, anchorMonth?: string): string {
  const params = new URLSearchParams();
  if (timeframe) params.set("tab", timeframe);
  if (anchorMonth) params.set("anchor", anchorMonth);
  const query = params.toString();
  return `${expenseSectionHref("analysis")}${query ? `?${query}` : ""}`;
}

/**
 * A link to the Transactions section landing with the day dialog already open —
 * what the Journal's entry viewer and calendar link through to, and what the
 * dialog's own "Open in Expense" footer button points at.
 *
 * The one place this URL is built. Other modules call it rather than assembling
 * `?date=` themselves, for the reason `expenseGroupHref` exists: a hand-built
 * string in another module's folder is a link that goes quietly dead the next
 * time this section's params change, with nothing to grep for.
 *
 * `?date=` is the app-wide param meaning "the day this screen is showing" — the
 * same one the Journal calendar and the Classroom attendance report read, not a
 * second name for the same idea. `?days=` is omitted when it matches the
 * module's default, so the common link stays short.
 */
export function expenseDateHref(date: string, days?: number): string {
  const params = new URLSearchParams({ date });
  if (days !== undefined) params.set("days", String(days));
  return `${expenseSectionHref("transactions")}?${params.toString()}`;
}
