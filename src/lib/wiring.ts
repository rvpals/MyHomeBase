// Composition root: builds real dependencies (repositories, clients) and hands them
// to use-cases. Both src/app and src/cli import `deps` from here — never construct a
// repository directly in a presentation file.
import path from "node:path";
import Database from "better-sqlite3";
import { SqliteAttendanceRepository } from "./attendance/repository";
import { parseAdminOnlySignupOverride } from "./user/signup-settings";
import { SqliteExamRepository } from "./exam/repository";
import { LibraryQrIdentity } from "./exam/qr-adapter";
import { SharpSheetImageProcessor } from "./exam/sheet-image-processor";
import { SqliteAuthEventRepository } from "./auth-events/repository";
import {
  SqliteIpAllowlistRepository,
  SqliteIpBlacklistRepository,
  SqliteSiteVisitRepository,
} from "./site-visits/repository";
import { SqliteSessionRepository } from "./auth/repository";
import { GoogleAuthClient } from "./auth/google-client";
import type { GoogleOAuthClient } from "./auth/ports";
import { FileBuildIdRepository } from "./app-version/repository";
import { FileChangeHistoryRepository } from "./change-history/repository";
import { SqliteChangeCheckRepository } from "./change-history/check-repository";
import { SqliteColorThemeRepository } from "./color-themes/repository";
import { SqliteCsvAnalyticsRepository } from "./csv-analytics/repository";
import { SqliteCsvImportMappingRepository } from "./csv-import/repository";
import { SqliteCardFrameRepository } from "./card-frame/repository";
import { SqliteDashboardTextureRepository } from "./dashboard-texture/repository";
import { SqliteDeploymentRepository } from "./deployments/repository";
import { SqliteModuleTextureRepository } from "./module-texture/repository";
import { SqliteDailyQuoteRepository } from "./daily-quote/repository";
import { FileFeatureListRepository } from "./feature-list/repository";
import { FileComponentListRepository } from "./component-list/repository";
import { NodeCsvFolder } from "./expense/csv-folder";
import { SqliteExpenseRepository } from "./expense/repository";
import { SqliteCardBalanceRepository } from "./expense/card-usage-repository";
import { SqliteCalculatorHistoryRepository } from "@/lib/calculator";
import {
  SqliteNoteCategoryRepository,
  SqliteScratchpadRepository,
} from "@/lib/scratchpad";
import { SqliteClipsRepository } from "./clips/repository";
import { SqliteCodeLibraryRepository } from "./code-library/repository";
import { SharpClipImageProcessor } from "./clips/image-processor";
import { SqliteDocumentsRepository } from "./documents/repository";
import { NodeDocumentFileStore } from "./documents/file-store";
import { SqliteVideoLibraryRepository } from "./video-library/repository";
import { SqliteLibraryRoomSettingsRepository } from "./video-library/library-room-settings-repository";
import { NodeVideoLibraryFileStore } from "./video-library/file-store";
import { SharpVideoImageProcessor } from "./video-library/image-processor";
import { FfmpegFrameGrabber } from "./video-library/ffmpeg-frame-grabber";
import type { VideoFrameGrabber } from "./video-library/ports";
import {
  SqliteChessResultRepository,
  SqliteChessSaveRepository,
  SqliteGamesRepository,
  SqlitePictionarySeenRepository,
  SqlitePictionaryWordRepository,
  SqliteSavedRunRepository,
} from "./games/repository";
import { SqliteHouseholdRepository } from "./household/repository";
import { SqliteHsaRepository } from "./household/hsa-repository";
import { SqliteProductRepository } from "./household/product-repository";
import { NodeBackupFileStore } from "./backup/file-store";
import { SqliteDatabaseSnapshotter } from "./backup/sqlite-snapshotter";
import { NodeReceiptFileStore } from "./household/receipt-store";
import { buildGzippedZip } from "./zip/gzip";
import { NominatimGeocodingClient } from "./geocoding/nominatim-client";
import { OpenMeteoWeatherClient } from "./weather/open-meteo-client";
import { SqliteInvestmentAccountRepository } from "./investment-accounts/repository";
import { SharpIconImageProcessor } from "./icons/image-processor";
import { SqliteIconOverridesRepository } from "./icons/repository";
import { SqliteJournalRepository } from "./journal/repository";
import { SqliteJournalPersonRepository } from "./journal/person-repository";
import { SqliteJournalDraftRepository } from "./journal/draft-repository";
import { HttpCalendarFeedClient } from "./journal/http-calendar-feed-client";
import { SqliteSavedLocationRepository as SqliteSysLocationRepository } from "./sys-locations/repository";
import { SqliteJournalReportRepository } from "./journal-reports/repository";
import { NodePhotoFileStore } from "./journal-photos/file-store";
import { SharpPhotoThumbnailRenderer } from "./journal-photos/thumbnail-renderer";
import { SharpImageLibProbe } from "./code-test/image-lib-probe";
import { createDependencyProbes, describeRuntime } from "./code-test/dependency-probes";
import { NodeVrVideoFileStore } from "./code-test/vr-video-store";
import { NodeR18Network } from "./code-test/r18-network";
import { defaultCheckSources } from "./code-test/r18-check";
import { createConcurrencyLimit } from "./shared/concurrency";
import { YahooFinanceClient } from "./market-data/yahoo-finance-client";
import { SqliteMenuItemOverrideRepository } from "./menu-items/repository";
import { SqliteToolbarRepository } from "./toolbars/repository";
import { SqliteModuleSettingsRepository } from "./module-settings/repository";
import { SharpCarouselImageProcessor } from "./modules/carousel-image-processor";
import { SqliteModuleRepository } from "./modules/repository";
import { LrclibLyricsClient } from "./music/lrclib-client";
import { SongfactsStoryClient } from "./music/songfacts-client";
import { YouTubeVideoClient } from "./youtube";
import { NodeMusicFileStore } from "./music/file-store";
import { MusicMetadataReader } from "./music/metadata-reader";
import { SqliteMusicRepository } from "./music/repository";
import {
  SqliteMagicCandidateSource,
  SqliteMagicListRepository,
} from "./music-magic/repository";
import { SqliteScheduledRunRepository } from "./scheduled-jobs/repository";
import { SqliteSettingsRepository } from "./settings/repository";
import { resolveHttpTimeoutMs } from "./settings/http-timeout";
import { SqliteAppStateRepository } from "./app-state/repository";
import { SqliteSystemLogRepository, createSystemLogger } from "./system-log";
import { withSystemLog } from "./scheduled-jobs/logged-repository";
import { SqliteSavedQueryRepository, SqliteSqlExplorerRepository } from "./sql-explorer/repository";
import { BetterSqliteForeignDatabaseReader } from "./sqlite-browser/foreign-db";
import { NodeSqliteFileStore } from "./sqlite-browser/file-store";
import { SqliteUploadedDatabaseRepository } from "./sqlite-browser/repository";
import { BetterSqliteCsvTableStore } from "./csv-file-browser/csv-table-store";
import { NodeCsvFileStore } from "./csv-file-browser/file-store";
import { SqliteUploadedCsvFileRepository } from "./csv-file-browser/repository";
import { SqliteTodoCategoryRepository, SqliteTodoItemRepository } from "./todo/repository";
import { NodeCameraRollFileStore } from "./camera-roll/file-store";
import { SqliteCameraRollFavoriteRepository } from "./camera-roll/favorites-repository";
import { NodeFileCenterFileStore } from "./file-center/file-store";
import { SqliteFileCenterFavoriteRepository } from "./file-center/favorites-repository";
import {
  FallbackMovieSource,
  FetchMetadataHttp,
  Jav321Source,
  JavbusSource,
  LibredmmSource,
  R18DevSource,
} from "./video-metadata";
import { NodeVideoPrepFileStore } from "./video-prep/file-store";
import { createImageFetcher } from "./video-prep/images";
import type { VideoPrepDeps } from "./video-prep";
import { SqliteStockAnalyticsRepository } from "./stock-analytics/repository";
import { SqliteDailySnapshotRepository } from "./stock-daily-snapshot/repository";
import { SqliteStockPositionRepository } from "./stock-positions/repository";
import { SqliteStockWatchListRepository } from "./stock-watchlist/repository";
import { SqliteTaxLotRepository } from "./tax-lots/repository";
import { SqliteTBillRepository } from "./treasury-bills/repository";
import { RealSystemInfoRepository } from "./system-info/repository";
import { YahooTickerNewsClient } from "./ticker-news/yahoo-news-client";
import { FmpTickerLogoClient } from "./ticker-logos/fmp-logo-client";
import { SearchingVendorLogoClient } from "./vendor-logos/searching-vendor-logo-client";
import { DuckDuckGoVendorDomainClient } from "./vendor-logos/duckduckgo-domain-client";
import { GoogleFaviconIconClient } from "./vendor-logos/google-favicon-icon-client";
import { SqliteAlbumRepository } from "./albums/repository";
import { SqliteExhibitionRepository } from "./exhibitions/repository";
import { ShareAttemptLimiter } from "./exhibitions/sharing";
import {
  SqliteMagicScanRunRepository,
  SqlitePhotoIndexRepository,
  SqlitePhotoMagicListRepository,
} from "./photo-magic/repository";
import { SqliteFavPhotoRepository } from "./fav-photos/repository";
import { SqliteMessageRepository } from "./messages/repository";
import { SqliteTickerFavoriteRepository } from "./ticker-favorites/repository";
import { SqliteTickerLogoRepository } from "./ticker-logos/repository";
import { SqliteTickerMonitorRepository } from "./ticker-monitors/repository";
import { SqliteIndexLogoRepository } from "./index-logos/repository";
import { SqliteTickerRiskCacheRepository } from "./ticker-overview/repository";
import { SqliteTickerProfileRepository } from "./ticker-profiles/repository";
import { YahooTickerProfileClient } from "./ticker-profiles/yahoo-profile-client";
import { SqliteUserPreferencesRepository } from "./user-preferences/repository";
import { SqliteUserShortcutsRepository } from "./user-shortcuts/repository";
import { SqliteUserRepository } from "./user/repository";

