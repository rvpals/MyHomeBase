// The exhibition use-cases: functions that take data and return data, depending on
// repository INTERFACES rather than a database. Every one is reachable identically from
// the web app and the CLI.
//
// Results follow the albums module: a reader-caused problem (a duplicate name, a row
// deleted in another tab, a full room) is `{ ok: false, error }` for the screen to
// print; a malformed id or path throws, because that is a caller bug.

import type { AlbumRepository } from "@/lib/albums";
import type { DashboardTextureItem, DashboardTextureRepository } from "@/lib/dashboard-texture";
import {
  joinArchivePath,
  listArchiveFolder,
  normaliseRelativePath,
  type PhotoFileStore,
} from "@/lib/journal-photos";
import { isDoorSlot, layoutExhibition, minSlotsFor, slotsPerWallFor } from "./layout";
import type { ExhibitionRepository } from "./ports";
import {
  exhibitionCreateSchema,
  exhibitionDefaultsUpdateSchema,
  exhibitionIdSchema,
  exhibitionUpdateSchema,
  pictureFrameSchema,
  roomSettingsUpdateSchema,
  MAX_EXHIBITION_ROOMS,
  MAX_ROOM_PICTURES,
  pictureNoteSchema,
  picturePinSchema,
  roomAlbumAddSchema,
  roomCreateSchema,
  roomFolderAddSchema,
  roomOrderSchema,
  roomPictureOrderSchema,
  roomPicturesAddSchema,
  roomPicturesRemoveSchema,
  roomRenameSchema,
} from "./schema";
import type {
  Exhibition,
  ExhibitionLayout,
  ExhibitionRoom,
  ExhibitionSummary,
  ExhibitionWithRooms,
  LibraryPictureKind,
  LibraryPictureResolver,
  RoomPicture,
  RoomSettings,
} from "./types";

export type ExhibitionResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** What an add reports: how many went in, and how many were already in the room. */
export interface AddPicturesOutcome {
  added: number;
  alreadyPresent: number;
}

/** The name a new exhibition's first room gets. */
export const FIRST_ROOM_NAME = "Room 1";

const GONE_EXHIBITION = "That exhibition no longer exists.";
const GONE_ROOM = "That room no longer exists.";
const GONE_PICTURE = "That picture is no longer in the room.";

/** Proves `incoming` is a reordering of `current`: same ids, none added, none dropped. */
function isPermutation(current: number[], incoming: number[]): boolean {
  const currentSet = new Set(current);
  return (
    incoming.length === current.length &&
    new Set(incoming).size === incoming.length &&
    incoming.every((id) => currentSet.has(id))
  );
}

export function listExhibitions(repo: ExhibitionRepository): ExhibitionSummary[] {
  return repo.listSummaries();
}

/** One exhibition with every room and picture, or `undefined`. */
export function getExhibition(
  repo: ExhibitionRepository,
  rawId: unknown,
): ExhibitionWithRooms | undefined {
  const id = exhibitionIdSchema.parse(rawId);
  const exhibition = repo.get(id);
  if (exhibition === undefined) return undefined;
  return {
    ...exhibition,
    rooms: repo.listRooms(id).map((room) => ({ ...room, pictures: repo.listPictures(room.id) })),
  };
}

/**
 * One exhibition and its computed floor plan: what both the editor (free positions,
 * ignored pins) and the walk-through (where everything is) read.
 *
 * `libraryPictures` is the texture library's carpet and wall pictures, so the plan can
 * carry each room's picture URL. Omitted (the CLI's `show`), rooms use drawn patterns.
 */
export function getExhibitionPlan(
  repo: ExhibitionRepository,
  rawId: unknown,
  libraryPictures: readonly DashboardTextureItem[] = [],
  textureUrl: TextureUrlBuilder = signedInTextureUrl,
): { exhibition: ExhibitionWithRooms; layout: ExhibitionLayout } | undefined {
  const exhibition = getExhibition(repo, rawId);
  if (exhibition === undefined) return undefined;
  return { exhibition, layout: layoutExhibition(exhibition.rooms, pictureResolver(libraryPictures, textureUrl)) };
}

