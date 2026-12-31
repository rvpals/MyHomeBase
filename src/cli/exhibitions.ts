// Exhibitions from the terminal: the same use-cases Picture Gallery → Exhibitions calls.
//
//   npm run cli -- exhibitions list
//   npm run cli -- exhibitions show <exhibition-id>          rooms, pictures and where each hangs
//   npm run cli -- exhibitions create "Croatia 2019" ["description"]
//   npm run cli -- exhibitions rename <exhibition-id> "New name"
//   npm run cli -- exhibitions delete <exhibition-id>
//   npm run cli -- exhibitions add-room <exhibition-id> "Split"
//   npm run cli -- exhibitions rename-room <room-id> "Dubrovnik"
//   npm run cli -- exhibitions delete-room <room-id>
//   npm run cli -- exhibitions fill-from-album <room-id> <album-id>
//   npm run cli -- exhibitions add-folder <room-id> "2019/2019-06 June"
//   npm run cli -- exhibitions add <room-id> <relative-path>...
//   npm run cli -- exhibitions remove <room-id> <picture-id>...
//   npm run cli -- exhibitions note <picture-id> "The morning we arrived"
//   npm run cli -- exhibitions pin <picture-id> <n|e|s|w> <position>   position counts from 1
//   npm run cli -- exhibitions unpin <picture-id>
//
// Walls: n = far wall, w = left, e = right, s = entrance wall, as seen walking in.
// Nothing here touches a photo file; exhibitions store paths only.

import {
  addAlbumToRoom,
  addFolderToRoom,
  addPicturesToRoom,
  addRoom,
  createExhibition,
  deleteExhibition,
  deleteRoom,
  getExhibitionPlan,
  listExhibitions,
  pinPicture,
  removePicturesFromRoom,
  renameRoom,
  setPictureNote,
  unpinPicture,
  updateExhibition,
  type AddPicturesOutcome,
  type ExhibitionResult,
} from "@/lib/exhibitions";
import { NodePhotoFileStore } from "@/lib/journal-photos";
import { deps } from "@/lib/wiring";
import { messageOf } from "./error-message";

const USAGE = `Usage:
  exhibitions list
  exhibitions show <exhibition-id>
  exhibitions create <name> [description]
  exhibitions rename <exhibition-id> <name>
  exhibitions delete <exhibition-id>
  exhibitions add-room <exhibition-id> <name>
  exhibitions rename-room <room-id> <name>
  exhibitions delete-room <room-id>
  exhibitions fill-from-album <room-id> <album-id>
  exhibitions add-folder <room-id> <folder>
  exhibitions add <room-id> <relative-path>...
  exhibitions remove <room-id> <picture-id>...
  exhibitions note <picture-id> <note>
  exhibitions pin <picture-id> <n|e|s|w> <position>
  exhibitions unpin <picture-id>`;

const WALL_NAMES = { n: "far wall", w: "left wall", e: "right wall", s: "entrance wall" } as const;

/** Prints a result's error and sets the exit code; returns whether it succeeded. */
function check<T>(result: ExhibitionResult<T>): result is { ok: true; value: T } {
  if (!result.ok) {
    console.error(result.error);
    process.exitCode = 1;
  }
  return result.ok;
}

function printAdded(result: ExhibitionResult<AddPicturesOutcome>): void {
  if (!check(result)) return;
  const { added, alreadyPresent } = result.value;
  console.log(`Hung ${added} picture(s)${alreadyPresent > 0 ? `; ${alreadyPresent} already there` : ""}.`);
}

