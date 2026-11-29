// The Expense → Analysis use-case: one read of the transactions, then every
// deterministic analysis over the rows in memory.
//
// One read, not a query per step: each analysis is a single pass over a
// household's card history, and the Charts section already reads the whole table
// per page load. That is also why there is no cache table — there is nothing
// expensive enough to cache, and nothing to invalidate on import.
//
// Excluded categories (Settings → statistics exclusions: card payments, transfers)
// are dropped first, exactly as the Charts and Home screens drop them.

import type { ExpenseAnalysis, AnalysisRequest } from "./analysis-types";
import { categorySpikes, transactionOutliers } from "./analysis-anomalies";
import { buildInsights } from "./analysis-digest";
import { resolveAnalysisPeriod } from "./analysis-period";
import { detectRecurringCharges } from "./analysis-recurring";
import {
  compareWithTrailing,
  merchantLabels,
  monthlyTotalsByKey,
  topCategorySpend,
  topMerchantSpend,
} from "./analysis-spend";
import { categoryTrends, overallMonthlySeries } from "./analysis-trends";
import { currentMonth, monthsPresent } from "./month-breakdown";
import type { ExpenseRepository } from "./ports";
import { excludeCategoriesFromStats } from "./statistics";
import { latestMonth, monthOf } from "./trends";

export interface AnalyzeExpensesOptions {
  /** Categories left out of statistics — `ExpenseSettings.statsExcludedCategories`. */
  excludedCategories: readonly string[];
  /** The clock, injectable so tests and the CLI agree on "the last complete month". */
  now?: Date;
}

/** Builds the full Analysis payload for one request. */
export function analyzeExpenses(
  request: AnalysisRequest,
  // Only the one read it makes — so a test fake is a single method, and the
  // signature says this use-case never writes.
  repo: Pick<ExpenseRepository, "listTransactions">,
  options: AnalyzeExpensesOptions,
): ExpenseAnalysis {
  const transactions = excludeCategoriesFromStats(repo.listTransactions(), options.excludedCategories);

  const period = resolveAnalysisPeriod(request, {
    currentMonth: currentMonth(options.now),
    latestDataMonth: latestMonth(transactions),
  });

  const byCategory = monthlyTotalsByKey(transactions, (transaction) => transaction.categoryName);
  const allSpend = monthlyTotalsByKey(transactions, () => "").get("");
  const periodMonths = new Set(period.months);
  const periodCharges = transactions.filter((transaction) => {
    const month = monthOf(transaction.transactionDate);
    return transaction.amountCents > 0 && month !== undefined && periodMonths.has(month);
  }).length;
  const overall = compareWithTrailing("", "All spending", allSpend, period, periodCharges);

  const labels = merchantLabels(transactions);
  const topCategories = topCategorySpend(transactions, period);
  const topMerchants = topMerchantSpend(transactions, period);
  const trends = categoryTrends(byCategory, period.anchorMonth);
  const spikes = categorySpikes(byCategory, period);
  const outliers = transactionOutliers(transactions, period, labels);
  const recurring = detectRecurringCharges(transactions, period.anchorMonth, labels);

  return {
    period,
    availableMonths: monthsPresent(transactions),
    periodTotalCents: overall.periodTotalCents,
    periodMonthlyAverageCents: overall.periodMonthlyAverageCents,
    monthlyTotals: overallMonthlySeries(byCategory, period.anchorMonth),
    topCategories,
    topMerchants,
    categoryTrends: trends,
    categorySpikes: spikes,
    transactionOutliers: outliers,
    recurring,
    insights: buildInsights({
      period,
      overall,
      topCategories,
      categoryTrends: trends,
      categorySpikes: spikes,
      transactionOutliers: outliers,
      recurringCharges: recurring.charges,
    }),
  };
}