/**
 * Builds the URL that draws one texture library picture. Signed-in screens use the
 * dashboard's route; a shared exhibition uses its own, which a visitor can reach.
 */
export type TextureUrlBuilder = (picture: DashboardTextureItem) => string;

/** The signed-in route, with the `?v=` cache-buster (it caches for 5 minutes). */
function signedInTextureUrl(picture: DashboardTextureItem): string {
  return `/api/dashboard/texture?id=${picture.id}&v=${encodeURIComponent(picture.updatedAt)}`;
}

/** Just enough of the texture library to check a chosen picture. */
export type TextureLookup = Pick<DashboardTextureRepository, "getTextureById">;

/**
 * Why a chosen library picture can't be used, or `undefined` when every one named is
 * fine. A result, not a throw: the picture may have been deleted, or re-kinded, by an
 * admin since the dialog opened, which the reader can fix by choosing again.
 */
function checkLibraryPictures(
  textures: TextureLookup,
  settings: { carpetTextureId?: number | null; wallTextureId?: number | null },
): string | undefined {
  const wanted: [number | null | undefined, LibraryPictureKind][] = [
    [settings.carpetTextureId, "carpet"],
    [settings.wallTextureId, "wall"],
  ];
  for (const [id, kind] of wanted) {
    if (id === undefined || id === null) continue;
    const picture = textures.getTextureById(id);
    if (picture === undefined) return `That ${kind} picture is no longer in the texture library.`;
    if (picture.kind !== kind) return `“${picture.name}” isn't a ${kind} picture in the texture library.`;
  }
  return undefined;
}

/**
 * Resolves a library picture to the URL that draws it. Built here, in the library,
 * with the `?v=` cache-buster (the serving route caches for 5 minutes, so a replaced
 * picture would otherwise keep its old look). Gone or wrong-kind → undefined.
 */
function pictureResolver(
  pictures: readonly DashboardTextureItem[],
  textureUrl: TextureUrlBuilder,
): LibraryPictureResolver {
  const byId = new Map(pictures.map((picture) => [picture.id, picture]));
  return (id, kind) => {
    const picture = byId.get(id);
    if (picture === undefined || picture.kind !== kind) return undefined;
    return textureUrl(picture);
  };
}

/** Creates an exhibition with one empty room, so there is somewhere to hang pictures. */
export function createExhibition(
  repo: ExhibitionRepository,
  input: unknown,
): ExhibitionResult<Exhibition> {
  const { name, description } = exhibitionCreateSchema.parse(input);
  if (repo.nameExists(name)) {
    return { ok: false, error: `There is already an exhibition called “${name}”.` };
  }
  const exhibition = repo.create(name, description);
  repo.createRoom(exhibition.id, FIRST_ROOM_NAME, exhibition.defaults);
  return { ok: true, value: repo.get(exhibition.id) ?? exhibition };
}

export function updateExhibition(
  repo: ExhibitionRepository,
  input: unknown,
): ExhibitionResult<Exhibition> {
  const { id, name, description } = exhibitionUpdateSchema.parse(input);
  const existing = repo.get(id);
  if (existing === undefined) return { ok: false, error: GONE_EXHIBITION };
  if (repo.nameExists(name, id)) {
    return { ok: false, error: `There is already an exhibition called “${name}”.` };
  }
  repo.update(id, name, description);
  return { ok: true, value: repo.get(id) ?? existing };
}

/** Deletes an exhibition and its rooms. The photographs are not touched. Idempotent. */
export function deleteExhibition(repo: ExhibitionRepository, rawId: unknown): ExhibitionResult<null> {
  repo.remove(exhibitionIdSchema.parse(rawId));
  return { ok: true, value: null };
}

