"use server";

import {
  DEPENDENCY_LOG_SOURCE,
  createTimedPhotoReader,
  dependencyCheckSchema,
  describeErrorFully,
  formatDependencyReport,
  CHECK_SOURCE_INFO,
  r18CheckSchema,
  runDependencyChecks,
  runR18Check,
  runServerResizeSuite,
  browseVrVideoFolder,
  inspectVrVideo,
  vrVideoPathSchema,
  vrVideoStoreFrom,
  resolveVrVideoRoot,
  type DependencyReport,
  type Mp4Facts,
  type VrVideoFile,
  type VrVideoFolderListing,
} from "@/lib/code-test";
import type { VrVideoFormatId } from "@/lib/video";
import {
  listAllPhotosInFolder,
  listPhotoFoldersForDate,
  photoFolderAllSchema,
  photoFolderLookupSchema,
  type PhotoFolder,
} from "@/lib/journal-photos";
import { deps } from "@/lib/wiring";
import { photoStore } from "../../modules/[slug]/journal-photo-root";
import { requireAdmin } from "../../require-access";

// Administration -> Code Tester. Thin adapters: authorise, validate, call lib, return.
//
// These actions reuse the archive's existing date-based browsing (`listPhotoFoldersForDate`,
// `listAllPhotosInFolder`), but are their own ADMIN-gated endpoints: the Journal and
// Gallery actions that make the same calls check module access, and an administrator
// testing the server need not have either module.

/** VR Video's store, over the folder set at Configuration -> Application right now. Not exported. */
function vrVideoStore() {
  return vrVideoStoreFrom({ settingsRepo: deps.settingsRepo, storeFor: deps.videoStoreFor });
}

export interface CodeTestFoldersResult {
  ok: boolean;
  error?: string;
  folders?: PhotoFolder[];
}

export interface CodeTestReportResult {
  ok: boolean;
  error?: string;
  report?: string;
}

export interface DependencyCheckActionResult {
  ok: boolean;
  error?: string;
  report?: DependencyReport;
  /** The same report as plain text, for the Copy button -- what the CLI prints. */
  text?: string;
}

/**
 * Runs the dependency checks named in `ids` (empty = all). A failed dependency is a
 * result inside the report, not `ok: false`; that means only the input was refused.
 */
export async function runDependencyCheckAction(ids: string[]): Promise<DependencyCheckActionResult> {
  await requireAdmin();
  const parsed = dependencyCheckSchema.safeParse({ ids });
  if (!parsed.success) return { ok: false, error: "Not a known dependency." };

  const log = deps.systemLogger;
  log.debug(DEPENDENCY_LOG_SOURCE, `action called with ids [${parsed.data.ids.join(", ") || "all"}]`);
  try {
    const report = await runDependencyChecks(
      { ...deps.codeTestDependencies, now: () => performance.now(), clock: () => new Date(), log },
      parsed.data,
    );
    const text = formatDependencyReport(report);
    log.debug(DEPENDENCY_LOG_SOURCE, `action returning ${report.status}, ${text.length} chars of report`);
    return { ok: true, report, text };
  } catch (error) {
    log.debug(DEPENDENCY_LOG_SOURCE, "action threw", () => describeErrorFully(error));
    return { ok: false, error: error instanceof Error ? error.message : "The checks didn't run." };
  }
}

/**
 * Code Tester → r18.dev check (2026-12-23): walks DNS, TCP (IPv4 and IPv6), TLS, the
 * home page, the API, the tool's own lookup and the cover download from THIS server,
 * and says where the chain breaks. Contacts r18.dev and DMM's image hosts — only here,
 * on the button. A broken link is a result inside the report, not `ok: false`.
 */
