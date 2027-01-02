import { CollapsibleCard } from "@/components/collapsible-card";
import { attachTagIcons, buildTaxonomyTree, isInTreeSelection, treeSelectionFilter } from "@/lib/shared/taxonomy-tree";
import { listDashboardTextures } from "@/lib/dashboard-texture";
import { joinVideoPath } from "@/lib/video";
import { getWalkthroughQuality } from "@/lib/walkthrough-quality";
import {
  bookmarksInGroup,
  findExistingVideoForIntake,
  getResumePoints,
  groupBookmarks,
  listAllBookmarks,
  listVideoBookmarks,
  getVideo,
  getVideoAlbum,
  isPathInside,
  listCategories,
  listFavoriteVideos,
  listVideoAlbums,
  sharedPlayMode,
  listEnabledVideoPrefillTemplates,
  listIntakeFiles,
  listRecycledVideos,
  listActors,
  getPerformerGallery,
  type PerformerGallery,
  buildLibraryView,
  getLibraryRoomSettings,
  screenshotsByVideo,
  listTags,
  listVideoActors,
  listVideoComboGroups,
  listVideoCombos,
  listVideoPrefillTemplates,
  listVideos,
  findVideosByFilter,
  listSavedVideoFilters,
  resolveVideoEntriesFilter,
  listIntakeTagRules,
  prefillFromIntakeFolder,
  prefillFromPickedFiles,
  prefillFromIntake,
  rankVideoKeywords,
  planDuplicateCleanup,
  reviewVideoLibrary,
  videoFilterSchema,
  videosForKeyword,
  SHORT_VIDEO_CATEGORY,
  filterShortVideos,
  filterVideosByCustomView,
  withoutShortVideos,
  type IntakeFile,
  type IntakePrefill,
  type Video,
} from "@/lib/video-library";
import { getIntakeMetadataSettings } from "@/lib/video-intake-metadata";
import { getVideoPrepRoot } from "@/lib/video-prep";
import { deps } from "@/lib/wiring";
import { requireUser } from "../../require-access";
import { VideoLibraryConfigurationView } from "./video-library-configuration-view";
import { VideoLibraryAlbumsView } from "./video-library-albums-view";
import { VideoLibraryBookmarksView } from "./video-library-bookmarks-view";
import { VideoLibraryEditorView } from "./video-library-editor-view";
import { VideoLibraryIntakeQueueBar } from "./video-library-intake-queue-bar";
import { VideoLibraryEntriesView } from "./video-library-entries-view";
import { VideoLibraryFavoritesView } from "./video-library-favorites-view";
import { VideoLibraryFilingGuide, VideoLibraryInstructions } from "./video-library-instructions";
import { VideoLibraryIntakeView } from "./video-library-intake-view";
import { VideoLibraryIntakeMetadataConfigCard } from "./video-library-intake-metadata-config-card";
import { VideoLibraryIntakeMetadataView } from "./video-library-intake-metadata-view";
import { VideoLibraryKeywordsView } from "./video-library-keywords-view";
import { VideoLibraryLibraryView } from "./video-library-library-view";
import { VideoLibraryPerformersView } from "./video-library-performers-view";
import { VideoLibraryReviewView } from "./video-library-review-view";
import { VideoLibraryTemplatesView } from "./video-library-templates-view";
import { VideoLibraryTreeView } from "./video-library-tree-view";
import { VideoLibraryMainView } from "./video-library-main-view";
import { VideoLibraryMetadataView } from "./video-library-metadata-view";
import { VideoLibraryRecycleView } from "./video-library-recycle-view";
import { VideoLibraryShortsView } from "./video-library-shorts-view";
import { videoLibraryFiles, videoLibrarySettings } from "./video-library-root";
import {
  VIDEO_LIBRARY_EDITOR_INFO,
  VIDEO_LIBRARY_SECTION_INFO,
  type VideoLibrarySection as VideoLibrarySectionName,
} from "./video-library-sections";
import { VideoLibraryShell } from "./video-library-shell";

