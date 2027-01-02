// Command router: argv -> command. Peer of src/app — same use-cases, different I/O.
// Register commands here as they're added; each command is a thin adapter that
// parses args, validates with the module's zod schema, calls a lib use-case, and prints.
import { attendanceReportCommand } from "./attendance-report";
import { changeChecksCommand } from "./change-checks";
import { colorThemesCommand } from "./color-themes";
import { computeAnalyticsCommand } from "./compute-analytics";
import { createCsvAnalyticsEntryCommand } from "./create-csv-analytics-entry";
import { createUserCommand } from "./create-user";
import { csvBulkEditCommand } from "./csv-bulk-edit";
import { csvSourceStatsCommand } from "./csv-source-stats";
import { csvViewsCommand } from "./csv-views";
import { deleteCsvAnalyticsEntryCommand } from "./delete-csv-analytics-entry";
import { deploymentsCommand } from "./deployments";
import { expenseAnalysisCommand } from "./expense-analysis";
import { expenseTopSpendersCommand } from "./expense-top-spenders";
import { explainRuleCommand } from "./explain-rule";
import { expenseCreateRuleCommand } from "./expense-create-rule";
import { exportPortfolioCommand } from "./export-portfolio";
import { consultTickerCommand } from "./consult-ticker";
import { normalizeIconOverridesCommand } from "./normalize-icon-overrides";
import { resizeCarouselImagesCommand } from "./resize-carousel-images";
import { chessCommand } from "./chess";
import { gameSavesCommand } from "./game-saves";
import { gameScoresCommand } from "./game-scores";
import { pictionaryWordsCommand } from "./pictionary-words";
import { favPhotosCommand } from "./fav-photos";
import { browsePhotosCommand } from "./browse-photos";
import { exhibitionsCommand } from "./exhibitions";
import { walkthroughQualityCommand } from "./walkthrough-quality";
import { homeUrlCommand } from "./home-url";
import { checkDependenciesCommand } from "./check-dependencies";
import { checkR18Command } from "./check-r18";
import { favoriteQuotesCommand } from "./favorite-quotes";
import { importCsvFilesCommand } from "./import-csv-files";
import { importJournalCsvCommand } from "./import-journal-csv";
import { importRecipesCsvCommand } from "./import-recipes-csv";
import { importProductsCsvCommand } from "./import-products-csv";
import { importCardBalancesCsvCommand } from "./import-card-balances-csv";
import { importJournalIcsCommand } from "./import-journal-ics";
import { journalCalendarCommand } from "./journal-calendar";
import { journalCombosCommand } from "./journal-combos";
import { journalPersonsCommand } from "./journal-persons";
import { journalDraftCommand } from "./journal-draft";
import { journalCloneCommand } from "./journal-clone";
import { journalBulkEditCommand } from "./journal-bulk-edit";
import { journalSameDateCommand } from "./journal-same-date";
import { journalRandomCommand } from "./journal-random";
import { journalTaxonomyCommand } from "./journal-taxonomy";
import { journalTopicsCommand } from "./journal-topics";
import { journalReportsCommand } from "./journal-reports";
import { journalTemplatesCommand } from "./journal-templates";
import { listCsvAnalyticsCommand } from "./list-csv-analytics";
import { listScheduledJobsCommand } from "./list-scheduled-jobs";
import { listUsersCommand } from "./list-users";
import { magicPlaylistCommand } from "./magic-playlist";
import { marketIndexesCommand } from "./market-indexes";
import { cullingCommand } from "./culling";
import { photoMagicCommand } from "./photo-magic";
import { playQueueCommand } from "./play-queue";
import { musicLibraryCommand, scanMusicCommand } from "./scan-music";
import { refreshPositionsCommand } from "./refresh-positions";
import { messagesCommand } from "./messages";
import { systemLogCommand } from "./system-log";
import { ipListsCommand } from "./ip-lists";
import { tickerMonitorsCommand } from "./ticker-monitors";
import { watchListsCommand } from "./watch-lists";
import { runDataBackupCommand } from "./run-data-backup";
import { runHelloWorldCommand } from "./run-hello-world";
import { runScheduledRefreshCommand } from "./run-scheduled-refresh";
import { setPasswordCommand } from "./set-password";
import { setStartupMessageCommand } from "./set-startup-message";
import { browseCsvCommand } from "./browse-csv";
import { browseSqliteCommand } from "./browse-sqlite";
import { cameraRollSortCommand } from "./camera-roll-sort";
import { fileCenterCommand } from "./file-center";
import { intakeWithMetadataCommand } from "./video-intake-metadata";
import { videoPrepCommand } from "./video-prep";
import { savedSqlCommand } from "./saved-sql";
import { menuItemsCommand } from "./menu-items";
import { toolbarsCommand } from "./toolbars";
import { tableUsageCommand } from "./table-usage";
import { hsaCommand } from "./hsa";
import { recipesCommand } from "./recipes";
import { productsCommand } from "./products";
import { examsCommand } from "./exams";
import { takeAttendanceCommand } from "./take-attendance";
import { clipsCommand } from "./clips";
import { codeLibraryCommand } from "./code-library";
import { documentsBackfillHashesCommand } from "./documents-backfill-hashes";
import { documentsDuplicatesCommand } from "./documents-duplicates";
import { documentsCombosCommand } from "./documents-combos";
import { documentsTemplatesCommand } from "./documents-templates";
import { documentsIndexTextCommand } from "./documents-index-text";
import { listDocumentsCommand } from "./list-documents";
import { videoLibraryCommand } from "./video-library";
import { videoLibraryCombosCommand } from "./video-library-combos";
import { todoCommand } from "./todo";
import { taxLotsCommand } from "./tax-lots";
import { tbillsCommand } from "./t-bills";
import { importTbillsCsvCommand } from "./import-tbills-csv";
import { simulateTickerCommand } from "./simulate-ticker";
import { tickerOverviewCommand } from "./ticker-overview";
import { calculatorCommand } from "./calculator";
import { scratchpadCommand } from "./scratchpad";
import { userPreferencesCommand } from "./user-preferences";

