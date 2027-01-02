"use server";

import { listAlbums, type AlbumSummary } from "@/lib/albums";
import { listDashboardTextures, type DashboardTextureItem } from "@/lib/dashboard-texture";
import {
  addAlbumToRoom,
  addFolderToRoom,
  addRoom,
  createExhibition,
  deleteExhibition,
  deleteRoom,
  describeSharing,
  generateSharePassword,
  getExhibitionPlan,
  regenerateShareLink,
  updateExhibitionSharing,
  type ExhibitionSharing,
  type SharingView,
  listExhibitions,
  pinPicture,
  removePicturesFromRoom,
  renameRoom,
  reorderRoomPictures,
  reorderRooms,
  applyDefaultsToAllRooms,
  setPictureFrame,
  setPictureNote,
  unpinPicture,
  updateExhibition,
  updateExhibitionDefaults,
  updateRoomSettings,
  type AddPicturesOutcome,
  type RoomSettings,
  type Exhibition,
  type ExhibitionLayout,
  type ExhibitionResult,
  type ExhibitionRoom,
  type ExhibitionSummary,
  type ExhibitionWithRooms,
} from "@/lib/exhibitions";
import {
  getWalkthroughQuality,
  saveWalkthroughQuality,
  type WalkthroughQuality,
  type WalkthroughQualityInput,
} from "@/lib/walkthrough-quality";
import { getHomeUrl } from "@/lib/settings";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "../../require-access";
import { photoStore } from "./journal-photo-root";

// Thin adapters over the exhibition use-cases: authorise on the first line, hand the
// raw input to the use-case (which parses it with the module's zod schemas), return
// the result. No logic here, per ARCHITECTURE.md; the CLI calls the same use-cases.
//
// Unlike filing into an album, nothing here is reachable from the Journal's viewer:
// exhibitions are built and walked only inside Picture Gallery, so every action uses
// the module's own grant.

/** The module these actions belong to, matched exactly by `requireModuleAccess`. */
const ACCESS_MODULE_SLUG = "picture-gallery";

/**
 * An exhibition, its floor plan, and the texture library's carpet and wall pictures:
 * the plan's room picture URLs come from them, and Room settings offers them.
 */
export type ExhibitionPlan = {
  exhibition: ExhibitionWithRooms;
  layout: ExhibitionLayout;
  carpetPictures: DashboardTextureItem[];
  wallPictures: DashboardTextureItem[];
  /** The walk-through's graphics quality: one for every exhibition (2027-01-01). */
  quality: WalkthroughQuality;
  /** Who can walk it, with the link built on the HOME URL (migrations/0229). */
  sharing: SharingView;
};

/**
 * Runs a use-case, turning a boundary rejection (a zod error from a stale or crafted
 * request) into the `{ ok: false }` the screens already print, rather than an
 * unhandled server error.
 */
async function guard<T>(run: () => ExhibitionResult<T> | Promise<ExhibitionResult<T>>): Promise<ExhibitionResult<T>> {
  try {
    return await run();
  } catch (error) {
    // A ZodError's `message` is the whole issue list as JSON; the first issue reads better.
    const issue = (error as { issues?: { message?: string }[] }).issues?.[0]?.message;
    const message = issue ?? (error instanceof Error ? error.message : "That request couldn't be read.");
    return { ok: false, error: message };
  }
}

export async function listExhibitionsAction(): Promise<ExhibitionSummary[]> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return listExhibitions(deps.exhibitionRepo);
}

/** One exhibition with its rooms, pictures and computed floor plan. */
export async function getExhibitionPlanAction(exhibitionId: number): Promise<ExhibitionPlan | undefined> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  const carpetPictures = listDashboardTextures(deps.dashboardTextureRepo, "carpet");
  const wallPictures = listDashboardTextures(deps.dashboardTextureRepo, "wall");
  const plan = getExhibitionPlan(deps.exhibitionRepo, exhibitionId, [...carpetPictures, ...wallPictures]);
  if (plan === undefined) return undefined;
  const quality = getWalkthroughQuality(deps.moduleRepo, deps.moduleSettingsRepo, ACCESS_MODULE_SLUG);
  return { ...plan, carpetPictures, wallPictures, quality, sharing: sharingView(plan.exhibition.sharing) };
}

/** Saves the walk-through's graphics quality, for every exhibition. */
export async function saveExhibitionWalkQualityAction(
  input: WalkthroughQualityInput,
): Promise<ExhibitionResult<WalkthroughQuality>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => ({
    ok: true as const,
    value: saveWalkthroughQuality(deps.moduleRepo, deps.moduleSettingsRepo, ACCESS_MODULE_SLUG, input),
  }));
}

/** The albums a room can be filled from. */
export async function listAlbumsForExhibitionAction(): Promise<AlbumSummary[]> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return listAlbums(deps.albumRepo);
}

export async function createExhibitionAction(
  name: string,
  description: string,
): Promise<ExhibitionResult<Exhibition>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => createExhibition(deps.exhibitionRepo, { name, description }));
}

export async function updateExhibitionAction(
  id: number,
  name: string,
  description: string,
): Promise<ExhibitionResult<Exhibition>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => updateExhibition(deps.exhibitionRepo, { id, name, description }));
}

