// Video Library → Library View (2026-12-30): the library as three rooms of bookcases.
//
//   1. Performers: one card per performer a live video names (favourites first, then A–Z)
//   2. Category:   one card per category a live video is filed under (A–Z)
//   3. Video ID:   one card per code prefix (`NISS-012` -> `NISS`), A–Z, `MISC` last for
//                  videos with no code or no clear prefix (the folder rule's word)
//
// Each card opens a "book" of its videos. This file decides what is on the shelves, in
// what order, which videos each book holds, and where every bookcase stands. The floor
// plan is the Exhibitions one (`../exhibitions/layout`): a bookcase stands where a
// picture would hang, so room sizes, doorways, walking and tap-to-walk are all reused,
// not re-implemented.
//
// Pure functions over plain data, and only pure leaves imported, so the client walk-
// through may import this file directly (not through the barrel — see `index.ts`).

import { layoutExhibition, VISITOR_RADIUS } from "../exhibitions/layout";
import type { ExhibitionLayout, RoomWithPictures } from "../exhibitions/types";
import { MISC_FOLDER, videoCodePrefix } from "./library-layout";
import type { Video, VideoActor, VideoTaxonomyItem } from "./types";

export type LibraryRoomKind = "performers" | "categories" | "codes";

/** The rooms in walking order, with the name lettered over each doorway. */
export const LIBRARY_ROOMS: readonly { kind: LibraryRoomKind; name: string }[] = [
  { kind: "performers", name: "Performers" },
  { kind: "categories", name: "Category" },
  { kind: "codes", name: "Video ID" },
];

/** Shelves per bookcase, and cards standing on each shelf. */
export const BOOKCASE_SHELVES = 4;
export const BOOKCASE_COLUMNS = 4;
export const CARDS_PER_BOOKCASE = BOOKCASE_SHELVES * BOOKCASE_COLUMNS;

/** How far a bookcase stands out from its wall, metres. */
export const BOOKCASE_DEPTH = 0.35;

/**
 * How close to a wall the visitor may stand: the Exhibitions radius plus a bookcase, so
 * nobody walks into the shelves. Must stay under the doorway's approach distance (0.8m
 * in `planWalk`), or tap-to-walk would aim at a point it may not stand on.
 */
export const LIBRARY_VISITOR_RADIUS = VISITOR_RADIUS + BOOKCASE_DEPTH;

/** What a card shows, besides its name. The view turns each into a URL. */
export type LibraryCardPicture =
  | { kind: "headshot"; performer: VideoActor }
  | { kind: "icon"; category: VideoTaxonomyItem }
  | { kind: "cover"; videoId: number; updatedAt: string }
  | { kind: "none" };

/** One card on a shelf. */
export interface LibraryShelfItem {
  /** The performer's name, the category's name or the prefix: unique in its room. */
  key: string;
  label: string;
  /** The book's videos, in reading order (see `compareForBook`). Never empty. */
  videoIds: number[];
  picture: LibraryCardPicture;
  /** A favourite performer (migration 0209). Always false in the other rooms. */
  isFavorite: boolean;
}

export interface LibraryRoom {
  kind: LibraryRoomKind;
  name: string;
  items: LibraryShelfItem[];
}

export interface LibraryView {
  rooms: LibraryRoom[];
  /** The floor plan: one placement per bookcase, rooms in `LIBRARY_ROOMS` order. */
  layout: ExhibitionLayout;
}

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

/**
 * A book's order: by code with its numbers read as numbers (`NISS-2` before `NISS-10`),
 * then videos without a code by title.
 */
export function compareForBook(a: Video, b: Video): number {
  if (a.videoCode !== "" && b.videoCode === "") return -1;
  if (a.videoCode === "" && b.videoCode !== "") return 1;
  return byName(a.videoCode, b.videoCode) || byName(a.title, b.title) || a.id - b.id;
}

/** The code-room shelf a video belongs on: its prefix, or `MISC`. */
export function libraryCodeShelf(videoCode: string): string {
  return videoCodePrefix(videoCode) ?? MISC_FOLDER;
}

/** Groups videos under every key `keysOf` gives, each group in book order. */
function groupVideos(videos: readonly Video[], keysOf: (video: Video) => readonly string[]): Map<string, Video[]> {
  const groups = new Map<string, Video[]>();
  for (const video of videos) {
    // A key named twice on one video (a typo'd duplicate actor) still files it once.
    for (const key of new Set(keysOf(video).map((raw) => raw.trim()).filter((key) => key !== ""))) {
      const group = groups.get(key);
      if (group) group.push(video);
      else groups.set(key, [video]);
    }
  }
  for (const group of groups.values()) group.sort(compareForBook);
  return groups;
}