type Command = (args: string[]) => Promise<void> | void;

const commands: Record<string, Command> = {
  "create-user": createUserCommand,
  "set-password": setPasswordCommand,
  "list-users": listUsersCommand,
  "refresh-positions": refreshPositionsCommand,
  "ticker-monitors": tickerMonitorsCommand,
  "watch-lists": watchListsCommand,
  messages: messagesCommand,
  "system-log": systemLogCommand,
  "ip-lists": ipListsCommand,
  "run-data-backup": runDataBackupCommand,
  "run-hello-world": runHelloWorldCommand,
  "run-scheduled-refresh": runScheduledRefreshCommand,
  "list-scheduled-jobs": listScheduledJobsCommand,
  "compute-analytics": computeAnalyticsCommand,
  "list-csv-analytics": listCsvAnalyticsCommand,
  "create-csv-analytics-entry": createCsvAnalyticsEntryCommand,
  "delete-csv-analytics-entry": deleteCsvAnalyticsEntryCommand,
  "csv-views": csvViewsCommand,
  "csv-bulk-edit": csvBulkEditCommand,
  "import-csv-files": importCsvFilesCommand,
  "csv-source-stats": csvSourceStatsCommand,
  "import-journal-csv": importJournalCsvCommand,
  "import-recipes-csv": importRecipesCsvCommand,
  "import-products-csv": importProductsCsvCommand,
  "import-card-balances-csv": importCardBalancesCsvCommand,
  "import-journal-ics": importJournalIcsCommand,
  "journal-bulk-edit": journalBulkEditCommand,
  "journal-calendar": journalCalendarCommand,
  "journal-clone": journalCloneCommand,
  "journal-combos": journalCombosCommand,
  "journal-persons": journalPersonsCommand,
  "journal-draft": journalDraftCommand,
  "journal-same-date": journalSameDateCommand,
  "journal-random": journalRandomCommand,
  "journal-taxonomy": journalTaxonomyCommand,
  "journal-topics": journalTopicsCommand,
  "journal-reports": journalReportsCommand,
  "journal-templates": journalTemplatesCommand,
  "expense-top-spenders": expenseTopSpendersCommand,
  "expense-analysis": expenseAnalysisCommand,
  "export-portfolio": exportPortfolioCommand,
  "consult-ticker": consultTickerCommand,
  "explain-rule": explainRuleCommand,
  "expense-create-rule": expenseCreateRuleCommand,
  "normalize-icon-overrides": normalizeIconOverridesCommand,
  "resize-carousel-images": resizeCarouselImagesCommand,
  "ticker-overview": tickerOverviewCommand,
  "simulate-ticker": simulateTickerCommand,
  "market-indexes": marketIndexesCommand,
  "favorite-quotes": favoriteQuotesCommand,
  "color-themes": colorThemesCommand,
  "fav-photos": favPhotosCommand,
  "browse-photos": browsePhotosCommand,
  exhibitions: exhibitionsCommand,
  "walk-quality": walkthroughQualityCommand,
  "home-url": homeUrlCommand,
  "check-dependencies": checkDependenciesCommand,
  "check-r18": checkR18Command,
  chess: chessCommand,
  "game-saves": gameSavesCommand,
  "game-scores": gameScoresCommand,
  "pictionary-words": pictionaryWordsCommand,
  "set-startup-message": setStartupMessageCommand,
  deployments: deploymentsCommand,
  "change-checks": changeChecksCommand,
  "user-preferences": userPreferencesCommand,
  calculator: calculatorCommand,
  scratchpad: scratchpadCommand,
  recipes: recipesCommand,
  products: productsCommand,
  hsa: hsaCommand,
  clips: clipsCommand,
  "code-library": codeLibraryCommand,
  "list-documents": listDocumentsCommand,
  "video-library": videoLibraryCommand,
  "video-library-combos": videoLibraryCombosCommand,
  "documents-backfill-hashes": documentsBackfillHashesCommand,
  "documents-duplicates": documentsDuplicatesCommand,
  "documents-templates": documentsTemplatesCommand,
  "documents-combos": documentsCombosCommand,
  "documents-index-text": documentsIndexTextCommand,
  todo: todoCommand,
  "take-attendance": takeAttendanceCommand,
  exams: examsCommand,
  "attendance-report": attendanceReportCommand,
  "scan-music": scanMusicCommand,
  "music-library": musicLibraryCommand,
  "magic-playlist": magicPlaylistCommand,
  "photo-magic": photoMagicCommand,
  culling: cullingCommand,
  "play-queue": playQueueCommand,
  "tax-lots": taxLotsCommand,
  "t-bills": tbillsCommand,
  "import-tbills-csv": importTbillsCsvCommand,
  "browse-sqlite": browseSqliteCommand,
  "browse-csv": browseCsvCommand,
  "camera-roll-sort": cameraRollSortCommand,
  "file-center": fileCenterCommand,
  "video-prep": videoPrepCommand,
  "intake-with-metadata": intakeWithMetadataCommand,
  "saved-sql": savedSqlCommand,
  "table-usage": tableUsageCommand,
  "menu-items": menuItemsCommand,
  toolbars: toolbarsCommand,
};

async function main(argv: string[]) {
  const [name, ...args] = argv;
  const command = name ? commands[name] : undefined;

  if (!command) {
    console.error(`Unknown command: ${name ?? "(none)"}`);
    console.error(`Available commands: ${Object.keys(commands).join(", ") || "(none registered)"}`);
    process.exitCode = 1;
    return;
  }

  await command(args);
}

main(process.argv.slice(2));
