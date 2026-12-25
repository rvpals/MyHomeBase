// The Investments module's section list and metadata.
//
// Deliberately NOT a "use client" module: server components (the section pages
// and the shell) read these values directly. Exporting them from the client nav
// module instead would hand the server client-reference proxies rather than the
// real objects, so a lookup like STOCK_SECTION_INFO[section] would come back
// undefined. Same reasoning as expense-sections.ts.

import type { TreeIconConcept } from "@/lib/icons/tree-icon-names";

// In group order (`STOCK_GROUPS` below): the tree draws a group heading per run of
// consecutive sections sharing a label, so an interleaved order would repeat a heading.
export const STOCK_SECTIONS = [
  "main",
  // Portfolio
  "positions",
  "transactions",
  "accounts",
  "tax-lots",
  "t-bill",
  "import",
  // Research
  "watch-test",
  "charts",
  "heat-map",
  "ai-export",
  "settings",
] as const;

export type StockSection = (typeof STOCK_SECTIONS)[number];

export function isStockSection(value: string): value is StockSection {
  return (STOCK_SECTIONS as readonly string[]).includes(value);
}

/** Title and one-line description, used in the nav and as the page heading. */
export const STOCK_SECTION_INFO: Record<StockSection, { label: string; description: string }> = {
  main: {
    label: "Dashboard",
    description: "Portfolio value, today's move, total return and where the money sits.",
  },
  positions: {
    label: "Positions",
    description: "Every holding, with cost basis and gain — add, edit or refresh prices.",
  },
  transactions: {
    label: "Transactions",
    description: "The buy and sell history behind those positions.",
  },
  accounts: {
    label: "Account Performance",
    description: "Brokerage accounts and their value over time.",
  },
  "watch-test": {
    label: "Watch & Test",
    description: "Watch lists, next-day signals, and what-if backtests on any ticker.",
  },
  charts: {
    label: "Chart & Analysis",
    description: "Volatility, correlation and Sharpe ratio across the portfolio.",
  },
  "heat-map": {
    label: "Heat Map",
    description:
      "Every held, watched and favorite ticker by hour, month or year — who's moving, and on how much volume.",
  },
  "tax-lots": {
    label: "Tax Lots",
    description:
      "Split-adjusted purchase lots, their return and CAGR, and which are long-term.",
  },
  "t-bill": {
    label: "T-Bill",
    description:
      "US Treasury Bill purchases — what each one cost, what it paid out, and the yield it earned.",
  },
  "ai-export": {
    label: "Export for AI Analysis",
    description:
      "Package the portfolio as an AI-ready prompt — holdings, weights and returns, with account names stripped.",
  },
  import: {
    label: "CSV Import",
    description: "Define a reusable mapping per broker export, then import with it.",
  },
  settings: {
    label: "Configuration",
    description: "Thresholds the next-day scan uses to decide what's worth flagging.",
  },
};

/** Section → nav icon key, resolved by TreeIcon. */
export const STOCK_SECTION_ICONS: Record<StockSection, string> = {
  main: "grid",
  positions: "list",
  transactions: "history",
  accounts: "database",
  "watch-test": "stock-quote",
  charts: "chart",
  "heat-map": "grid",
  "tax-lots": "history",
  "t-bill": "money",
  "ai-export": "quote",
  import: "upload",
  settings: "sliders",
};

/**
 * Eleven sections besides the Dashboard, in two groups (Min, 2026-12-24, when the module
 * moved to the one-screen UI: past the ~9 a flat spin-out menu holds):
 *
 *   Portfolio — positions, transactions, accounts, tax-lots, t-bill, import  (what you own and how it got there)
 *   Research  — watch-test, charts, heat-map, ai-export, settings             (tickers and the portfolio, studied)
 *
 * `main` is in neither: it is the pinned tab on the menu and the module root on the
 * tree, above both headings. Group headings are labels, not destinations. The ids are
 * permanent: each derives an icon slot id (`stock_section_<id>`).
 */
export const STOCK_GROUPS = [
  {
    id: "portfolio-group",
    label: "Portfolio",
    hint: "What you own and how it got there.",
    icon: "money",
    sections: ["positions", "transactions", "accounts", "tax-lots", "t-bill", "import"],
  },
  {
    id: "research-group",
    label: "Research",
    hint: "Tickers and the portfolio, studied.",
    icon: "chart",
    sections: ["watch-test", "charts", "heat-map", "ai-export", "settings"],
  },
] as const satisfies readonly {
  id: string;
  label: string;
  hint: string;
  icon: TreeIconConcept;
  sections: readonly StockSection[];
}[];

/** Each section's group label, for the desktop tree (which draws groups as labels). */
export const STOCK_GROUP_LABELS: Partial<Record<StockSection, string>> = Object.fromEntries(
  STOCK_GROUPS.flatMap((group) => group.sections.map((section) => [section, group.label])),
);

const BASE_PATH = "/modules/investments";

/** The dashboard is the module root; every other section is a child route. */
export function stockSectionHref(section: StockSection): string {
  return section === "main" ? BASE_PATH : `${BASE_PATH}/${section}`;
}
