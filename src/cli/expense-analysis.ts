// Prints the Expense → Analysis payload: the same `analyzeExpenses` call the web
// section makes, with the same statistics exclusions.
//
// Unlike the web screen, invalid flags are an error here rather than a silent
// fallback — someone typing a command wants to know their month was rejected.
import { analysisRequestSchema, analyzeExpenses, formatWholeDollars, resolveExpenseSettings } from "@/lib/expense";
import { formatCents } from "@/lib/shared/money";
import { listModuleSettingsFor } from "@/lib/module-settings";
import { getModuleBySlug } from "@/lib/modules";
import { deps } from "@/lib/wiring";
import { parseFlags } from "./parse-flags";

const JSON_FLAG = "--json";
const LIST_LIMIT = 5;

export function expenseAnalysisCommand(args: string[]): void {
  // `--json` takes no value, so pull it out before parseFlags pairs it with the
  // next argument.
  const asJson = args.includes(JSON_FLAG);
  const flags = parseFlags(args.filter((arg) => arg !== JSON_FLAG));

  const parsed = analysisRequestSchema.safeParse({
    timeframe: flags.timeframe?.toUpperCase(),
    anchorMonth: flags.month,
  });
  if (!parsed.success) {
    console.error(
      "Usage: expense-analysis [--timeframe 1M|3M|6M|12M|YTD] [--month YYYY-MM] [--json]\n" +
        parsed.error.issues.map((issue) => `  ${issue.path.join(".")}: ${issue.message}`).join("\n"),
    );
    process.exitCode = 1;
    return;
  }

  const expenseModule = getModuleBySlug(deps.moduleRepo, "expense");
  const excludedCategories = resolveExpenseSettings(
    expenseModule ? listModuleSettingsFor(deps.moduleSettingsRepo, expenseModule.id) : [],
  ).statsExcludedCategories;

  const analysis = analyzeExpenses(parsed.data, deps.expenseRepo, { excludedCategories });

  if (asJson) {
    console.log(JSON.stringify(analysis, null, 2));
    return;
  }

  const { period, recurring } = analysis;
  console.log(`Expense analysis — ${period.timeframe}, ${period.label}`);
  console.log(
    `  Spent ${formatCents(analysis.periodTotalCents)}` +
      (period.months.length > 1 ? ` (${formatWholeDollars(analysis.periodMonthlyAverageCents)}/month)` : ""),
  );
  console.log(
    `  Recurring: ${recurring.activeCount} active, ${formatCents(recurring.monthlyBurnCents)}/month, ` +
      `${formatCents(recurring.annualBurnCents)}/year`,
  );

  console.log(`\nFindings (${analysis.insights.length}):`);
  for (const insight of analysis.insights) {
    console.log(`  [${insight.severity.padEnd(7)}] ${insight.description}`);
  }

  console.log(`\nTop ${LIST_LIMIT} categories:`);
  for (const row of analysis.topCategories.slice(0, LIST_LIMIT)) {
    console.log(`  ${formatCents(row.periodTotalCents).padStart(12)}  ${row.label || "(uncategorised)"}`);
  }

  console.log(`\nTop ${LIST_LIMIT} merchants:`);
  for (const row of analysis.topMerchants.slice(0, LIST_LIMIT)) {
    console.log(`  ${formatCents(row.periodTotalCents).padStart(12)}  ${row.label}  (${row.transactionCount} charge(s))`);
  }
}