export async function deleteExhibitionAction(id: number): Promise<ExhibitionResult<null>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => deleteExhibition(deps.exhibitionRepo, id));
}

export async function addRoomAction(
  exhibitionId: number,
  name: string,
): Promise<ExhibitionResult<ExhibitionRoom>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => addRoom(deps.exhibitionRepo, { exhibitionId, name }));
}

export async function renameRoomAction(roomId: number, name: string): Promise<ExhibitionResult<null>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => renameRoom(deps.exhibitionRepo, { roomId, name }));
}

export async function deleteRoomAction(roomId: number): Promise<ExhibitionResult<null>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => deleteRoom(deps.exhibitionRepo, roomId));
}

export async function reorderRoomsAction(
  exhibitionId: number,
  roomIds: number[],
): Promise<ExhibitionResult<null>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => reorderRooms(deps.exhibitionRepo, { exhibitionId, roomIds }));
}

export async function addAlbumToRoomAction(
  roomId: number,
  albumId: number,
): Promise<ExhibitionResult<AddPicturesOutcome>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => addAlbumToRoom(deps.exhibitionRepo, deps.albumRepo, { roomId, albumId }));
}

/** Hangs one archive folder's photos. The store is built per call, like the viewer's. */
export async function addFolderToRoomAction(
  roomId: number,
  relativePath: string,
): Promise<ExhibitionResult<AddPicturesOutcome>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => addFolderToRoom(deps.exhibitionRepo, photoStore(), { roomId, relativePath }));
}

export async function removePicturesFromRoomAction(
  roomId: number,
  pictureIds: number[],
): Promise<ExhibitionResult<{ removed: number }>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => removePicturesFromRoom(deps.exhibitionRepo, { roomId, pictureIds }));
}

export async function reorderRoomPicturesAction(
  roomId: number,
  pictureIds: number[],
): Promise<ExhibitionResult<null>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => reorderRoomPictures(deps.exhibitionRepo, { roomId, pictureIds }));
}

export async function setPictureNoteAction(pictureId: number, note: string): Promise<ExhibitionResult<null>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => setPictureNote(deps.exhibitionRepo, { pictureId, note }));
}

export async function pinPictureAction(
  pictureId: number,
  wall: string,
  slot: number,
): Promise<ExhibitionResult<{ swappedWithId?: number }>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => pinPicture(deps.exhibitionRepo, { pictureId, wall, slot }));
}

export async function unpinPictureAction(pictureId: number): Promise<ExhibitionResult<null>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => unpinPicture(deps.exhibitionRepo, pictureId));
}

/** Changes how one room is dressed; only the settings sent change. */
export async function updateRoomSettingsAction(
  roomId: number,
  settings: Partial<RoomSettings>,
): Promise<ExhibitionResult<RoomSettings>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => updateRoomSettings(deps.exhibitionRepo, deps.dashboardTextureRepo, { roomId, settings }));
}

/** Changes the settings new rooms copy. */
export async function updateExhibitionDefaultsAction(
  exhibitionId: number,
  settings: Partial<RoomSettings>,
): Promise<ExhibitionResult<RoomSettings>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() =>
    updateExhibitionDefaults(deps.exhibitionRepo, deps.dashboardTextureRepo, { exhibitionId, settings }),
  );
}

export async function applyDefaultsToAllRoomsAction(
  exhibitionId: number,
): Promise<ExhibitionResult<{ rooms: number }>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => applyDefaultsToAllRooms(deps.exhibitionRepo, exhibitionId));
}

/** `""` returns the picture to the automatic frame mix. */
export async function setPictureFrameAction(
  pictureId: number,
  frameStyle: string,
): Promise<ExhibitionResult<null>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => setPictureFrame(deps.exhibitionRepo, { pictureId, frameStyle }));
}

// ---- Sharing (migrations/0229) -------------------------------------------------------

/** The sharing choice with its link built on the application's HOME URL. */
function sharingView(sharing: ExhibitionSharing): SharingView {
  return describeSharing(sharing, getHomeUrl(deps.settingsRepo));
}

/**
 * Sets who can walk the exhibition: private, public by link, or link plus password.
 * `password` is read only in password mode; omitted, the stored one is kept (or one is
 * generated when none is stored).
 */
export async function updateExhibitionSharingAction(
  exhibitionId: number,
  mode: string,
  password?: string,
): Promise<ExhibitionResult<SharingView>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => {
    const result = updateExhibitionSharing(deps.exhibitionRepo, { exhibitionId, mode, password });
    return result.ok ? { ok: true as const, value: sharingView(result.value) } : result;
  });
}

/** Replaces the link; the old one stops working at once. */
export async function regenerateShareLinkAction(exhibitionId: number): Promise<ExhibitionResult<SharingView>> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return guard(() => {
    const result = regenerateShareLink(deps.exhibitionRepo, exhibitionId);
    return result.ok ? { ok: true as const, value: sharingView(result.value) } : result;
  });
}

/** A fresh generated password for the form to show; nothing is saved until Save. */
export async function generateSharePasswordAction(): Promise<string> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  return generateSharePassword();
}