function show(rawId: string | undefined): void {
  const plan = getExhibitionPlan(deps.exhibitionRepo, rawId);
  if (plan === undefined) {
    console.error(`No exhibition ${rawId}.`);
    process.exitCode = 1;
    return;
  }
  const { exhibition, layout } = plan;
  console.log(`#${exhibition.id}  ${exhibition.name}${exhibition.description ? ` — ${exhibition.description}` : ""}`);
  exhibition.rooms.forEach((room, index) => {
    const roomLayout = layout.rooms[index].layout;
    console.log(
      `\n  Room #${room.id}  ${room.name}  (${room.pictures.length} pictures, ${roomLayout.size} m square, ${roomLayout.slotsPerWall} positions a wall)`,
    );
    const ignored = new Set(roomLayout.ignoredPinIds);
    for (const placement of roomLayout.placements) {
      const where = `${WALL_NAMES[placement.wall]} ${placement.slot + 1}`;
      const flag = placement.pinned ? " [pinned]" : ignored.has(placement.pictureId) ? " [pin ignored]" : "";
      console.log(`    #${placement.pictureId}  ${where.padEnd(18)} ${placement.relativePath}${flag}`);
      if (placement.note !== "") console.log(`${" ".repeat(28)}note: ${placement.note}`);
    }
  });
}

export async function exhibitionsCommand(args: string[]): Promise<void> {
  const [action, first, ...rest] = args;
  const repo = deps.exhibitionRepo;

  try {
    switch (action) {
      case undefined:
      case "list": {
        const exhibitions = listExhibitions(repo);
        if (exhibitions.length === 0) {
          console.log("No exhibitions yet.");
          return;
        }
        for (const exhibition of exhibitions) {
          console.log(
            `  #${exhibition.id}  ${exhibition.name}  (${exhibition.roomCount} rooms, ${exhibition.pictureCount} pictures)`,
          );
        }
        return;
      }
      case "show":
        show(first);
        return;
      case "create": {
        const result = createExhibition(repo, { name: first ?? "", description: rest.join(" ") });
        if (check(result)) console.log(`Created exhibition #${result.value.id} with one room.`);
        return;
      }
      case "rename": {
        const plan = getExhibitionPlan(repo, first);
        const result = updateExhibition(repo, {
          id: first,
          name: rest.join(" "),
          description: plan?.exhibition.description ?? "",
        });
        if (check(result)) console.log(`Renamed to ${result.value.name}.`);
        return;
      }
      case "delete":
        if (check(deleteExhibition(repo, first))) console.log("Deleted. No photo was touched.");
        return;
      case "add-room": {
        const result = addRoom(repo, { exhibitionId: first, name: rest.join(" ") });
        if (check(result)) console.log(`Added room #${result.value.id}.`);
        return;
      }
      case "rename-room":
        if (check(renameRoom(repo, { roomId: first, name: rest.join(" ") }))) console.log("Renamed.");
        return;
      case "delete-room":
        if (check(deleteRoom(repo, first))) console.log("Deleted the room. No photo was touched.");
        return;
      case "fill-from-album":
        printAdded(addAlbumToRoom(repo, deps.albumRepo, { roomId: first, albumId: rest[0] }));
        return;
      case "add-folder":
        printAdded(
          await addFolderToRoom(repo, new NodePhotoFileStore(deps.photoRootFromEnv), {
            roomId: first,
            relativePath: rest.join(" "),
          }),
        );
        return;
      case "add":
        printAdded(addPicturesToRoom(repo, { roomId: first, relativePaths: rest }));
        return;
      case "remove": {
        const result = removePicturesFromRoom(repo, { roomId: first, pictureIds: rest });
        if (check(result)) console.log(`Took down ${result.value.removed} picture(s).`);
        return;
      }
      case "note":
        if (check(setPictureNote(repo, { pictureId: first, note: rest.join(" ") }))) console.log("Noted.");
        return;
      case "pin": {
        const [wall, position] = rest;
        // The CLI counts positions from 1, like the screen; the use-case from 0.
        const result = pinPicture(repo, { pictureId: first, wall, slot: Number(position) - 1 });
        if (check(result)) {
          console.log(
            result.value.swappedWithId === undefined
              ? "Pinned."
              : `Pinned; swapped with picture #${result.value.swappedWithId}.`,
          );
        }
        return;
      }
      case "unpin":
        if (check(unpinPicture(repo, first))) console.log("Unpinned.");
        return;
      default:
        console.error(`Unknown action: ${action}`);
        console.error(USAGE);
        process.exitCode = 1;
    }
  } catch (error) {
    console.error(messageOf(error));
    process.exitCode = 1;
  }
}
