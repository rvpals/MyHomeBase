// Actor profiles (migration 0206): the use-cases behind Meta Data's Actors card and the
// CLI's actor commands. An actor is any name on a video (0205) and/or a saved profile —
// a description and a headshot. Every input is parsed here, so the browser and the
// terminal get the same rules.
//
// Delete removes the PROFILE only (Min, 2026-12-09): the name stays on every video that
// has it. Rename is the one write that changes videos — it renames everywhere, merging
// onto an existing actor.

import { decodeImageUpload, imageUploadSchema, type DecodedImage, type ImageUploadInput } from "@/lib/shared/image-upload";
import type { VideoImageProcessor, VideoLibraryRepository } from "./ports";
import {
  actorNameSchema,
  renameVideoActorSchema,
  saveVideoActorSchema,
  setVideoActorFavoriteSchema,
  VIDEO_ACTOR_HEADSHOT_MAX_EDGE,
  VIDEO_IMAGE_MAX_UPLOAD_BYTES,
  videoFilterSchema,
  type RenameVideoActorInput,
  type SaveVideoActorInput,
  type SetVideoActorFavoriteInput,
} from "./schema";
import type { Video, VideoActor } from "./types";

/** Every actor — names on videos and saved profiles — A–Z. */
export function listActors(repo: VideoLibraryRepository): VideoActor[] {
  return repo.listActors();
}

function requireActor(repo: VideoLibraryRepository, name: string): VideoActor {
  const actor = repo.getActor(name);
  if (!actor) throw new Error(`No actor named "${name}".`);
  return actor;
}

/** One actor and the live videos naming them, most recently changed first. */
export function getActorWithVideos(
  repo: VideoLibraryRepository,
  rawName: string,
): { actor: VideoActor; videos: Video[] } {
  const name = actorNameSchema.parse(rawName);
  const actor = requireActor(repo, name);
  return { actor, videos: repo.listVideos(videoFilterSchema.parse({ actors: [actor.name] })) };
}

/** Adds an actor (a profile with no videos yet), or saves an existing one's description. */
export function saveActor(repo: VideoLibraryRepository, input: SaveVideoActorInput): VideoActor {
  const parsed = saveVideoActorSchema.parse(input);
  repo.saveActorProfile(parsed.name, parsed.description);
  return requireActor(repo, parsed.name);
}

/**
 * Removes the profile — description and headshot. Videos keep the name, so an actor
 * still named on one stays listed, without a profile.
 */
export function deleteActorProfile(repo: VideoLibraryRepository, rawName: string): void {
  const name = actorNameSchema.parse(rawName);
  if (!requireActor(repo, name).hasProfile) throw new Error(`"${name}" has no profile to delete.`);
  repo.deleteActorProfile(name);
}

/**
 * Renames an actor on every video and on the profile. Onto a name already in use the
 * two merge (see `renameActor` on the repository). Changing only the case re-spells.
 */
export function renameActor(repo: VideoLibraryRepository, input: RenameVideoActorInput): VideoActor {
  const parsed = renameVideoActorSchema.parse(input);
  requireActor(repo, parsed.from);
  if (parsed.from === parsed.to) throw new Error("That is already the actor's name.");
  repo.renameActor(parsed.from, parsed.to);
  return requireActor(repo, parsed.to);
}

/**
 * The heart (migration 0209): marks a performer as a household favourite, or un-marks
 * them. Only for a listed performer; it never creates a profile.
 */
export function setActorFavorite(repo: VideoLibraryRepository, input: SetVideoActorFavoriteInput): VideoActor {
  const parsed = setVideoActorFavoriteSchema.parse(input);
  const actor = requireActor(repo, parsed.name);
  repo.setActorFavorite(actor.name, parsed.isFavorite);
  return requireActor(repo, actor.name);
}

/** Shrinks a picture to 400px on its longest edge and stores it as the actor's headshot. */
export async function setActorHeadshot(
  repo: VideoLibraryRepository,
  processor: VideoImageProcessor,
  rawName: string,
  image: ImageUploadInput,
): Promise<void> {
  const name = actorNameSchema.parse(rawName);
  requireActor(repo, name);
  const decoded = decodeImageUpload(imageUploadSchema.parse(image), VIDEO_IMAGE_MAX_UPLOAD_BYTES);
  const shrunk = await processor.shrinkToJpeg(decoded, VIDEO_ACTOR_HEADSHOT_MAX_EDGE);
  repo.setActorHeadshot(name, { data: shrunk.data, mimeType: "image/jpeg" });
}

export function clearActorHeadshot(repo: VideoLibraryRepository, rawName: string): void {
  const name = actorNameSchema.parse(rawName);
  if (!requireActor(repo, name).hasHeadshot) return;
  repo.setActorHeadshot(name, null);
}

/** Only for the headshot route. */
export function getActorHeadshot(repo: VideoLibraryRepository, name: string): DecodedImage | undefined {
  return repo.getActorHeadshot(name);
}