export function addRoom(repo: ExhibitionRepository, input: unknown): ExhibitionResult<ExhibitionRoom> {
  const { exhibitionId, name } = roomCreateSchema.parse(input);
  const exhibition = repo.get(exhibitionId);
  if (exhibition === undefined) return { ok: false, error: GONE_EXHIBITION };
  if (repo.listRooms(exhibitionId).length >= MAX_EXHIBITION_ROOMS) {
    return { ok: false, error: `An exhibition has at most ${MAX_EXHIBITION_ROOMS} rooms.` };
  }
  if (repo.roomNameExists(exhibitionId, name)) {
    return { ok: false, error: `This exhibition already has a room called “${name}”.` };
  }
  // A new room is dressed with the exhibition's defaults.
  return { ok: true, value: repo.createRoom(exhibitionId, name, exhibition.defaults) };
}

/**
 * Changes how one room is dressed. Only the settings named change; the rest are kept,
 * so the CLI can set one option and the screen can send the whole form.
 */
export function updateRoomSettings(
  repo: ExhibitionRepository,
  textures: TextureLookup,
  input: unknown,
): ExhibitionResult<RoomSettings> {
  const { roomId, settings } = roomSettingsUpdateSchema.parse(input);
  const room = repo.getRoom(roomId);
  if (room === undefined) return { ok: false, error: GONE_ROOM };
  const pictureError = checkLibraryPictures(textures, settings);
  if (pictureError !== undefined) return { ok: false, error: pictureError };
  const merged: RoomSettings = { ...room.settings, ...settings };
  repo.setRoomSettings(roomId, merged);
  return { ok: true, value: merged };
}

/** Changes the settings new rooms in this exhibition start with. Existing rooms keep theirs. */
export function updateExhibitionDefaults(
  repo: ExhibitionRepository,
  textures: TextureLookup,
  input: unknown,
): ExhibitionResult<RoomSettings> {
  const { exhibitionId, settings } = exhibitionDefaultsUpdateSchema.parse(input);
  const exhibition = repo.get(exhibitionId);
  if (exhibition === undefined) return { ok: false, error: GONE_EXHIBITION };
  const pictureError = checkLibraryPictures(textures, settings);
  if (pictureError !== undefined) return { ok: false, error: pictureError };
  const merged: RoomSettings = { ...exhibition.defaults, ...settings };
  repo.setDefaults(exhibitionId, merged);
  return { ok: true, value: merged };
}

/** Dresses every room of the exhibition with its defaults. Returns how many rooms changed. */
export function applyDefaultsToAllRooms(
  repo: ExhibitionRepository,
  rawExhibitionId: unknown,
): ExhibitionResult<{ rooms: number }> {
  const exhibitionId = exhibitionIdSchema.parse(rawExhibitionId);
  if (repo.get(exhibitionId) === undefined) return { ok: false, error: GONE_EXHIBITION };
  return { ok: true, value: { rooms: repo.applyDefaultsToRooms(exhibitionId) } };
}

/** Chooses a frame for one picture, or `""` to return it to the automatic mix. */
export function setPictureFrame(repo: ExhibitionRepository, input: unknown): ExhibitionResult<null> {
  const { pictureId, frameStyle } = pictureFrameSchema.parse(input);
  if (repo.getPicture(pictureId) === undefined) return { ok: false, error: GONE_PICTURE };
  repo.setFrameStyle(pictureId, frameStyle);
  return { ok: true, value: null };
}

export function renameRoom(repo: ExhibitionRepository, input: unknown): ExhibitionResult<null> {
  const { roomId, name } = roomRenameSchema.parse(input);
  const room = repo.getRoom(roomId);
  if (room === undefined) return { ok: false, error: GONE_ROOM };
  if (repo.roomNameExists(room.exhibitionId, name, roomId)) {
    return { ok: false, error: `This exhibition already has a room called “${name}”.` };
  }
  repo.renameRoom(roomId, name);
  return { ok: true, value: null };
}

/** Deletes a room and the pictures hung in it. The photographs are not touched. Idempotent. */
export function deleteRoom(repo: ExhibitionRepository, rawRoomId: unknown): ExhibitionResult<null> {
  repo.removeRoom(exhibitionIdSchema.parse(rawRoomId));
  return { ok: true, value: null };
}