// Tools → Video Library Preparation (2026-12-22; fallback sources 2026-12-23). ONE HTTP
// client PER SOURCE, each with its own one-request-per-second gap, so one site's
// backoff never slows another; the cover downloads (DMM's and the sources' image
// hosts) have their own. Built once, at module load. The Code Tester check uses these
// same clients, so it sends exactly what a run sends.
const videoMetadataClients = {
  r18dev: new FetchMetadataHttp(1000),
  libredmm: new FetchMetadataHttp(1000),
  javbus: new FetchMetadataHttp(1000),
  jav321: new FetchMetadataHttp(1000),
  covers: new FetchMetadataHttp(1000),
};
const videoPrepDeps: VideoPrepDeps = {
  files: new NodeVideoPrepFileStore(),
  // r18.dev first (English titles); then libredmm, JavBus (English pages), Jav321.
  source: new FallbackMovieSource([
    new R18DevSource(videoMetadataClients.r18dev),
    new LibredmmSource(videoMetadataClients.libredmm),
    new JavbusSource(videoMetadataClients.javbus, "en"),
    new Jav321Source(videoMetadataClients.jav321),
  ]),
  // The cover and two screenshots, as JPEG: a PNG/WebP is converted with the Video
  // Library's own lazy sharp adapter (2026-12-27).
  covers: createImageFetcher(videoMetadataClients.covers, new SharpVideoImageProcessor()),
};