export async function runR18CheckAction(videoId: string, source: string): Promise<DependencyCheckActionResult> {
  await requireAdmin();
  const parsed = r18CheckSchema.safeParse({ videoId, source });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Not a valid video ID." };

  const log = deps.systemLogger;
  try {
    const report = await runR18Check(
      { ...deps.codeTestR18, now: () => performance.now(), clock: () => new Date(), log },
      parsed.data,
    );
    return { ok: true, report, text: formatDependencyReport(report, `${CHECK_SOURCE_INFO[parsed.data.source].label} check`) };
  } catch (error) {
    log.debug(DEPENDENCY_LOG_SOURCE, "r18.dev check threw", () => describeErrorFully(error));
    return { ok: false, error: error instanceof Error ? error.message : "The check didn't run." };
  }
}

export interface VrVideoBrowseActionResult {
  ok: boolean;
  error?: string;
  /** The FolderBrowser's shape: this action is passed straight to its `onBrowse`. */
  listing?: VrVideoFolderListing;
  files?: VrVideoFile[];
}

export interface VrVideoInspectActionResult {
  ok: boolean;
  error?: string;
  facts?: Mp4Facts;
  metadataFormat?: VrVideoFormatId;
}

/**
 * One level of the VR video folder: sub-folders for the FolderBrowser, .mp4 files for
 * the card's picker. Confined to the VR video folder setting; `parent` is null at its top.
 */
export async function browseVrVideoFolderAction(path: string): Promise<VrVideoBrowseActionResult> {
  await requireAdmin();
  const parsed = vrVideoPathSchema.safeParse(path);
  if (!parsed.success) return { ok: false, error: "Not a valid path." };
  try {
    const result = await browseVrVideoFolder(
      vrVideoStore(),
      parsed.data,
      resolveVrVideoRoot(deps.settingsRepo.listSettings()),
    );
    if (!result.ok) return { ok: false, error: result.error };
    return { ok: true, listing: result.listing, files: result.files };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not open that folder." };
  }
}

/** Reads one file's header and index (never its media data) for the pre-flight checks. */
export async function inspectVrVideoAction(path: string): Promise<VrVideoInspectActionResult> {
  await requireAdmin();
  const parsed = vrVideoPathSchema.safeParse(path);
  if (!parsed.success) return { ok: false, error: "Not a valid path." };
  try {
    const result = await inspectVrVideo(vrVideoStore(), parsed.data);
    if (!result.ok) return { ok: false, error: result.error };
    return { ok: true, facts: result.facts, metadataFormat: result.metadataFormat };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not read that file." };
  }
}

/** The archive folders for one date -- the picker's first step. Names only, cheap. */
export async function listCodeTestFoldersAction(date: string): Promise<CodeTestFoldersResult> {
  await requireAdmin();
  const parsed = photoFolderLookupSchema.safeParse({ date });
  if (!parsed.success) return { ok: false, error: "Not a valid date." };

  try {
    const lookup = await listPhotoFoldersForDate(photoStore(), parsed.data.date);
    if (!lookup.isAvailable) {
      return { ok: false, error: `The photo archive isn't available (${lookup.reason ?? "unknown"}).` };
    }
    return { ok: true, folders: lookup.folders };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Folder lookup failed." };
  }
}

/**
 * Runs the whole experiment suite over one folder: scan, resize sizes, thumbnail paths,
 * concurrency. Tens of seconds, by design -- it is an admin experiment, not a page load.
 *
 * The report carries its own errors as lines, so `ok: false` here means only that the
 * INPUT was refused, or the folder could not be listed, before anything ran.
 */
export async function runServerResizeSuiteAction(folderPath: string): Promise<CodeTestReportResult> {
  await requireAdmin();
  const parsed = photoFolderAllSchema.safeParse({ relativePath: folderPath });
  if (!parsed.success) return { ok: false, error: "Not a valid photo folder." };

  try {
    const store = photoStore();
    const listing = await listAllPhotosInFolder(store, parsed.data);
    if (!listing.isAvailable) {
      return { ok: false, error: `That folder isn't readable (${listing.reason ?? "unknown"}).` };
    }
    const report = await runServerResizeSuite(
      {
        reader: createTimedPhotoReader(store),
        imageLib: deps.codeTestImageLib,
        now: () => performance.now(),
      },
      { folderPath: parsed.data.relativePath, photos: listing.photos },
    );
    return { ok: true, report };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "The test didn't run." };
  }
}