/** Rewrites the order of the rooms. Refused if the list isn't exactly the current rooms. */
export function reorderRooms(repo: ExhibitionRepository, input: unknown): ExhibitionResult<null> {
  const { exhibitionId, roomIds } = roomOrderSchema.parse(input);
  if (repo.get(exhibitionId) === undefined) return { ok: false, error: GONE_EXHIBITION };
  const current = repo.listRooms(exhibitionId).map((room) => room.id);
  if (!isPermutation(current, roomIds)) {
    return { ok: false, error: "The rooms changed while you were rearranging them. They have been reloaded." };
  }
  repo.setRoomOrder(exhibitionId, roomIds);
  return { ok: true, value: null };
}

/**
 * Hangs photographs in a room, skipping any already there.
 *
 * Paths are normalised and de-duplicated first, and the cap is checked against what
 * the room would become, so a room one short of full can't accept a hundred more.
 */
export function addPicturesToRoom(
  repo: ExhibitionRepository,
  input: unknown,
): ExhibitionResult<AddPicturesOutcome> {
  const { roomId, relativePaths } = roomPicturesAddSchema.parse(input);
  return addPaths(repo, roomId, relativePaths);
}

function addPaths(
  repo: ExhibitionRepository,
  roomId: number,
  rawPaths: string[],
): ExhibitionResult<AddPicturesOutcome> {
  if (repo.getRoom(roomId) === undefined) return { ok: false, error: GONE_ROOM };

  const existing = new Set(repo.listPictures(roomId).map((picture) => picture.relativePath));
  const paths = [...new Set(rawPaths.map(normaliseRelativePath))];
  const newPaths = paths.filter((path) => !existing.has(path));

  if (existing.size + newPaths.length > MAX_ROOM_PICTURES) {
    return {
      ok: false,
      error: `A room holds at most ${MAX_ROOM_PICTURES} pictures; this one has ${existing.size} and you are adding ${newPaths.length}. Add another room for the rest.`,
    };
  }

  const added = newPaths.length === 0 ? 0 : repo.addPictures(roomId, newPaths);
  return { ok: true, value: { added, alreadyPresent: paths.length - added } };
}

/** Hangs every photograph of an album in a room, in the album's order. */
export function addAlbumToRoom(
  repo: ExhibitionRepository,
  albums: Pick<AlbumRepository, "getWithPhotos">,
  input: unknown,
): ExhibitionResult<AddPicturesOutcome> {
  const { roomId, albumId } = roomAlbumAddSchema.parse(input);
  const album = albums.getWithPhotos(albumId);
  if (album === undefined) return { ok: false, error: "That album no longer exists." };
  if (album.photos.length === 0) return { ok: false, error: `The album “${album.name}” is empty.` };
  return addPaths(
    repo,
    roomId,
    album.photos.map((photo) => photo.relativePath),
  );
}

/**
 * Hangs every photograph in one archive folder (not its subfolders) in a room.
 *
 * Async because it lists the folder over the share. Two directory listings, no file
 * opened.
 */
export async function addFolderToRoom(
  repo: ExhibitionRepository,
  store: PhotoFileStore,
  input: unknown,
): Promise<ExhibitionResult<AddPicturesOutcome>> {
  const { roomId, relativePath } = roomFolderAddSchema.parse(input);
  if (repo.getRoom(roomId) === undefined) return { ok: false, error: GONE_ROOM };

  const listing = await listArchiveFolder(store, { relativePath });
  if (!listing.isAvailable) {
    return { ok: false, error: `The folder “${relativePath}” couldn't be read.` };
  }
  if (listing.photos.length === 0) {
    return { ok: false, error: `The folder “${relativePath}” holds no photos.` };
  }
  return addPaths(
    repo,
    roomId,
    listing.photos.map((name) => joinArchivePath(listing.relativePath, name)),
  );
}

/** Takes pictures down from a room. The photographs are not touched. */
export function removePicturesFromRoom(
  repo: ExhibitionRepository,
  input: unknown,
): ExhibitionResult<{ removed: number }> {
  const { roomId, pictureIds } = roomPicturesRemoveSchema.parse(input);
  if (repo.getRoom(roomId) === undefined) return { ok: false, error: GONE_ROOM };
  return { ok: true, value: { removed: repo.removePictures(roomId, pictureIds) } };
}