// Composes one Video Library screen: the shell, a heading, and the body. A server
// component, so it reads `deps` and the share and hands plain data to the client views.
// Each screen loads only what it renders.

export type VideoLibraryView = VideoLibrarySectionName | "new" | "edit";

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export async function VideoLibrarySection({
  view,
  search,
  category,
  tag,
  kind,
  actor,
  videoId,
  intakeFileNames = [],
  intakeFolder,
  pickFolder,
  treeVideoId,
  keyword,
  albumId,
  filterQuery,
  savedFilterId,
  performer,
  showShortVideos = false,
  customViewId,
  isAdmin = false,
}: {
  view: VideoLibraryView;
  /** The list's filters, from search params so they survive a refresh and a bookmark. */
  search?: string;
  category?: string;
  tag?: string;
  /** `all` / `vr` / `flat`, raw — the filter schema reads anything else as `all`. */
  kind?: string;
  /** From `?actor=` on the list (migration 0205). */
  actor?: string;
  /** From `?edit=` on the edit route. */
  videoId?: number;
  /** From `?file=` (repeated) on the new route — the parts, in the order picked. */
  intakeFileNames?: string[];
  /** From `?folder=` on the new route — a metadata folder's full path, filed whole. */
  intakeFolder?: string;
  /** From `?pick=` on the new route — picked files' folder, relative to the intake folder (`""` = it). */
  pickFolder?: string;
  /** From `?video=` on the tree screen — the video shown below its list. */
  treeVideoId?: number;
  /** From `?keyword=` on the Keywords screen — the picked word. */
  keyword?: string;
  /** From `?album=` on the Albums screen — the album opened. */
  albumId?: number;
  /** From `?filter=` on Library Entries — filter text another screen handed over. */
  filterQuery?: string;
  /** From `?saved=` on Library Entries — a saved filter's id. Wins over `filterQuery`. */
  savedFilterId?: number;
  /** From `?actor=` on the Performers screen — the performer whose videos are shown. */
  performer?: string;
  /** From `?shorts=1` on the Home screen (2026-12-11): short videos are left off it otherwise. */
  showShortVideos?: boolean;
  /** From `?customView=` on the Home screen (2026-12-17): a custom view's id to filter by. */
  customViewId?: number;
  isAdmin?: boolean;
}) {
  const info = view === "new" || view === "edit" ? VIDEO_LIBRARY_EDITOR_INFO[view] : VIDEO_LIBRARY_SECTION_INFO[view];
  const settings = videoLibrarySettings();
  const files = videoLibraryFiles();
  const isLibraryConfigured = settings.libraryFolder !== "";

  /** Each part's full server path, for the player — none when the folder is unset. */
  const partPathsOf = (video: Video): string[] =>
    isLibraryConfigured ? video.files.map((file) => joinVideoPath(settings.libraryFolder, file.relativePath)) : [];
  /** An intake file's full server path — the intake folder is a playable (module-guarded) root. */
  const intakePathOf = (fileName: string): string =>
    settings.intakeFolder === "" ? "" : joinVideoPath(settings.intakeFolder, fileName);

  const filter = videoFilterSchema.parse({
    search: search ?? "",
    categories: category ? [category] : [],
    tags: tag ? [tag] : [],
    actors: actor ? [actor] : [],
    kind: kind ?? "all",
  });
  // Custom View (2026-12-17): every custom view for Home's dropdown — disabled ones too,
  // since disabling only hides a view from the File a video form. `?customView=` naming
  // one narrows the list in the lib; an id that no longer exists is ignored.
  const customViews = view === "main" ? listVideoPrefillTemplates(deps.videoLibraryRepo) : [];
  const activeCustomView =
    customViewId === undefined ? undefined : customViews.find((entry) => entry.id === customViewId);
  // Short videos stay off Home unless asked for, or unless the filter names their category.
  const homeVideos =
    view === "main"
      ? withoutShortVideos(listVideos(deps.videoLibraryRepo, filter), { showShortVideos, category })
      : [];
  const videos = activeCustomView ? filterVideosByCustomView(homeVideos, activeCustomView) : homeVideos;
  const playPaths = Object.fromEntries(videos.map((video) => [video.id, partPathsOf(video)]));
  // Home's CoverFlow draws the centred video's screenshots under Play (2026-12-17). The
  // view mode lives in the browser, so the index rows are read for every Home load — one query.
  const homeScreenshots = view === "main" ? screenshotsByVideo(deps.videoLibraryRepo, videos) : {};

  // Short Videos (2026-12-11): every video in the Short Video category; the screen narrows them.
  const shortVideos =
    view === "shorts"
      ? filterShortVideos(listVideos(deps.videoLibraryRepo, videoFilterSchema.parse({ categories: [SHORT_VIDEO_CATEGORY] })))
      : [];
  const shortPlayPaths = Object.fromEntries(shortVideos.map((video) => [video.id, partPathsOf(video)]));

  // Library Entries (2026-12-10): `?saved=` or `?filter=` resolved in the lib, the
  // library narrowed there too. The view only presents what comes back.
  const entriesFilter =
    view === "entries" ? resolveVideoEntriesFilter(deps.videoLibraryRepo, { savedId: savedFilterId, query: filterQuery }) : undefined;
  const entriesVideos = entriesFilter ? findVideosByFilter(deps.videoLibraryRepo, entriesFilter.filter) : [];
  const entriesPlayPaths = Object.fromEntries(entriesVideos.map((video) => [video.id, partPathsOf(video)]));
  const savedFilters = view === "entries" ? listSavedVideoFilters(deps.videoLibraryRepo) : [];

  // The intake list: the File a video form's "other files" list and Edit's "Add parts
  // from intake". (The Intake screen no longer lists it — 2026-12-09.)
  let intakeFiles: IntakeFile[] = [];
  if ((view === "new" || view === "edit") && settings.intakeFolder !== "") {
    try {
      intakeFiles = await listIntakeFiles(files);
    } catch {
      // An unreadable intake folder just leaves those lists empty.
    }
  }

  let prefill: IntakePrefill | undefined;
  let prefillError: string | undefined;
  if (view === "new") {
    if (pickFolder !== undefined) {
      // Pick files on the NAS (2026-12-10): related files found by the video's ID.
      try {
        prefill = await prefillFromPickedFiles(files, deps.videoImageProcessor, pickFolder, intakeFileNames, listIntakeTagRules(deps.videoLibraryRepo));
      } catch (error) {
        prefillError = errorText(error, "Those files could not be read.");
      }
    } else if (intakeFolder !== undefined) {
      // Intake from a folder that contains meta data (2026-12-07).
      try {
        prefill = await prefillFromIntakeFolder(files, deps.videoImageProcessor, intakeFolder, listIntakeTagRules(deps.videoLibraryRepo));
      } catch (error) {
        prefillError = errorText(error, "That folder could not be read.");
      }
    } else if (intakeFileNames.length === 0) {
      prefillError = "Pick a file on the Intake screen first.";
    } else {
      try {
        prefill = await prefillFromIntake(files, intakeFileNames);
      } catch (error) {
        prefillError = errorText(error, "That intake file could not be read.");
      }
    }
  }

  // "Check for duplicate video ID before saving" (2026-12-27): the video already holding
  // the ID intake just parsed, so the form warns before anything is typed, not at Save.
  const duplicateOf =
    view === "new" && prefill && settings.checkDuplicateVideoId
      ? findExistingVideoForIntake(deps.videoLibraryRepo, prefill.videoCode)
      : undefined;

  const existing = view === "edit" && videoId !== undefined ? getVideo(deps.videoLibraryRepo, videoId) : undefined;

  // The tree reads the library twice on purpose, as Documents' does: unfiltered for
  // the tree (so its counts don't shrink as the reader narrows) and narrowed for the
  // list beside it. Only the open video's screenshots are read.
  const treeAll = view === "tree" ? listVideos(deps.videoLibraryRepo) : [];
  const treeRows =
    view === "tree"
      ? listVideos(deps.videoLibraryRepo, treeSelectionFilter(category, tag)).filter((video) =>
          isInTreeSelection(video, category),
        )
      : [];
  const treeScreenshots =
    view === "tree" && treeVideoId !== undefined ? (getVideo(deps.videoLibraryRepo, treeVideoId)?.screenshots ?? []) : [];
  const treePlayPaths = Object.fromEntries(treeRows.map((video) => [video.id, partPathsOf(video)]));

  // Keywords: one read of the library, ranked and searched in memory.
  const keywordVideos = view === "keywords" ? listVideos(deps.videoLibraryRepo) : [];
  const keywordRanking = rankVideoKeywords(keywordVideos, { excludedWords: settings.ignoredKeywords });
  const keywordMatches = keyword ? videosForKeyword(keywordVideos, keyword) : [];

  // Templates: all of them on their screen, the enabled ones for the File a video picker.
  const templates =
    view === "templates"
      ? listVideoPrefillTemplates(deps.videoLibraryRepo)
      : view === "new"
        ? listEnabledVideoPrefillTemplates(deps.videoLibraryRepo)
        : [];

  // Favourites and albums (migration 0196). Home needs the album list for its dialog.
  const favorites = view === "favorites" ? listFavoriteVideos(deps.videoLibraryRepo) : [];
  const favoritePlayPaths = Object.fromEntries(favorites.map((entry) => [entry.video.id, partPathsOf(entry.video)]));
  const albums =
    view === "albums" || view === "main" || view === "entries" || view === "edit" ? listVideoAlbums(deps.videoLibraryRepo) : [];
  const openAlbum = view === "albums" && albumId !== undefined ? getVideoAlbum(deps.videoLibraryRepo, albumId) : undefined;
  const albumPlayPaths = Object.fromEntries((openAlbum?.videos ?? []).map((video) => [video.id, partPathsOf(video)]));
  const albumPlayMode = openAlbum ? sharedPlayMode(openAlbum.videos) : undefined;

  // Bookmarks (migration 0203): every one on its own screen, one video's on Edit and on
  // the Tree's picked-video panel. Grouped here, in the lib, so the view only presents.
  const allBookmarks = view === "bookmarks" ? listAllBookmarks(deps.videoLibraryRepo) : [];
  const groupsWithEntries = (by: "category" | "tag") =>
    groupBookmarks(allBookmarks, by).map((group) => ({ ...group, entries: bookmarksInGroup(allBookmarks, by, group.name) }));
  const bookmarkGroups =
    view === "bookmarks" ? { byCategory: groupsWithEntries("category"), byTag: groupsWithEntries("tag") } : undefined;
  const bookmarkPlayPaths = Object.fromEntries(
    [...new Map(allBookmarks.map((entry) => [entry.video.id, entry.video])).values()].map((video) => [
      video.id,
      partPathsOf(video),
    ]),
  );
  const editBookmarks =
    view === "edit" && existing ? listVideoBookmarks(deps.videoLibraryRepo, existing.video.id) : [];
  const treeBookmarks =
    view === "tree" && treeVideoId !== undefined ? listVideoBookmarks(deps.videoLibraryRepo, treeVideoId) : [];

  // Performers (2026-12-14): every actor for the headshot row; the picked one's videos
  // and their screenshots, read whole so hovering a cover needs no round trip.
  const performers = view === "performers" ? listActors(deps.videoLibraryRepo) : [];
  let performerGallery: PerformerGallery | undefined;
  let performerError: string | undefined;
  if (view === "performers" && performer !== undefined) {
    try {
      performerGallery = getPerformerGallery(deps.videoLibraryRepo, performer);
    } catch (error) {
      performerError = errorText(error, "That performer could not be loaded.");
    }
  }
  const performerPlayPaths = Object.fromEntries(
    (performerGallery?.videos ?? []).map((video) => [video.id, partPathsOf(video)]),
  );

  // Library View (2026-12-30): the whole library on its shelves, every video and its
  // screenshot index rows read up front so a book opens with no round trip.
  const libraryVideos = view === "library-view" ? listVideos(deps.videoLibraryRepo) : [];
  // Each room's Library settings (0225), and the texture library's wall and carpet
  // pictures they choose from.
  const libraryRooms = view === "library-view" ? getLibraryRoomSettings(deps.libraryRoomSettingsRepo) : undefined;
  const libraryView =
    view === "library-view"
      ? buildLibraryView(
          libraryVideos,
          listActors(deps.videoLibraryRepo),
          listCategories(deps.videoLibraryRepo),
          libraryRooms,
        )
      : undefined;
  const libraryWallTextures = view === "library-view" ? listDashboardTextures(deps.dashboardTextureRepo, "wall") : [];
  const libraryCarpetTextures =
    view === "library-view" ? listDashboardTextures(deps.dashboardTextureRepo, "carpet") : [];
  const libraryScreenshots = view === "library-view" ? screenshotsByVideo(deps.videoLibraryRepo, libraryVideos) : {};
  const libraryPlayPaths = Object.fromEntries(libraryVideos.map((video) => [video.id, partPathsOf(video)]));

  // This reader's saved spots (migration 0201), for the screens with Play. Loaded with
  // the page because the Play click can't wait for a fetch — see the play buttons. None
  // while "Resume video when playing again" is off: no prompt and no marks follow.
  const playableVideos = !settings.resumePlayback ? [] : [
    ...videos,
    ...entriesVideos,
    ...treeRows,
    ...favorites.map((entry) => entry.video),
    ...(openAlbum?.videos ?? []),
    ...(performerGallery?.videos ?? []),
    ...libraryVideos,
  ];
  const resume =
    playableVideos.length > 0 ? getResumePoints(deps.videoLibraryRepo, (await requireUser()).id, playableVideos) : {};

  // Review stats every file, so it runs only on its own screen.
  const review =
    view === "review"
      ? await reviewVideoLibrary(listVideos(deps.videoLibraryRepo), files)
      : { duplicateGroups: [], sameIdGroups: [], missingFiles: [], isLibraryConfigured };
  // ▶ on a duplicate or same-ID row plays that one file; missing rows have nothing to play.
  const reviewPlayPaths: Record<number, string> = isLibraryConfigured
    ? Object.fromEntries(
        [...review.duplicateGroups.flat(), ...review.sameIdGroups.flatMap((group) => group.files)].map(({ file }) => [
          file.id,
          joinVideoPath(settings.libraryFolder, file.relativePath),
        ]),
      )
    : {};

  // The automatic clean-up's plan; it deletes files, so only with a library folder.
  const reviewRemovals = review.isLibraryConfigured
    ? planDuplicateCleanup(review.duplicateGroups, new Set(review.missingFiles.map(({ file }) => file.id)))
    : [];

  const needsTaxonomy =
    view === "main" ||
    view === "entries" ||
    view === "tree" ||
    view === "metadata" ||
    view === "templates" ||
    view === "intake" ||
    view === "intake-with-metadata" ||
    view === "new" ||
    view === "edit";
  const categories = needsTaxonomy ? listCategories(deps.videoLibraryRepo) : [];
  const tags = needsTaxonomy ? listTags(deps.videoLibraryRepo) : [];
  // The actor names in use (migration 0205): the list's filter and the editor's suggestions.
  const needsActors = view === "main" || view === "new" || view === "edit";
  const actorNames = needsActors ? listVideoActors(deps.videoLibraryRepo).map((entry) => entry.name) : [];
  const recycled = view === "recycled" ? listRecycledVideos(deps.videoLibraryRepo) : [];
  // Intake with metadata (2026-12-28): its own cloned settings, and Preparation's root.
  const intakeMetadataSettings =
    view === "intake-with-metadata" || view === "configuration"
      ? getIntakeMetadataSettings(deps.moduleRepo, deps.moduleSettingsRepo)
      : undefined;
  const videoPrepRoot = view === "intake-with-metadata" ? getVideoPrepRoot(deps.moduleRepo, deps.moduleSettingsRepo) : "";

  // Taxonomy combos (migration 0198): managed on Meta Data, picked in either editor.
  const needsCombos = view === "metadata" || view === "new" || view === "edit" || view === "intake" || view === "shorts";
  const combos = needsCombos ? listVideoCombos(deps.videoLibraryRepo) : [];
  const comboGroups = view === "metadata" ? listVideoComboGroups(deps.videoLibraryRepo) : [];

  return (
    // The one-screen shell: the module name, its spin-out menu and the tabs. See
    // new_module_ui.md. Home has no heading of its own: the hero already names the module.
    <VideoLibraryShell>
      <div>
        {view !== "main" && (
          <header className="mb-4">
            <h1 className="font-display text-2xl text-ink">{info.label}</h1>
            <p className="text-sm text-muted">{info.description}</p>
          </header>
        )}

        {view !== "new" && view !== "edit" && (
          <CollapsibleCard title="Instruction">
            <VideoLibraryInstructions section={view} />
          </CollapsibleCard>
        )}

        {/* Intake only: where filing puts each file, in full (2026-12-07). Closed by default,
            like the Instruction card above. */}
        {view === "intake" && (
          <div className="mt-4">
            <CollapsibleCard title="How filing works">
              <VideoLibraryFilingGuide libraryFolder={settings.libraryFolder} />
            </CollapsibleCard>
          </div>
        )}

        <div className="mt-4">
          {view === "main" && (
            <VideoLibraryMainView
              videos={videos}
              playPaths={playPaths}
              screenshots={homeScreenshots}
              categories={categories}
              tags={tags}
              search={filter.search}
              category={category ?? ""}
              tag={tag ?? ""}
              actors={actorNames}
              actor={actor ?? ""}
              kind={filter.kind}
              showShortVideos={showShortVideos}
              customViews={customViews}
              customViewId={activeCustomView?.id}
              isLibraryConfigured={isLibraryConfigured}
              albums={albums}
              resume={resume}
            />
          )}
          {view === "shorts" && (
            <VideoLibraryShortsView
              videos={shortVideos}
              playPaths={shortPlayPaths}
              combos={combos}
              isLibraryConfigured={isLibraryConfigured}
            />
          )}
          {view === "entries" && entriesFilter && (
            <VideoLibraryEntriesView
              videos={entriesVideos}
              playPaths={entriesPlayPaths}
              categories={categories}
              tags={tags}
              isLibraryConfigured={isLibraryConfigured}
              albums={albums}
              resume={resume}
              savedFilters={savedFilters}
              filter={entriesFilter.filter}
              selectedFilterId={entriesFilter.saved?.id}
              appliedQuery={entriesFilter.saved ? undefined : entriesFilter.query}
              filterError={entriesFilter.error}
            />
          )}
          {view === "bookmarks" && bookmarkGroups && (
            <VideoLibraryBookmarksView
              entries={allBookmarks}
              byCategory={bookmarkGroups.byCategory}
              byTag={bookmarkGroups.byTag}
              playPaths={bookmarkPlayPaths}
              showNote={settings.showBookmarkNote}
            />
          )}
          {view === "favorites" && (
            <VideoLibraryFavoritesView favorites={favorites} playPaths={favoritePlayPaths} resume={resume} />
          )}
          {view === "performers" && (
            <VideoLibraryPerformersView
              performers={performers}
              gallery={performerGallery}
              error={performerError}
              playPaths={performerPlayPaths}
              resume={resume}
              isLibraryConfigured={isLibraryConfigured}
            />
          )}
          {view === "library-view" && libraryView && libraryRooms && (
            <VideoLibraryLibraryView
              view={libraryView}
              roomSettings={libraryRooms}
              walkQuality={getWalkthroughQuality(deps.moduleRepo, deps.moduleSettingsRepo, "video-library")}
              wallTextures={libraryWallTextures}
              carpetTextures={libraryCarpetTextures}
              videos={libraryVideos}
              screenshots={libraryScreenshots}
              playPaths={libraryPlayPaths}
              resume={resume}
              isLibraryConfigured={isLibraryConfigured}
            />
          )}
          {view === "albums" &&
            (albumId !== undefined && !openAlbum ? (
              <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
                That album does not exist — it may have been deleted.
              </p>
            ) : (
              <VideoLibraryAlbumsView
                albums={albums}
                album={openAlbum}
                playPaths={albumPlayPaths}
                playMode={albumPlayMode}
                resume={resume}
              />
            ))}
          {view === "intake" && (
            <VideoLibraryIntakeView
              intakeFolder={settings.intakeFolder}
              isLibraryConfigured={isLibraryConfigured}
              categories={categories}
              tags={tags}
              combos={combos}
              eraseSourceFolder={settings.eraseSourceFolder}
              autoEraseSourceFolder={settings.autoEraseSourceFolder}
              intakeQueueLimit={settings.intakeQueueLimit}
              autopilotPauseSeconds={settings.autopilotPauseSeconds}
              previewAutoplay={settings.previewAutoplay}
            />
          )}
          {view === "intake-with-metadata" && intakeMetadataSettings && (
            <VideoLibraryIntakeMetadataView
              root={videoPrepRoot}
              isLibraryConfigured={isLibraryConfigured}
              categories={categories}
              tags={tags}
              queueLimit={intakeMetadataSettings.queueLimit}
            />
          )}
          {view === "tree" && (
            <VideoLibraryTreeView
              tree={attachTagIcons(buildTaxonomyTree(categories, treeAll), tags)}
              videos={treeRows}
              categories={categories}
              tags={tags}
              selectedCategory={category ?? ""}
              selectedTag={tag ?? ""}
              selectedVideo={treeVideoId}
              selectedScreenshots={treeScreenshots}
              playPaths={treePlayPaths}
              resume={resume}
              bookmarks={treeBookmarks}
              showBookmarkNote={settings.showBookmarkNote}
            />
          )}
          {view === "keywords" && (
            <VideoLibraryKeywordsView
              keywords={keywordRanking.keywords}
              totalWords={keywordRanking.totalWords}
              videosScanned={keywordRanking.videosScanned}
              selectedKeyword={keyword ?? ""}
              matchingVideos={keywordMatches}
              ignoredKeywords={settings.ignoredKeywords}
            />
          )}
          {view === "metadata" && (
            <VideoLibraryMetadataView
              categories={categories}
              tags={tags}
              actors={listActors(deps.videoLibraryRepo)}
              combos={combos}
              comboGroups={comboGroups}
              intakeTagRules={listIntakeTagRules(deps.videoLibraryRepo)}
            />
          )}
          {view === "templates" && (
            <VideoLibraryTemplatesView
              templates={templates}
              categoryNames={categories.map((item) => item.name)}
              tagNames={tags.map((item) => item.name)}
            />
          )}
          {view === "review" && (
            <VideoLibraryReviewView
              duplicateGroups={review.duplicateGroups}
              sameIdGroups={review.sameIdGroups}
              missingFiles={review.missingFiles}
              isLibraryConfigured={review.isLibraryConfigured}
              playPaths={reviewPlayPaths}
              removals={reviewRemovals}
            />
          )}
          {view === "recycled" && <VideoLibraryRecycleView videos={recycled} />}
          {view === "configuration" && (
            <VideoLibraryConfigurationView
              intakeFolder={settings.intakeFolder}
              libraryFolder={settings.libraryFolder}
              resumePlayback={settings.resumePlayback}
              showBookmarkNote={settings.showBookmarkNote}
              eraseSourceFolder={settings.eraseSourceFolder}
              autoEraseSourceFolder={settings.autoEraseSourceFolder}
              checkDuplicateVideoId={settings.checkDuplicateVideoId}
              previewAutoplay={settings.previewAutoplay}
              intakeQueueLimit={settings.intakeQueueLimit}
              autopilotPauseSeconds={settings.autopilotPauseSeconds}
              ffmpegPath={settings.ffmpegPath}
              canEdit={isAdmin}
            />
          )}
          {view === "configuration" && intakeMetadataSettings && (
            <div className="mt-4">
              <VideoLibraryIntakeMetadataConfigCard
                queueLimit={intakeMetadataSettings.queueLimit}
                canEdit={isAdmin}
              />
            </div>
          )}
          {view === "new" && (
            // The intake queue's "Video 3 of 10 · Skip · Stop" and log (2026-12-17): shown
            // only when the running queue's current item is this page's, error or not.
            <VideoLibraryIntakeQueueBar
              target={
                pickFolder !== undefined
                  ? { kind: "pick", pickFolder, fileNames: intakeFileNames }
                  : intakeFolder !== undefined
                    ? { kind: "folder", folder: intakeFolder }
                    : undefined
              }
              // Autopilot skips a "could not read" page by itself (2026-12-22).
              unreadable={!prefill}
              unreadableReason={prefill ? undefined : prefillError}
            />
          )}
          {view === "new" &&
            (prefill ? (
              <VideoLibraryEditorView
                // Keyed by what it files (2026-12-17): the intake queue's Save pushes the
                // next item's URL onto this same page, and without a new key React keeps
                // the previous video's form state, so the screen looked unchanged and a
                // second Save would file the next folder with the last video's fields.
                key={
                  pickFolder !== undefined
                    ? `pick:${pickFolder}:${intakeFileNames.join("|")}`
                    : `folder:${intakeFolder ?? ""}`
                }
                prefill={prefill}
                prefillTemplates={templates}
                checkDuplicateVideoId={settings.checkDuplicateVideoId}
                duplicateOf={duplicateOf}
                eraseSourceFolder={settings.eraseSourceFolder}
                autoEraseSourceFolder={settings.autoEraseSourceFolder}
                // The intake folder is a playable root (module-guarded), so the frame
                // grabber can play each part before it is filed.
                //
                // A metadata folder plays only when it sits inside the intake folder (the
                // folder browser starts there, so it usually does): the stream route serves
                // only the configured folders. One elsewhere on the NAS gets no paths and
                // the grabber stays off. Its own video files are the "other files" a part
                // can be added from either way.
                //
                // Picked files sit inside the intake folder, so they ARE playable: the
                // grabber gets each file's path under it.
                intakePaths={
                  prefill.pickFolder !== undefined
                    ? Object.fromEntries(
                        (prefill.sourceFiles ?? []).map((file) => [
                          file.fileName,
                          intakePathOf(prefill.pickFolder ? `${prefill.pickFolder}/${file.fileName}` : file.fileName),
                        ]),
                      )
                    : prefill.sourceFolder
                      ? settings.intakeFolder !== "" && isPathInside(settings.intakeFolder, prefill.sourceFolder)
                        ? Object.fromEntries(
                            (prefill.sourceFiles ?? []).map((file) => [
                              file.fileName,
                              joinVideoPath(prefill.sourceFolder as string, file.fileName),
                            ]),
                          )
                        : {}
                      :Object.fromEntries(intakeFiles.map((file) => [file.fileName, intakePathOf(file.fileName)]))
                }
                intakeFiles={prefill.sourceFiles ?? intakeFiles}
                libraryFolder={settings.libraryFolder}
                categories={categories}
                tags={tags}
                actorNames={actorNames}
                combos={combos}
              />
            ) : (
              <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
                {prefillError}
              </p>
            ))}
          {view === "edit" &&
            (existing ? (
              <VideoLibraryEditorView
                video={existing.video}
                screenshots={existing.screenshots}
                partPaths={partPathsOf(existing.video)}
                intakeFiles={intakeFiles}
                albums={albums}
                libraryFolder={settings.libraryFolder}
                categories={categories}
                tags={tags}
                actorNames={actorNames}
                combos={combos}
                bookmarks={editBookmarks}
                showBookmarkNote={settings.showBookmarkNote}
              />
            ) : (
              <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
                That video does not exist — it may have been deleted.
              </p>
            ))}
        </div>
      </div>
    </VideoLibraryShell>
  );
}
