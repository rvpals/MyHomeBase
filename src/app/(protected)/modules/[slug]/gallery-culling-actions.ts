"use server";

import {
  configuredCullCeiling,
  configuredPhotoRoot,
  cullPhotoPaths,
  inspectPhoto,
  MAX_CULL_CEILING,
  NodeCullingImageStore,
  type ExposureVerdict,
  type PhotoMetrics,
  type RejectedPhoto,
  type ScoredPhoto,
} from "@/lib/culling";
import { photoRelativePathSchema } from "@/lib/journal-photos";
import { z } from "zod";
import { PHOTO_ARCHIVE_MODULE_SLUGS, requireAnyModuleAccess } from "../../require-access";

// A thin adapter over the cross-folder culling use-case: authorise, validate, call,
// return. No logic.
//
// Separate from the journal's `culling-actions.ts` because the two take different
// input: the journal passes one folder plus names inside it, the gallery passes full
// paths spanning many folders. Both end at the same library, which is where the
// judgements live.

/**
 * The paths a gallery set may ask about.
 *
 * Capped at the ABSOLUTE ceiling rather than the configured one: the stored setting may
 * raise the limit above the default, so validating against that default would reject a
 * request the use-case would have truncated and answered. This guards against an
 * unbounded array arriving from a browser; the tunable limit is applied inside
 * `cullPhotoPaths`.
 */
const gallerycullSchema = z.object({
  relativePaths: z
    .array(photoRelativePathSchema)
    .min(1, "Select at least one photograph to cull.")
    .max(MAX_CULL_CEILING, `Cannot cull more than ${MAX_CULL_CEILING} photographs at once.`),
  keepCount: z.number().int().positive().optional(),
});

/** One photograph's verdict, flattened for a gallery view. */
export interface CulledGalleryPhoto {
  /** The archive-relative path — how every gallery grid identifies a photograph. */
  relativePath: string;
  /** The file's own name, for display. */
  name: string;
  /** 0–1, higher is better. */
  score: number;
  /** The human-readable summary — "sharp, well exposed, low contrast". */
  reason: string;
  /** Whether this one survived. */
  isKeeper: boolean;
  /** Why it was set aside. Absent on a keeper. */
  rejectReason?: RejectedPhoto["rejectReason"];
  /** The path of the keeper it duplicates, when it lost to one. */
  duplicateOf?: string;
}

export interface GalleryCullResult {
  ok: boolean;
  error?: string;
  /** Every photograph that was scored, best first. */
  photos?: CulledGalleryPhoto[];
  /** How many paths were asked about. */
  requested?: number;
  /** How many were actually scored. */
  examined?: number;
  /** True when the set exceeded the ceiling and the tail was not scored. */
  wasTruncated?: boolean;
  /** How many survived. */
  keeperCount?: number;
  /** Paths that could not be read or decoded at all. */
  unreadable?: string[];
}

/**
 * Scores an arbitrary set of photographs and says which are worth keeping.
 *
 * READ-ONLY. This ranks pictures and returns the ranking; it never moves, deletes or
 * rewrites anything in the archive — see `lib/culling/ports.ts`. A view that dims a
 * rejected photograph is hiding it from itself, not removing it from disk.
 *
 * Duplicates are grouped across the WHOLE set, so two near-identical pictures group
 * even when filed under different years. For an album or a Magic List that is the
 * question being asked: does this set hold redundant photographs.
 *
 * @param relativePaths The set to judge, in the order the view shows it.
 * @param keepCount Keep only the best N; omit for duplicates-only culling.
 */