/** Rewrites a room's order, which is the order auto-layout hangs pictures in. */
export function reorderRoomPictures(repo: ExhibitionRepository, input: unknown): ExhibitionResult<null> {
  const { roomId, pictureIds } = roomPictureOrderSchema.parse(input);
  if (repo.getRoom(roomId) === undefined) return { ok: false, error: GONE_ROOM };
  const current = repo.listPictures(roomId).map((picture) => picture.id);
  if (!isPermutation(current, pictureIds)) {
    return { ok: false, error: "The room changed while you were rearranging it. It has been reloaded." };
  }
  repo.setPictureOrder(roomId, pictureIds);
  return { ok: true, value: null };
}

/** Writes a picture's curation note. A blank note clears it. */
export function setPictureNote(repo: ExhibitionRepository, input: unknown): ExhibitionResult<null> {
  const { pictureId, note } = pictureNoteSchema.parse(input);
  if (repo.getPicture(pictureId) === undefined) return { ok: false, error: GONE_PICTURE };
  repo.setNote(pictureId, note);
  return { ok: true, value: null };
}

/** The doorways a room has, from its place in the exhibition's line, and its minimum size. */
function doorsOf(repo: ExhibitionRepository, picture: RoomPicture) {
  const room = repo.getRoom(picture.roomId);
  if (room === undefined) return undefined;
  const rooms = repo.listRooms(room.exhibitionId);
  const index = rooms.findIndex((candidate) => candidate.id === room.id);
  return {
    hasEntrance: index > 0,
    hasExit: index < rooms.length - 1,
    minSlots: minSlotsFor(room.settings.size),
  };
}

/**
 * Pins a picture to one position on one wall.
 *
 * The position must exist in the room as it is now (rooms are sized by picture count,
 * so pins never make one grow) and must not be a doorway. If another picture is
 * pinned there, the two SWAP: the other takes this picture's old pin, or becomes
 * unpinned when this one had none. Both writes land in one transaction.
 */
export function pinPicture(
  repo: ExhibitionRepository,
  input: unknown,
): ExhibitionResult<{ swappedWithId?: number }> {
  const { pictureId, wall, slot } = picturePinSchema.parse(input);
  const picture = repo.getPicture(pictureId);
  if (picture === undefined) return { ok: false, error: GONE_PICTURE };
  const doors = doorsOf(repo, picture);
  if (doors === undefined) return { ok: false, error: GONE_ROOM };

  const pictures = repo.listPictures(picture.roomId);
  // Sized exactly as `layoutRoom` sizes it, so the editor and this check agree.
  const slotsPerWall = slotsPerWallFor(pictures.length, doors.hasEntrance, doors.hasExit, doors.minSlots);
  if (slot >= slotsPerWall) {
    return {
      ok: false,
      error: `Each wall of this room has positions 1 to ${slotsPerWall}.`,
    };
  }
  if (isDoorSlot(wall, slot, slotsPerWall, doors.hasEntrance, doors.hasExit)) {
    return { ok: false, error: "That position is taken by the doorway." };
  }

  const occupant = pictures.find(
    (other) => other.id !== pictureId && other.pinWall === wall && other.pinSlot === slot,
  );
  const writes: { pictureId: number; wall: typeof wall | ""; slot: number }[] = [
    { pictureId, wall, slot },
  ];
  if (occupant !== undefined) {
    writes.push({ pictureId: occupant.id, wall: picture.pinWall, slot: picture.pinSlot });
  }
  repo.setPins(writes);
  return { ok: true, value: { swappedWithId: occupant?.id } };
}

/** Unpins a picture; auto-layout places it again. */
export function unpinPicture(repo: ExhibitionRepository, rawPictureId: unknown): ExhibitionResult<null> {
  const pictureId = exhibitionIdSchema.parse(rawPictureId);
  if (repo.getPicture(pictureId) === undefined) return { ok: false, error: GONE_PICTURE };
  repo.setPins([{ pictureId, wall: "", slot: 0 }]);
  return { ok: true, value: null };
}