const dbPath = process.env.MYHOMEBASE_DB ?? path.join(process.cwd(), "data", "myhomebase.db");

// Cache the connection on globalThis so Next.js dev-mode hot reloads reuse it
// instead of opening a new file handle on every module reload.
const globalForDb = globalThis as unknown as { __myhomebaseDb?: Database.Database };

const db =
  globalForDb.__myhomebaseDb ??
  (() => {
    const connection = new Database(dbPath);
    connection.pragma("journal_mode = WAL");
    return connection;
  })();

globalForDb.__myhomebaseDb = db;

// The music folder. Read here rather than in src/lib/music so the library code never
// touches process.env: `//NAS_DS223/MEDIA/AUDIO` over SMB from Windows in dev,
// `/volume1/MEDIA/AUDIO` locally on the NAS in production. Unset means the Music
// Library module reports "not configured" rather than crashing.
const musicRoot = process.env.MYHOMEBASE_MUSIC_ROOT ?? "";

// The photo archive's root is NOT read from the environment, unlike the music folder.
//
// It lives in the Journal module's settings (`photo_root`), editable on the module's
// Configuration screen. The music root predates that decision and stays as it is; this
// one is a setting because the two environments need different values (a UNC path from
// Windows in dev, `/volume1/...` on the NAS) and an env var can only be corrected by
// editing a file on the box and restarting -- which is how a wrong value went unnoticed
// on the NAS. A setting can be fixed, and verified with "Check Access", in the browser.
//
// `photoFileStoreFor(root)` therefore builds a store per request from the stored path,
// rather than `deps` holding one built at boot. The env var is still honoured as a
// fallback so an install that set it keeps working.
const photoRootFromEnv = process.env.MYHOMEBASE_PHOTO_ROOT ?? "";

// Workspace for the SQLite files uploaded to the Tools module's file browser.
//
// Defaults to `tool-uploads/` beside the database rather than to a system temp
// folder, so the uploads survive a reboot and sit somewhere findable on the NAS.
// This is scratch space by design: the module writes deletes back into these
// files, and wiping the folder is supported -- every read checks the file is
// still there and asks for a re-upload if it isn't (migrations/0097).
const toolsUploadRoot =
  process.env.MYHOMEBASE_TOOLS_UPLOAD_ROOT ?? path.join(path.dirname(dbPath), "tool-uploads");

// Workspace for the delimited text files uploaded to the Tools module's CSV File
// Browser, and for the SQLite sidecars their rows are loaded into (migrations/0100).
//
// A separate folder from `tool-uploads/`, deliberately: both are scratch space that
// is safe to wipe, and clearing one tool's workspace should not take the other
// tool's uploads with it.
const toolsCsvUploadRoot =
  process.env.MYHOMEBASE_TOOLS_CSV_UPLOAD_ROOT ??
  path.join(path.dirname(dbPath), "csv-uploads");

/**
 * The outside-service request timeout, in ms or `undefined` for none — the
 * `http_request_timeout_seconds` application setting (migrations/0204). Read on every
 * call, so an admin's change lands on the next request without a restart. Handed to
 * the clients that have no timeout of their own: Google sign-in, Nominatim, LRCLIB,
 * Songfacts, Open-Meteo and YouTube.
 *
 * A function declaration, so the clients built above `settingsRepoForLogger` can take
 * it; it only touches that repository when called, which is at request time.
 */
function httpTimeoutMs(): number | undefined {
  return resolveHttpTimeoutMs(settingsRepoForLogger.listSettings());
}

// Google sign-in is only enabled when all three env vars are set — every
// adapter treats `deps.googleOAuthClient === undefined` as "feature off"
// rather than reading env vars itself.
const googleOAuthClient: GoogleOAuthClient | undefined =
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_REDIRECT_URI
    ? new GoogleAuthClient(
        {
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          redirectUri: process.env.GOOGLE_REDIRECT_URI,
        },
        httpTimeoutMs,
      )
    : undefined;

// Self-signup can mint an admin account only when the visitor supplies the
// secret configured here. Unset (or empty) means "no admin signups possible" —
// `registerUser` rejects any admin-secret attempt when this is undefined.
const adminSignupSecret: string | undefined = process.env.ADMIN_SIGNUP_SECRET || undefined;

// The admin-recovery override (see `src/lib/user/signup-settings.ts`). When `TRUE`,
// the register form opens for an admin-secret signup only, even with the
// `allow_public_signup` setting off. Read once at boot — changing it needs a restart.
const adminOnlySignupOverride: boolean = parseAdminOnlySignupOverride(
  process.env.OVERRIDE_TO_ALLOW_SIGNUP_ADMIN_ONLY,
);

// Hoisted out of `deps` because two entries share it: the Yahoo client is both
// the market-data source and the quoteSummary source the sector lookup reads.
// One instance means one crumb handshake rather than two.
const marketDataClient = new YahooFinanceClient();

// The system log (migrations/0167) and the logger every caller holds.
//
// Hoisted out of `deps` for the same reason `marketDataClient` is: two entries need
// it. The logger is built from the repository AND from a settings reader, and
// `scheduledRunRepo` below is then wrapped in it, so it has to exist first.
//
// `systemLogRepo` is separate from `systemLogger` on purpose. The repository can
// read and clear the log and belongs only to the admin screen and the CLI; the
// logger can only append. A caller that writes a line must not be able to wipe one.
// Hoisted for the same reason: the logger reads the switch rows through it, and
// `deps.settingsRepo` below is this same instance rather than a second one.
const settingsRepoForLogger = new SqliteSettingsRepository(db);