export async function cullGalleryPhotosAction(
  relativePaths: string[],
  keepCount?: number,
): Promise<GalleryCullResult> {
  // Journal OR Picture Gallery — the same rule `/api/journal/photos` applies to the
  // bytes. Not the gallery grant alone, because the JOURNAL's photo viewer calls this
  // too and a journal reader need not hold a Picture Gallery grant. Not a bare session
  // either: since the 2026-12-01 audit (C1) the image route refuses a reader without
  // one of these grants, and this must not hand such a reader what the route won't.
  const denied = await photoArchiveAccessDenied();
  if (denied) return { ok: false, error: denied };

  const parsed = gallerycullSchema.safeParse({ relativePaths, keepCount });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Not a valid culling request." };
  }

  try {
    const result = await cullPhotoPaths(
      new NodeCullingImageStore(configuredPhotoRoot()),
      parsed.data.relativePaths,
      {
        keepCount: parsed.data.keepCount,
        // The ceiling is the stored setting, so an admin can correct it without a deploy.
        maxImages: configuredCullCeiling(),
      },
    );

    const keepers = result.keepers.map((photo) => toGalleryPhoto(photo, true));
    const rejects = result.rejects.map((photo) => ({
      ...toGalleryPhoto(photo, false),
      rejectReason: photo.rejectReason,
      duplicateOf: photo.duplicateOf,
    }));

    return {
      ok: true,
      photos: [...keepers, ...rejects].sort((left, right) => right.score - left.score),
      requested: result.requested,
      examined: result.examined,
      wasTruncated: result.wasTruncated,
      keeperCount: result.keepers.length,
      unreadable: result.unreadable.map((photo) => photo.relativePath),
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Culling failed." };
  }
}

function toGalleryPhoto(photo: ScoredPhoto, isKeeper: boolean): CulledGalleryPhoto {
  return {
    relativePath: photo.relativePath,
    name: photo.name,
    score: photo.score,
    reason: photo.reason,
    isKeeper,
  };
}

/** What one photograph measured, flattened for a view. */
export interface InspectedGalleryPhoto {
  /** The archive-relative path. */
  relativePath: string;
  /** The file's own name, for display. */
  name: string;
  /** The absolute measurements, in each metric's own units. */
  metrics: PhotoMetrics;
  /** Pixel dimensions of the original, after EXIF rotation. */
  width: number;
  height: number;
  /** The one verdict a single photograph's numbers support. */
  exposure: ExposureVerdict;
  /** The clipping threshold that verdict was reached against, 0-1. */
  clipTolerance: number;
}

export interface GalleryInspectResult {
  ok: boolean;
  /** The refusal, the unreadable file, or the archive fault. */
  error?: string;
  /** The measurements, when they could be taken. */
  photo?: InspectedGalleryPhoto;
}

/**
 * Measures ONE photograph on its own terms, for the Random photo card's cull button.
 *
 * READ-ONLY, like every other entry point in this module: one file read, nothing
 * written, moved or deleted.
 *
 * ## Why this is not `cullGalleryPhotosAction` with one path
 *
 * Because that would answer nothing. The culler ranks photographs against each other,
 * and a batch of one ranks at the neutral midpoint by construction -- a tack-sharp
 * frame and a ruined one would both come back scoring 0.5 and reading "slightly soft,
 * fairly exposed, moderate contrast". This returns the absolute measurements instead,
 * and carries NO score and NO keeper verdict, because with no set there is nothing to
 * be a keeper of. See the header of `lib/culling/inspect.ts`.
 *
 * @param relativePath The photograph, relative to the archive root.
 */
export async function inspectGalleryPhotoAction(
  relativePath: string,
): Promise<GalleryInspectResult> {
  // Journal OR Picture Gallery, for the reason `cullGalleryPhotosAction` above records.
  const denied = await photoArchiveAccessDenied();
  if (denied) return { ok: false, error: denied };

  const parsed = photoRelativePathSchema.safeParse(relativePath);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Not a valid photo path." };
  }

  try {
    const result = await inspectPhoto(
      new NodeCullingImageStore(configuredPhotoRoot()),
      parsed.data,
    );

    if (result.kind === "unreadable") {
      return { ok: false, error: `${result.name} could not be measured: ${result.error}` };
    }

    return {
      ok: true,
      photo: {
        relativePath: result.relativePath,
        name: result.name,
        metrics: result.metrics,
        width: result.width,
        height: result.height,
        exposure: result.exposure,
        clipTolerance: result.clipTolerance,
      },
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Measuring failed." };
  }
}

/**
 * A session *and* a grant for Journal or Picture Gallery — the photo archive's rule.
 *
 * Returns the guard's own refusal ("You must be signed in." / "You don't have access
 * to this module."), or `null` when allowed, rather than throwing — the caller reports
 * it through its own `{ ok: false }` result. It used to collapse both refusals into
 * "Not signed in.", which misdescribed a signed-in reader without either grant. Slugs
 * are matched exactly.
 */
async function photoArchiveAccessDenied(): Promise<string | null> {
  try {
    await requireAnyModuleAccess(...PHOTO_ARCHIVE_MODULE_SLUGS);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "Not signed in.";
  }
}