/** The first video in the book with a thumbnail, as a cover picture; `none` without one. */
function coverOf(videos: readonly Video[]): LibraryCardPicture {
  const video = videos.find((entry) => entry.hasThumbnail);
  return video ? { kind: "cover", videoId: video.id, updatedAt: video.updatedAt } : { kind: "none" };
}

function performerItems(videos: readonly Video[], performers: readonly VideoActor[]): LibraryShelfItem[] {
  const profiles = new Map(performers.map((performer) => [performer.name.toLowerCase(), performer]));
  const items = [...groupVideos(videos, (video) => video.actors)].map(([name, group]): LibraryShelfItem => {
    const profile = profiles.get(name.toLowerCase());
    return {
      key: name,
      label: name,
      videoIds: group.map((video) => video.id),
      picture: profile?.hasHeadshot ? { kind: "headshot", performer: profile } : coverOf(group),
      isFavorite: profile?.isFavorite ?? false,
    };
  });
  // Favourites first (Min, 2026-12-30), so they fill the first bookcase by the door.
  return items.sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || byName(a.label, b.label));
}

function categoryItems(videos: readonly Video[], categories: readonly VideoTaxonomyItem[]): LibraryShelfItem[] {
  const known = new Map(categories.map((category) => [category.name.toLowerCase(), category]));
  return [...groupVideos(videos, (video) => video.categories)]
    .map(([name, group]): LibraryShelfItem => {
      const category = known.get(name.toLowerCase());
      return {
        key: name,
        label: name,
        videoIds: group.map((video) => video.id),
        picture: category?.hasIcon ? { kind: "icon", category } : coverOf(group),
        isFavorite: false,
      };
    })
    .sort((a, b) => byName(a.label, b.label));
}

function codeItems(videos: readonly Video[]): LibraryShelfItem[] {
  return [...groupVideos(videos, (video) => [libraryCodeShelf(video.videoCode)])]
    .map(([prefix, group]): LibraryShelfItem => ({
      key: prefix,
      label: prefix,
      videoIds: group.map((video) => video.id),
      picture: coverOf(group),
      isFavorite: false,
    }))
    .sort((a, b) => Number(a.key === MISC_FOLDER) - Number(b.key === MISC_FOLDER) || byName(a.label, b.label));
}

/** How many bookcases a room of `itemCount` cards needs. */
export function bookcaseCount(itemCount: number): number {
  return Math.ceil(itemCount / CARDS_PER_BOOKCASE);
}

/** The cards on one bookcase (`placementIndex` in the room's layout), shelf by shelf from the top. */
export function bookcaseItems(room: LibraryRoom, placementIndex: number): LibraryShelfItem[] {
  const start = placementIndex * CARDS_PER_BOOKCASE;
  return room.items.slice(start, start + CARDS_PER_BOOKCASE);
}

/**
 * The three rooms and their floor plan.
 *
 * Every live video given is shelved: once per performer and per category it names (so
 * a video can be in several books of one room), and once in the Video ID room. A
 * performer no video names gets no card. A room with nothing to shelve is still built,
 * empty, so the walk always runs Performers → Category → Video ID.
 */
export function buildLibraryView(
  videos: readonly Video[],
  performers: readonly VideoActor[],
  categories: readonly VideoTaxonomyItem[],
): LibraryView {
  const itemsFor: Record<LibraryRoomKind, LibraryShelfItem[]> = {
    performers: performerItems(videos, performers),
    categories: categoryItems(videos, categories),
    codes: codeItems(videos),
  };
  const rooms = LIBRARY_ROOMS.map(({ kind, name }) => ({ kind, name, items: itemsFor[kind] }));

  // Each bookcase is one "picture" to the Exhibitions layout, in shelf order.
  const floorPlan: RoomWithPictures[] = rooms.map((room, roomIndex) => ({
    id: roomIndex + 1,
    exhibitionId: 0,
    name: room.name,
    sortOrder: roomIndex,
    createdAt: "",
    updatedAt: "",
    pictures: Array.from({ length: bookcaseCount(room.items.length) }, (_, index) => ({
      id: (roomIndex + 1) * 100000 + index,
      roomId: roomIndex + 1,
      relativePath: `${room.kind}/${index}`,
      sortOrder: index,
      note: "",
      pinWall: "" as const,
      pinSlot: 0,
      addedAt: "",
    })),
  }));

  return { rooms, layout: layoutExhibition(floorPlan) };
}