const systemLogRepo = new SqliteSystemLogRepository(db);

// Reads the three switch rows on demand rather than once at startup: the logger
// outlives any single read and has to see a switch ticked on the Application
// Configuration screen an hour later. It caches internally, so this runs about once
// every five seconds however many lines are written -- see lib/system-log/logger.ts.
const systemLogger = createSystemLogger({
  repo: systemLogRepo,
  readSettings: () => settingsRepoForLogger.listSettings(),
});

export const deps = {
  moduleRepo: new SqliteModuleRepository(db),
  settingsRepo: settingsRepoForLogger,
  // Facts the app records about itself (migrations/0200) -- written one key at a
  // time, never reset. Not settings; see coding-guide.md -> Settings vs state.
  appStateRepo: new SqliteAppStateRepository(db),
  // The system log's storage (migrations/0167) -- reading and clearing, for the admin
  // screen and the CLI. Writing goes through `systemLogger` below instead.
  systemLogRepo,
  // What a caller holds to write a line: `log.debug(...)` / `log.operational(...)`.
  // Both are no-ops while their switch is off, and a message built in a thunk is
  // never built in that case. See lib/system-log.
  systemLogger,
  // The color themes themselves (migrations/0076), built-ins included — read on every
  // page render so the root layout can emit the active theme's :root custom properties.
  // No BLOBs, so unlike the texture repos there is no heavy column to keep off that path.
  colorThemeRepo: new SqliteColorThemeRepository(db),
  moduleSettingsRepo: new SqliteModuleSettingsRepository(db),
  // Administrator overrides for a menu item's title and hint (migrations/0124).
  // Sparse — a row only where something was actually renamed, so this is read whole
  // on a navigation render and is empty on an install where nothing has changed.
  menuItemOverrideRepo: new SqliteMenuItemOverrideRepository(db),
  // Personal toolbars and their rows (migrations/0125). Read on every page render
  // by the shell, which is why `listToolbars` loads every bar's items in one query
  // rather than one per bar.
  toolbarRepo: new SqliteToolbarRepository(db),
  userRepo: new SqliteUserRepository(db),
  userPreferencesRepo: new SqliteUserPreferencesRepository(db),
  // The My Shortcuts home card (migrations/0114). Per-person, so every method on
  // it is scoped by user id — read once on the home screen, written only from
  // that card's own dialog.
  userShortcutsRepo: new SqliteUserShortcutsRepository(db),
  sessionRepo: new SqliteSessionRepository(db),
  authEventRepo: new SqliteAuthEventRepository(db),
  // Logged-out arrivals at the site root (migrations/0102), and the addresses the
  // reader has vouched for (migrations/0103). The visit repo is written on every
  // logged-out root render and read only by Admin → Security → Visit; the allowlist
  // is read on each of those writes to decide the verdict.
  siteVisitRepo: new SqliteSiteVisitRepository(db),
  ipAllowlistRepo: new SqliteIpAllowlistRepository(db),
  // The other half of the same decision (migrations/0144): addresses the reader has
  // explicitly distrusted. Read on each visit write alongside the allowlist, and it
  // MARKS rather than blocks — nothing refuses a request on the strength of it, for
  // the reasons that migration sets out at length.
  ipBlacklistRepo: new SqliteIpBlacklistRepository(db),
  investmentAccountRepo: new SqliteInvestmentAccountRepository(db),
  // Per-slot icon overrides (migrations/0066). Read for the active icon set on every
  // page render; the raster BLOB is read only by src/app/api/icons/slots/[slot]/route.ts.
  iconOverridesRepo: new SqliteIconOverridesRepository(db),
  // Normalises an uploaded icon (strip flattened checkerboard, trim, downscale to PNG).
  // One of two `sharp` consumers, with the carousel resizer below; publish-nas.mjs
  // swaps the linux-arm64 build on deploy, which covers both.
  iconImageProcessor: new SharpIconImageProcessor(),
  // Downscales an uploaded carousel graphic to 800px WebP. Also `sharp`, and also
  // lazily imported — see the class comment for why that matters on the NAS.
  carouselImageProcessor: new SharpCarouselImageProcessor(),
  journalRepo: new SqliteJournalRepository(db),
  // Calendar Import's "From Google Calendar" tab: one GET of the secret iCal
  // address the reader pastes. Free, no key; the address is never stored.
  calendarFeedClient: new HttpCalendarFeedClient(),
  // Journal persons and their entry links (migration 0189). Its own port: person
  // links are not part of the entry aggregate, so entry writes never touch it.
  journalPersonRepo: new SqliteJournalPersonRepository(db),
  // The New Entry form's unsaved draft, one per user (migration 0219). Its own port:
  // a draft is not an entry, and nothing that reads or writes entries needs it.
  journalDraftRepo: new SqliteJournalDraftRepository(db),
  // The application-wide saved-location library (migration 0140), behind
  // Admin → Locations. These places belong to no module, which is why they are
  // sys_ tables rather than a module's; the journal's own jrn_location* family
  // was retired by migration 0141.
  sysLocationRepo: new SqliteSysLocationRepository(db),
  // Journal Reports (migration 0132). Its own repository rather than more
  // methods on journalRepo: it owns jrn_reports and jrn_report_details, and the
  // journal's own reads never consult either.
  journalReportRepo: new SqliteJournalReportRepository(db),
  /**
   * A read-only view of the photo archive at `root`.
   *
   * A factory rather than a ready-made instance because the path is a per-install
   * SETTING, so it is only known once the request has read it. Read-only by
   * construction, like the music store — PhotoFileStore has no write method, so nothing
   * here can modify the archive.
   */
  photoFileStoreFor: (root: string) => new NodePhotoFileStore(root),
  /** Fallback for an install still configured through the environment. */
  photoRootFromEnv,
  /** Shrinks photos to strip thumbnails. Loads `sharp` lazily, on the first thumbnail. */
  photoThumbnailRenderer: new SharpPhotoThumbnailRenderer(),
  /**
   * At most four thumbnails built from an original at once, ACROSS ALL REQUESTS.
   *
   * Each one is a full multi-megabyte read over SMB, and Node has only four threads
   * for file reads -- without the cap a strip's burst takes all four and the main
   * photo waits behind it. One shared instance is the whole point, so it lives here.
   *
   * WAS THREE until 2026-11-24. Admin -> Code Tester's concurrency experiment measured
   * four 1024px resizes at once on the NAS at 3.1x the sequential throughput, with the
   * curve still climbing at four. TWO CAVEATS, both deliberate:
   *
   * - That 3.1x is CONFOUNDED. The experiment runs widths 1, 2, 3, 4 in that order, so
   *   every later batch is warmer than the one before; the curve flattening at three and
   *   then jumping at four is the tell. Some of the gain is warm-up, not parallelism.
   * - It barely matters either way. This gate is only entered by a photo with NO embedded
   *   EXIF preview -- about 2 in 700 in this archive -- so on a normal folder it is never
   *   the binding constraint. The viewer's own THUMBNAIL_CONCURRENCY (3) caps requests in
   *   flight per reader and was deliberately left alone: the preview path it mostly
   *   serves is not CPU-bound, and more requests in flight was the original problem.
   */
  photoThumbnailLimit: createConcurrencyLimit(4),
  /**
   * Admin → Code Tester's image library probe. One instance for the process, so its
   * "first use" load time is reported once and later runs say it was already loaded.
   */
  codeTestImageLib: new SharpImageLibProbe(),
  /**
   * A read-only video store over one folder, built per request: by `/api/video/stream`
   * for whichever configured root holds the file (`resolveVideoRoots`), and by Code
   * Tester → VR Video over its own folder setting. Per request, so a folder changed at
   * Configuration → Application applies at once.
   */
  videoStoreFor: (root: string) => new NodeVrVideoFileStore(root),
  /**
   * Admin → Code Tester → Dependency test, and `npm run cli -- check-dependencies`.
   * Building the probes loads nothing; each imports its library when it runs.
   *
   * `requireLocalOcrModel` on Linux (the NAS): there a missing local
   * `eng.traineddata` is a FAIL, because the CDN fallback is a hidden first-run
   * network dependency. On the dev box it is only a warning.
   */
  codeTestDependencies: {
    probes: createDependencyProbes({ requireLocalOcrModel: process.platform === "linux" }),
    runtime: describeRuntime,
  },
  /**
   * Admin → Code Tester → source check, and `npm run cli -- check-r18` (2026-12-23).
   * Every source uses Video Library Preparation's own client instance for it, so the
   * check sends what a run sends and shares its one-request-a-second gap.
   */
  codeTestR18: {
    network: new NodeR18Network(),
    sources: defaultCheckSources(videoMetadataClients),
    covers: videoMetadataClients.covers,
    runtime: describeRuntime,
  },
  expenseRepo: new SqliteExpenseRepository(db),
  // Expense → Credit Card Usage (migration 0218): monthly balances per card.
  cardBalanceRepo: new SqliteCardBalanceRepository(db),
  attendanceRepo: new SqliteAttendanceRepository(db),
  // The Classroom module's Exam group (migrations/0145). Shares the module with
  // attendance rather than owning one of its own: an exam is graded against the same
  // cls_students and cls_classes, which is why both live under Classroom.
  examRepo: new SqliteExamRepository(db),
  // Decodes a scanned answer sheet. Behind a port and lazily loading `sharp`, for the
  // reason the icons processor documents: `wiring.ts` is imported by every page, so a
  // top-level native import would make grading's dependency the whole app's.
  sheetImageProcessor: new SharpSheetImageProcessor(),
  // Prints and reads the student-ID QR on an answer sheet. Lazy for the same reason
  // as the image processor above: only the Exam Maker and the grader need it, and
  // this file loads on every page.
  qrIdentity: new LibraryQrIdentity(),
  // The Games module's shared high-score board (migrations/0074). There is no
  // repository for the games themselves — the catalogue is code, in
  // src/lib/games/catalogue.ts.
  gamesRepo: new SqliteGamesRepository(db),
  // The custom Pictionary word bank. A separate port from the scoreboard — a word and a
  // score have nothing to do with each other; see `src/lib/games/ports.ts`.
  pictionaryWordsRepo: new SqlitePictionaryWordRepository(db),
  // Which Pictionary words the household has been dealt (migrations/0214), so a new
  // session deals unseen words before repeating any.
  pictionarySeenRepo: new SqlitePictionarySeenRepository(db),
  // Games runs in progress, so a player can leave a board and resume it (migrations/0171).
  // Private to each player, unlike the shared scoreboard above. Also carries the chess
  // autosave, under the `chess` game key.
  savedRunsRepo: new SqliteSavedRunRepository(db),
  // Named chess games (migrations/0173) — the library a player saves to by name, as
  // opposed to the one-per-player autosave above. A third port rather than methods on
  // either of the two above: see `src/lib/games/ports.ts`.
  chessSavesRepo: new SqliteChessSaveRepository(db),
  // Finished chess games (migrations/0175) — the win/loss/draw record per level, which
  // the scoreboard cannot answer because a loss, a draw and an assisted win all score 0.
  chessResultsRepo: new SqliteChessResultRepository(db),
  // The Clips module (migrations/0155): rich-text notes, their taxonomy, their
  // pasted images and their links into other modules.
  clipsRepo: new SqliteClipsRepository(db),
  // The Code Library (migrations/0178): code snippets, stored as verbatim plain
  // text rather than the sanitized HTML a clip carries — see that migration's log
  // for why the two could not share a table.
  codeLibraryRepo: new SqliteCodeLibraryRepository(db),
  // Resizes a pasted image before it is stored. Behind a port and lazily loading
  // `sharp`, for the reason the carousel and icon processors both record: this file
  // loads on every page, so a top-level native import would run on every render.
  clipImageProcessor: new SharpClipImageProcessor(),
  // The Document Library (migrations/0159): filed documents, their taxonomy, and the
  // rows that index their attachment files.
  documentsRepo: new SqliteDocumentsRepository(db),
  // The folder a document's attachment files are written to (migrations/0159). Takes
  // the folder per call rather than at construction, exactly as receiptFileStore does:
  // it is a setting, so correcting it takes effect on the next save with no restart.
  documentFileStore: new NodeDocumentFileStore(),
  // The Video Library (migrations/0193): the catalogue of videos filed from the intake
  // folder, their taxonomy, thumbnails and screenshot rows.
  videoLibraryRepo: new SqliteVideoLibraryRepository(db),
  libraryRoomSettingsRepo: new SqliteLibraryRoomSettingsRepository(db),
  // The intake and library folders on the share. Takes both folders per call, like
  // documentFileStore, so a corrected setting applies with no restart.
  videoLibraryFileStore: new NodeVideoLibraryFileStore(),
  // Shrinks a thumbnail or screenshot to JPEG. Lazily loads `sharp`, like the others.
  videoImageProcessor: new SharpVideoImageProcessor(),
  // "Autopilot on server"'s frame grabber (2026-12-22): built per run from Configuration's
  // ffmpeg path ("" = find it), so a corrected path applies with no restart.
  videoFrameGrabber: (ffmpegPath: string): VideoFrameGrabber => new FfmpegFrameGrabber(ffmpegPath),
  // The Household module's recipe box (migrations/0118).
  householdRepo: new SqliteHouseholdRepository(db),
  // The Household module's HSA Tracker (migrations/0128). Its own repository: the
  // two halves share the `hsh_` prefix, not behaviour.
  hsaRepo: new SqliteHsaRepository(db),
  // The Household module's Home Products (migrations/0211). Its own repository too.
  productRepo: new SqliteProductRepository(db),
  // The folder HSA receipts are filed into (migrations/0129). Takes the folder per
  // call rather than at construction: it is a setting, so correcting it takes effect on
  // the next save with no restart — the same reason photoFileStoreFor is a factory.
  receiptFileStore: new NodeReceiptFileStore(),
  // The Data backup job (Administration → Configuration → Backup Data). Three
  // collaborators rather than one: the file store is the only piece that touches the
  // backup folders, the snapshotter is the only piece that needs the live database
  // connection, and the compressor is swapped wholesale in the tests.
  backupFileStore: new NodeBackupFileStore(),
  databaseSnapshotter: new SqliteDatabaseSnapshotter(db),
  backupCompressor: {
    // The archive holds one entry, named for the database it came from rather than
    // for the archive, so an extracted backup is obviously a `.db` and not a `.zip`.
    compress: (data: Uint8Array) => buildGzippedZip("myhomebase.db", data),
  },
  // The Floating Calculator's history tape (migrations/0095). Per-user, unlike the
  // games board above — a calculator tape is private working-out.
  calculatorHistoryRepo: new SqliteCalculatorHistoryRepository(db),
  // The Floating Scratchpad (migrations/0096). Two repositories, because the two halves
  // have different owners: the categories are the household's tab strip, configured in
  // Administration, while the notes are private working-out like the tape above. Wiring
  // them separately is what keeps the admin screen's repository free of any method that
  // could return somebody's note.
  noteCategoryRepo: new SqliteNoteCategoryRepository(db),
  scratchpadRepo: new SqliteScratchpadRepository(db),
  musicRepo: new SqliteMusicRepository(db),
  // Read-only by construction — MusicFileStore has no write method, so nothing here
  // can modify the music collection.
  musicFileStore: new NodeMusicFileStore(musicRoot),
  musicRoot,
  musicMetadataReader: new MusicMetadataReader(musicRoot),
  lyricsClient: new LrclibLyricsClient(httpTimeoutMs),
  // Scrapes songfacts.com, which has no API. Nothing is cached: the story is fetched
  // for viewing when a track starts and lives only in the player's memory.
  storyClient: new SongfactsStoryClient(httpTimeoutMs),
  // Reads youtube.com's public results page, which needs no key -- the official Data
  // API v3 bills 100 quota units per search against 10,000/day. The pick IS cached
  // (mus_track_video), and is only ever fetched on an explicit button press.
  videoClient: new YouTubeVideoClient(httpTimeoutMs),
  // Magic Playlists. Two ports rather than one: the candidate source only reads the
  // catalog, so a test can fake the eligible tracks without faking saved-list storage.
  magicListRepo: new SqliteMagicListRepository(db),
  magicCandidateSource: new SqliteMagicCandidateSource(db),
  csvFolder: new NodeCsvFolder(),
  csvImportMappingRepo: new SqliteCsvImportMappingRepository(db),
  csvAnalyticsRepo: new SqliteCsvAnalyticsRepository(db),
  dailyQuoteRepo: new SqliteDailyQuoteRepository(db),
  // The home dashboard's background picture (migrations/0063). The BLOB is read
  // only by src/app/api/dashboard/texture/route.ts; every other caller reads
  // `hasImage` off the settings row.
  dashboardTextureRepo: new SqliteDashboardTextureRepository(db),
  // A module's own background picture, keyed by slug (migrations/0064). Same
  // split as above: the BLOB is read only by
  // src/app/api/modules/[slug]/texture/route.ts.
  moduleTextureRepo: new SqliteModuleTextureRepository(db),
  // The nine-slice picture framing every `CustomizableCard` (migrations/0133).
  // Same split as the two above: the BLOB is read only by
  // src/app/api/card-frame/route.ts, and the selection read on every protected
  // render touches scalars alone.
  cardFrameRepo: new SqliteCardFrameRepository(db),
  stockPositionRepo: new SqliteStockPositionRepository(db),
  stockDailySnapshotRepo: new SqliteDailySnapshotRepository(db),
  // Last-run bookkeeping for background jobs, keyed by job name (migrations/0061).
  //
  // WRAPPED so every job's start and finish writes an OPERATIONAL line to the system
  // log. Done here, once, rather than in each of the seven runners: they all already
  // call `start`/`finish`, so wrapping the port instruments every job -- and any job
  // added later -- with no runner changes. Same reasoning that made the SQLite
  // repository derive run history from the same pair (migrations/0135).
  //
  // Writes nothing while the OPERATIONAL switch is off, which is the default.
  scheduledRunRepo: withSystemLog(new SqliteScheduledRunRepository(db), systemLogger),
  stockWatchListRepo: new SqliteStockWatchListRepository(db),
  // Historical purchase lots for the Tax Lot Analyzer (migrations/0083). Storage
  // only — every split normalization and return figure is a pure function over
  // these rows, in src/lib/tax-lots.
  taxLotRepo: new SqliteTaxLotRepository(db),
  // US Treasury Bill purchases for the T-Bill section (migrations/0186). Storage
  // only: gain, gain %, days to maturity and yield are pure functions over these
  // rows in src/lib/treasury-bills, never columns.
  tbillRepo: new SqliteTBillRepository(db),
  stockAnalyticsRepo: new SqliteStockAnalyticsRepository(db),
  sqlExplorerRepo: new SqliteSqlExplorerRepository(db),
  savedQueryRepo: new SqliteSavedQueryRepository(db),
  // The Tools module's SQLite File Browser (migrations/0097). Three pieces: the
  // metadata rows in the app DB, the uploaded files in the workspace folder, and
  // the reader that opens those files. The reader deliberately takes NO database
  // connection -- it opens each uploaded path for the length of one call, so it
  // can never resolve a table name against myhomebase.db.
  uploadedDatabaseRepo: new SqliteUploadedDatabaseRepository(db),
  sqliteFileStore: new NodeSqliteFileStore(toolsUploadRoot),
  foreignDatabaseReader: new BetterSqliteForeignDatabaseReader(),
  // The Tools module's CSV File Browser (migrations/0100). The same three-piece
  // shape as above and for the same reasons: metadata rows in the app DB, the
  // uploaded text and its SQLite sidecar in a workspace folder, and a store that
  // holds NO connection -- it opens each sidecar path for the length of one call.
  uploadedCsvFileRepo: new SqliteUploadedCsvFileRepository(db),
  csvFileStore: new NodeCsvFileStore(toolsCsvUploadRoot),
  csvTableStore: new BetterSqliteCsvTableStore(),
  // The Tools module's TODO Lists (migrations/0123). Two repositories, split along
  // the line between the panel's lists and the items inside them -- but unlike the
  // Scratchpad's matching pair, NEITHER is scoped by user: every row is the
  // household's, and access to the Tools module is the only gate.
  todoCategoryRepo: new SqliteTodoCategoryRepository(db),
  todoItemRepo: new SqliteTodoItemRepository(db),
  // The Tools module's Camera Roll Sorter (migration 0191). The file store holds no
  // root of its own: every path it is handed has already been confined to the admin's
  // `tools_camera_roll_root` by the use-case. Favorites are shared, like TODO Lists.
  cameraRollFiles: new NodeCameraRollFileStore(),
  cameraRollFavoriteRepo: new SqliteCameraRollFavoriteRepository(db),
  // The Tools module's File Center. Like the Camera Roll store it holds no root: every
  // path is confined to the admin's `tools_file_center_root` by the use-case, read per
  // call so a changed root applies at once. Jobs live in memory (`fileCenterJobs()`).
  fileCenterFiles: new NodeFileCenterFileStore(),
  // Tools → Video Library Preparation: the file store (confined to the admin's
  // `tools_video_prep_root` by the use-case, like the two above), r18.dev and the cover
  // fetcher. Runs live in memory (`videoPrepRuns()`).
  videoPrepDeps,
  // File Center's favorite folders (migration 0210): shared, like the Camera Roll's.
  fileCenterFavoriteRepo: new SqliteFileCenterFavoriteRepository(db),
  // Picture Gallery → Picture Browser's favorite folders (migration 0222): the same
  // class over its own table, because its paths are relative to the photo archive,
  // not to File Center's root. Browsing itself reuses `fileCenterFiles` read-only.
  pictureBrowserFavoriteRepo: new SqliteFileCenterFavoriteRepository(db, "pho_picture_browser_favorites"),
  systemInfoRepo: new RealSystemInfoRepository(),
  changeHistoryRepo: new FileChangeHistoryRepository(),
  // The Change history checklist's ticks (migration 0221), one shared list.
  changeCheckRepo: new SqliteChangeCheckRepository(db),
  // The feature catalogue (MyHomeBase_feature.md) the About screen's Features tab
  // renders. A file in the repo root, read the same way as the change log.
  featureListRepo: new FileFeatureListRepository(),
  // The component registry (components.md) the About screen's Code tab renders.
  // Another file in the repo root, read exactly like the two above.
  componentListRepo: new FileComponentListRepository(),
  // The deployment history the About screen lists (migrations/0078). Written on the
  // deployment target by record-deployment.cjs as a new build comes up -- never from the
  // build machine, which reaches the NAS only over SMB.
  deploymentRepo: new SqliteDeploymentRepository(db),
  // Reads .next/BUILD_ID so an installed PWA can tell it is running a build
  // older than the one this server serves. Caches after the first read.
  buildIdRepo: new FileBuildIdRepository(),
  marketDataClient,
  // The same instance again, under its second port. `YahooFinanceClient`
  // implements both, and dividends/splits are fetched independently of prices
  // -- see `MarketEventsClient` in src/lib/market-data/ports.ts. Named
  // separately so a caller that only wants corporate actions does not have to
  // reach for the whole market-data client.
  marketEventsClient: marketDataClient,
  // And its third port, on the same instance and for the same reason. The crumb
  // cache lives on the client, so sharing one instance is what keeps the Indexes
  // board's detail pass from re-running the cookie dance per symbol.
  quoteSummaryClient: marketDataClient,
  // And its fourth, same instance again. FX rides the unauthenticated chart
  // endpoint, so this one needs no crumb at all -- see `ExchangeRateClient` in
  // src/lib/market-data/ports.ts for why rates are not served by `getQuote`.
  exchangeRateClient: marketDataClient,
  tickerNewsClient: new YahooTickerNewsClient(),
  tickerLogoRepo: new SqliteTickerLogoRepository(db),
  tickerLogoClient: new FmpTickerLogoClient(),
  // Icons for the index board (migrations/0099). An index is not a company, so
  // there is no stock-logo endpoint to ask -- the icon is fetched from the
  // website of the body behind it, which is what the favicon client already
  // does for vendors. Same client class, its own cache table.
  indexLogoRepo: new SqliteIndexLogoRepository(db),
  indexLogoClient: new GoogleFaviconIconClient(),
  // Look the vendor's real website up, then fall back to guessing the domain
  // from its name. Both services are free and keyless. Guessing alone could not
  // find usps.com from "United States Post Office"; searching alone is quiet
  // for small local businesses. Together they cover most of a vendor list.
  vendorLogoClient: new SearchingVendorLogoClient(
    new DuckDuckGoVendorDomainClient(),
    new GoogleFaviconIconClient(),
  ),
  tickerFavoriteRepo: new SqliteTickerFavoriteRepository(db),
  // Per-ticker monitors (migrations/0110): "tell me when this holding approaches
  // a number I care about". Storage only — the evaluation is a pure function in
  // src/lib/ticker-monitors, run after a price refresh writes new figures.
  tickerMonitorRepo: new SqliteTickerMonitorRepository(db),
  // The application-wide message queue (migrations/0109). Household-wide: one
  // queue, one read state. A monitor firing during a refresh files here, which
  // is the whole reason the queue exists — a notice nobody was watching for.
  messageRepo: new SqliteMessageRepository(db),
  // Favourited photographs (migrations/0073). Keyed by the path from the configured
  // photo root, not an absolute one, so a favourite survives the share being remounted
  // or `photo_root` being corrected.
  favPhotoRepo: new SqliteFavPhotoRepository(db),
  // Photo albums (migrations/0087). The Picture Gallery module's own tables — the
  // first it has ever had; everything else it shows belongs to journal-photos or
  // fav-photos. Membership is stored as archive paths, same as a favourite.
  albumRepo: new SqliteAlbumRepository(db),
  // Exhibitions (migrations/0223): walk-through 3D galleries, Picture Gallery's own.
  // Paths only, like an album; the layout is computed, never stored.
  exhibitionRepo: new SqliteExhibitionRepository(db),
  // Wrong share passwords per shared-exhibition link (migrations/0229): 10 a minute.
  // In memory on purpose, so a restart clears it (Min, 2027-01-01).
  exhibitionShareLimiter: new ShareAttemptLimiter(10, 60_000),
  // Magic Lists (migrations/0093): a saved SEARCH over the archive, as against an
  // album's hand-assembled collection. Three repositories because they have three
  // different lifetimes — the saved criteria are the reader's, the photo index is a
  // rebuildable cache of file facts, and a scan run is the progress of one walk.
  photoMagicListRepo: new SqlitePhotoMagicListRepository(db),
  photoIndexRepo: new SqlitePhotoIndexRepository(db),
  photoMagicScanRunRepo: new SqliteMagicScanRunRepository(db),
  tickerRiskCacheRepo: new SqliteTickerRiskCacheRepository(db),
  tickerProfileRepo: new SqliteTickerProfileRepository(db),
  // Sector data rides on the quoteSummary client the detail tab already uses —
  // same provider, same crumb handling, no second HTTP client.
  tickerProfileClient: new YahooTickerProfileClient(marketDataClient),
  geocodingClient: new NominatimGeocodingClient(httpTimeoutMs),
  weatherClient: new OpenMeteoWeatherClient(httpTimeoutMs),
  googleOAuthClient,
  adminSignupSecret,
  adminOnlySignupOverride,
};
