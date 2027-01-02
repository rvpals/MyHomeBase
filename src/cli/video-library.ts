import { readFile } from "node:fs/promises";
import path from "node:path";
import type { ImageUploadInput } from "@/lib/shared/image-upload";
import {
  getLibraryRoomSettings,
  resetLibraryRoomSettings,
  saveLibraryRoomSettings,
  VIDEO_LANGUAGE_LABELS,
  findMissingVideoParts,
  removeVideoPart,
  clearActorHeadshot,
  deleteActorProfile,
  getActorWithVideos,
  listActors,
  mergeTags,
  renameCategory,
  renameTag,
  renameActor,
  saveActor,
  setActorFavorite,
  setActorHeadshot,
  describeVideoPrefillFields,
  getVideoAlbum,
  listFavoriteVideos,
  listVideoAlbums,
  listVideoPrefillTemplates,
  rankVideoKeywords,
  cleanUpDuplicateFile,
  planDuplicateCleanup,
  reviewVideoLibrary,
  relocateLegacyScreenshots,
  relocateLegacyThumbnails,
  videosForKeyword,
  fileVideoFromIntake,
  formatDuration,
  getVideo,
  getVideoLibrarySettings,
  listIntakeFiles,
  listVideos,
  parseDuration,
  prefillFromIntake,
  inspectIntakeFolder,
  listIntakeTagRules,
  saveIntakeTagRule,
  deleteIntakeTagRule,
  prefillFromIntakeFolder,
  eraseIntakeSourceFolder,
  browseIntakeFiles,
  prefillFromPickedFiles,
  fileVideoFromPickedFiles,
  fileShortVideos,
  discardIntakeUploads,
  filterShortVideos,
  withoutShortVideos,
  pickRandomVideo,
  videosWithTags,
  setVideoThumbnail,
  clearWatchPosition,
  listWatchPositions,
  setVideoResumePlayback,
  setVideoPersonal,
  setVideoLibrarySwitch,
  bookmarksInGroup,
  createVideoBookmark,
  deleteVideoBookmark,
  groupBookmarks,
  listAllBookmarks,
  listVideoBookmarks,
  updateVideoBookmark,
  deleteSavedVideoFilter,
  describeVideoFilter,
  findVideosByFilter,
  formatVideoFilterQuery,
  listSavedVideoFilters,
  parseVideoFilterQuery,
  resolveVideoEntriesFilter,
  saveSavedVideoFilter,
  VideoAutopilotJobRegistry,
  autopilotCategoriesSchema,
  autopilotLog,
  autopilotStepsFor,
  folderLabelOf,
  runIntakeAutopilot,
  type IntakeQueueItem,
  type VideoLanguage,
} from "@/lib/video-library";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { listUsers } from "@/lib/user";
import { deps } from "@/lib/wiring";
import { parseFlags } from "./parse-flags";
import { messageOf } from "./error-message";

/** The picture types `actor-headshot --file` takes, by extension — the upload allowlist. */
const HEADSHOT_MIME_BY_EXTENSION: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

/**
 * The Video Library from the terminal — the same use-cases the web app's screens call,
 * through the same `index.ts` and the same `deps`.
 *
 *   video-library list [--search beach] [--category Drama] [--tag Sea] [--actor "Aoi Sora"] [--kind vr|flat]
 *   video-library entries [--filter "category = Drama and vr = yes" | --saved 3]   (Library Entries)
 *   video-library filters   (the saved filters, each as its query text)
 *   video-library filter-save --name "VR dramas" --filter "category = Drama and vr = yes" [--category Kind] [--description "..."] [--id 3]
 *   video-library filter-delete --id 3   (the filter only; no video changes)
 *   video-library tag-rules   (Meta Data → Intake Tag parsing: each input tag and what it becomes)
 *   video-library tag-rule-save --input AAA --to "BBB,CCC" | --skip [--id 3]   (map, or Do not add)
 *   video-library tag-rule-delete --id 3   (the rule only; filed videos keep their tags)
 *   video-library actors   (every actor: names on videos and profiles, with counts)
 *   video-library actor --name "Aoi Sora"   (the profile and every video naming them)
 *   video-library actor-save --name "Aoi Sora" [--description "..."]   (add, or set the description)
 *   video-library actor-rename --name "Aoi  sora" --to "Aoi Sora"   (on every video; merges onto an existing actor)
 *   video-library actor-headshot --name "Aoi Sora" --file photo.jpg | --clear
 *   video-library actor-delete --name "Aoi Sora"   (the profile only; videos keep the name)
 *   video-library actor-favorite --name "Aoi Sora" [--off]   (the heart; --off removes it)
 *   video-library merge-tags --from "Funny,LOL" --to "Comedy"   (retag every video, then delete the old tags)
 *   video-library rename-tag --name "Beahc" --to "Beach"   (on every video; merges onto an existing tag)
 *   video-library rename-category --name "Dramma" --to "Drama"   (same; filed video files stay where they are)
 *   video-library show --id 17
 *   video-library intake
 *   video-library intake --folder "/volume1/drop/ABP-073 [Prestige] - Some text"   (a metadata folder)
 *   video-library file --name "drop.mp4" --title "Beach" [--code 3DVR-344]
 *   video-library file --names "part1.mp4,part2.mp4" ...   (several files, one video)
 *   video-library file --folder "<full path>" ...   (a metadata folder: ID, title, .nfo, fanart)
 *        [--erase-folder yes]   (then erase that folder and all left in it; needs erase-source-folder on;
 *        with auto-erase-source-folder on it is erased without the flag)
 *   video-library intake --pick "Drop"   (one level inside the intake folder; a bare --pick is its top)
 *   video-library file --pick "Drop" --name "ABP-4444 (text).mp4" ...   (picked file(s): <ID>.nfo
 *        moves beside the video, <ID>.jpg is the thumbnail and is then DELETED;
 *        each part's same-name files, A123.srt for A123.mp4, move beside it renamed like it)
 *        [--vr yes|no] [--language japanese|chinese|english] [--captions yes|no]
 *        [--length 1:30:05] [--description "..."] [--categories "A,B"] [--tags "C,D"] [--actors "E,F"]
 *        [--rating 1-5] [--note "..."]   (the personal rating and note)
 *   video-library file-shorts --pick "Shorts" --names "a.mp4,b.mp4" | --all [--tags "Cat,Funny"] [--categories "Short Video"]
 *        (short videos: each file its own video, titled by its file name, no ID; categories default to Short Video)
 *   video-library autopilot --folders "<path>|<path>" [--pick DIR --names "a.mp4,b.mp4"] [--erase-folder yes]
 *        [--categories "JAV,Drama"]
 *        (Autopilot on server, in the foreground: each folder / picked file filed as its own video,
 *        2 sample screenshots and a 5th-frame thumbnail by ffmpeg; failures logged and skipped;
 *        categories default to JAV, the first is the folder)
 *   video-library shorts [--tags "Cat,Funny"] [--search beach]   (the Short Videos list)
 *   video-library random [--tags "Cat,Funny"] [--shorts]   (one video at random from the Home list, as 🎲 Random video)
 *   video-library clean-duplicates [--dry-run]   (Review's automatic clean-up: deletes each spare
 *        single-part copy for good, keeping the first-filed video; multi-part videos skipped)
 *   video-library relocate-screenshots [--dry-run]   (move old images/vid_<id>/screenshot-N.jpg
 *        files beside their video as <ID>-0N.jpg; --dry-run only lists what would move)
 *   video-library relocate-thumbnails [--dry-run]   (write each old BLOB thumbnail out as
 *        <ID>.jpg beside its video, then clear the BLOB; --dry-run only lists them)
 *   video-library positions --user min [--clear 17]   (where a reader stopped; Start over)
 *   video-library resume [on|off]   ("Resume video when playing again"; no value prints it)
 *   video-library personal --id 17 [--rating 0-5] [--note "..."]   (the Personal tab)
 *   video-library bookmarks [--id 17] [--by category|tag [--group Drama]]
 *   video-library bookmark-add --id 17 --at 42:10 [--part 2] [--note "..."]
 *   video-library bookmark-edit --bookmark 5 [--at 42:15] [--note "..."]
 *   video-library bookmark-delete --bookmark 5
 *   video-library bookmark-note [on|off]   ("Show note on bookmark when playing bookmarked video")
 *   video-library erase-source-folder [on|off]   ("Erase source folder after intake"; off when unset)
 *   video-library auto-erase-source-folder [on|off]   ("Automatic Delete source folder after intake is
 *        completed."; off when unset)
 *   video-library check-duplicate-id [on|off]   ("Check for duplicate video ID before saving"; on when unset)
 *   video-library preview-autoplay [on|off]   ("Autoplay when preview video file"; off when unset)
 *   video-library library-rooms [--room performers|categories|codes [--reset | --size S] [--floor wood|carpet] [--projector on|off]
 *        [--carpet-pattern P] [--carpet-color C|theme] [--carpet ID|none] [--wall-texture T]
 *        [--wall-color #RRGGBB|theme] [--wall ID|none] [--furniture on|off] [--plants on|off]]
 *        (Library View's Library settings, migrations 0225 and 0227; no --room lists every room.
 *        P, C and T are the room-dressing lists: plain|stripes|diamond|bordered|medallion|herringbone,
 *        burgundy|navy|sage|charcoal|sand, plaster|damask|stripes|panelling|brick|concrete|linen.
 *        A --carpet or --wall picture replaces the drawn carpet or finish.)
 *
 * `file` MOVES the intake file into the library folder, exactly as the browser's
 * File video button does — to `CATEGORY/PREFIX/CODE.mp4`, the first of `--categories`
 * being the folder; with no `--categories` the video is filed (and saved) as MISC. Any
 * other field not given takes what `prefillFromIntake` worked out (code, title, VR,
 * length), the same starting point the New Video form shows.
 */
export async function videoLibraryCommand(args: string[]): Promise<void> {
  const [subcommand, ...rest] = args;
  const flags = parseFlags(rest);
  const settings = getVideoLibrarySettings(deps.moduleRepo, deps.moduleSettingsRepo);
  const files = {
    store: deps.videoLibraryFileStore,
    libraryRoot: settings.libraryFolder,
    intakeRoot: settings.intakeFolder,
  };

  try {
    switch (subcommand) {
      case "list": {
        const videos = listVideos(deps.videoLibraryRepo, {
          search: flags.search ?? "",
          categories: flags.category ? [flags.category] : [],
          tags: flags.tag ? [flags.tag] : [],
          actors: flags.actor ? [flags.actor] : [],
          kind: (flags.kind as "all" | "vr" | "flat" | undefined) ?? "all",
        });
        for (const video of videos) {
          const code = video.videoCode === "" ? "" : `[${video.videoCode}] `;
          console.log(
            `#${video.id}  ${code}${video.title}  ${formatDuration(video.durationSeconds)}  ${
              video.isVr ? "VR" : "flat"
            }  ${formatBytes(video.fileSizeBytes)}  ${video.files.length} part(s)  ${video.files[0]?.relativePath ?? ""}`,
          );
        }
        console.log(`${videos.length} video(s). Library folder: ${settings.libraryFolder || "(not set)"}`);
        return;
      }
      case "actors": {
        // Names on videos and saved profiles (migration 0206), as Meta Data's Actors card lists them.
        const actors = listActors(deps.videoLibraryRepo);
        for (const actor of actors) {
          const marks = [actor.isFavorite ? "♥ favourite" : "", actor.hasHeadshot ? "photo" : "", actor.hasProfile ? "" : "no profile"]
            .filter(Boolean)
            .join(", ");
          console.log(
            `${actor.name}  (${actor.videoCount} video${actor.videoCount === 1 ? "" : "s"}${marks ? `; ${marks}` : ""})${
              actor.description ? `  ${actor.description}` : ""
            }`,
          );
        }
        console.log(`${actors.length} actor(s).`);
        return;
      }
      case "actor": {
        const { actor, videos } = getActorWithVideos(deps.videoLibraryRepo, flags.name ?? "");
        console.log(`${actor.name}${actor.hasHeadshot ? "  (has a headshot)" : ""}`);
        if (actor.description !== "") console.log(actor.description);
        for (const video of videos) {
          console.log(`  #${video.id}  ${video.videoCode ? `[${video.videoCode}] ` : ""}${video.title}`);
        }
        console.log(`${videos.length} video(s).`);
        return;
      }
      case "actor-save": {
        const actor = saveActor(deps.videoLibraryRepo, { name: flags.name ?? "", description: flags.description ?? "" });
        console.log(`Saved ${actor.name}.`);
        return;
      }
      case "actor-rename": {
        const actor = renameActor(deps.videoLibraryRepo, { from: flags.name ?? "", to: flags.to ?? "" });
        console.log(`Renamed to ${actor.name}, now on ${actor.videoCount} video(s).`);
        return;
      }
      case "merge-tags": {
        const { target, videosRetagged } = mergeTags(deps.videoLibraryRepo, {
          from: (flags.from ?? "").split(",").map((name) => name.trim()).filter((name) => name !== ""),
          to: flags.to ?? "",
        });
        console.log(`Merged into ${target}; ${videosRetagged} video(s) retagged. The old tags are deleted.`);
        return;
      }
      case "rename-tag":
      case "rename-category": {
        const rename = subcommand === "rename-tag" ? renameTag : renameCategory;
        const { target, videosChanged } = rename(deps.videoLibraryRepo, { from: flags.name ?? "", to: flags.to ?? "" });
        console.log(`Renamed to ${target}; ${videosChanged} video(s) changed.`);
        return;
      }
      case "actor-favorite": {
        const actor = setActorFavorite(deps.videoLibraryRepo, { name: flags.name ?? "", isFavorite: flags.off === undefined });
        console.log(actor.isFavorite ? `${actor.name} is a favourite.` : `${actor.name} is no longer a favourite.`);
        return;
      }
      case "actor-delete": {
        deleteActorProfile(deps.videoLibraryRepo, flags.name ?? "");
        console.log(`Deleted ${flags.name}'s profile. Videos keep the name.`);
        return;
      }
      case "actor-headshot": {
        const name = flags.name ?? "";
        if (flags.clear !== undefined) {
          clearActorHeadshot(deps.videoLibraryRepo, name);
          console.log(`Removed ${name}'s headshot.`);
          return;
        }
        if (!flags.file) throw new Error("--file PATH (a PNG, JPEG, WebP or GIF) or --clear is required.");
        const mimeType = HEADSHOT_MIME_BY_EXTENSION[path.extname(flags.file).toLowerCase()];
        if (!mimeType) throw new Error("The headshot must be a .png, .jpg, .jpeg, .webp or .gif file.");
        const bytes = await readFile(flags.file);
        await setActorHeadshot(deps.videoLibraryRepo, deps.videoImageProcessor, name, {
          mimeType,
          base64Data: bytes.toString("base64"),
        } as ImageUploadInput);
        console.log(`Saved ${name}'s headshot.`);
        return;
      }
      case "show": {
        const id = Number(flags.id);
        const result = Number.isInteger(id) && id > 0 ? getVideo(deps.videoLibraryRepo, id) : undefined;
        if (!result) {
          console.error(`There is no video with id ${flags.id ?? "(none given)"}.`);
          process.exitCode = 1;
          return;
        }
        const { video, screenshots } = result;
        console.log(`#${video.id}  ${video.title}${video.videoCode ? `  [${video.videoCode}]` : ""}`);
        if (video.description !== "") console.log(video.description);
        for (const file of video.files) {
          console.log(
            `Part ${file.partNumber}: ${file.relativePath}  (was ${file.originalFileName}, ${formatBytes(file.fileSizeBytes)}, ${formatDuration(file.durationSeconds)})`,
          );
        }
        console.log(
          `Length: ${formatDuration(video.durationSeconds)}  ${video.isVr ? "VR" : "flat"}  ${
            VIDEO_LANGUAGE_LABELS[video.language]
          }${video.hasCaptions ? "  captions" : ""}  thumbnail: ${video.hasThumbnail ? "yes" : "no"}`,
        );
        if (video.categories.length > 0) console.log(`Categories: ${video.categories.join(", ")}`);
        if (video.tags.length > 0) console.log(`Tags: ${video.tags.join(", ")}`);
        if (video.actors.length > 0) console.log(`Actors: ${video.actors.join(", ")}`);
        if (video.personalRating > 0) console.log(`Personal rating: ${"★".repeat(video.personalRating)}${"☆".repeat(5 - video.personalRating)}`);
        if (video.personalNote !== "") console.log(`Personal note: ${video.personalNote}`);
        for (const shot of screenshots) console.log(`Screenshot ${shot.sortOrder}: ${shot.relativePath}`);
        if (video.files.length === 0) console.log("No file: add one in the editor's File card.");
        return;
      }
      case "library-rooms": {
        // Library View's room settings: list them, or change (or --reset) one room.
        const rooms = getLibraryRoomSettings(deps.libraryRoomSettingsRepo);
        const show = (kind: string, room: (typeof rooms)[keyof typeof rooms]) =>
          console.log(
            `${kind}: ${room.size}, ${room.floor}${room.floor === "carpet" ? ` (${room.carpetTextureId === undefined ? `${room.carpetColor ?? "theme-coloured"} ${room.carpetPattern}` : `picture ${room.carpetTextureId}`})` : ""}, walls ${room.wallColor ?? "theme colour"} / ${room.wallTextureId === undefined ? room.wallTexture : `picture ${room.wallTextureId}`}, furniture ${room.showFurniture ? "on" : "off"}, plants ${room.showPlants ? "on" : "off"}, projector ${room.showProjector ? "on" : "off"}`,
          );
        const kind = flags.room as keyof typeof rooms | undefined;
        if (kind === undefined) {
          for (const [name, room] of Object.entries(rooms)) show(name, room);
          return;
        }
        if (flags.reset !== undefined) {
          resetLibraryRoomSettings(deps.libraryRoomSettingsRepo, kind);
          console.log(`${kind} is back the way it was first built.`);
          return;
        }
        const current = rooms[kind];
        if (current === undefined) throw new Error("Choose --room performers, categories or codes.");
        const idOrNone = (value: string | undefined, was: number | undefined) =>
          value === undefined ? was : value === "none" ? undefined : Number(value);
        const onOff = (value: string | undefined, was: boolean) => (value === undefined ? was : value === "on");
        const saved = saveLibraryRoomSettings(deps.libraryRoomSettingsRepo, deps.dashboardTextureRepo, kind, {
          size: (flags.size ?? current.size) as never,
          floor: (flags.floor ?? current.floor) as never,
          carpetPattern: (flags["carpet-pattern"] ?? current.carpetPattern) as never,
          carpetColor: (flags["carpet-color"] === "theme" ? undefined : (flags["carpet-color"] ?? current.carpetColor)) as never,
          carpetTextureId: idOrNone(flags.carpet, current.carpetTextureId),
          wallColor: flags["wall-color"] === "theme" ? undefined : (flags["wall-color"] ?? current.wallColor),
          wallTexture: (flags["wall-texture"] ?? current.wallTexture) as never,
          wallTextureId: idOrNone(flags.wall, current.wallTextureId),
          showFurniture: onOff(flags.furniture, current.showFurniture),
          showPlants: onOff(flags.plants, current.showPlants),
          showProjector: onOff(flags.projector, current.showProjector),
        });
        show(kind, saved);
        return;
      }
      case "remove-part": {
        // Deletes the part's file, or with --to-intake moves it back to the intake folder.
        const result = await removeVideoPart(deps.videoLibraryRepo, files, Number(flags.file), {
          toIntake: flags["to-intake"] !== undefined,
        });
        if (result.movedToIntake) console.log(`Removed; moved back to the intake folder as ${result.movedToIntake}.`);
        else if (result.leftBehind.length > 0) console.log(`Removed, but the file could not be deleted: ${result.leftBehind.join(", ")}`);
        else console.log("Removed, and its file deleted.");
        return;
      }
      case "missing-files": {
        // What the editor's Art tab checks before offering a frame: parts whose file is gone.
        const missing = await findMissingVideoParts(deps.videoLibraryRepo, files, Number(flags.id));
        if (missing.length === 0) console.log("Every part's file is there.");
        for (const part of missing) console.log(`Part ${part.partNumber}: ${part.relativePath} file no longer there.`);
        return;
      }
      case "bookmarks": {
        // Every bookmark, one video's (--id), or one group's (--by category|tag --group NAME).
        let entries = flags.id ? listVideoBookmarks(deps.videoLibraryRepo, Number(flags.id)) : listAllBookmarks(deps.videoLibraryRepo);
        if (flags.by === "category" || flags.by === "tag") {
          if (!flags.group) {
            for (const group of groupBookmarks(entries, flags.by)) console.log(`${group.name}  (${group.count})`);
            return;
          }
          entries = bookmarksInGroup(entries, flags.by, flags.group);
        } else if (flags.by !== undefined) {
          throw new Error("--by is category or tag.");
        }
        for (const entry of entries) {
          const part = entry.video.files.length > 1 ? `part ${entry.partIndex + 1}, ` : "";
          console.log(
            `bookmark #${entry.bookmark.id}  video #${entry.video.id} ${entry.video.title}  ${part}${formatDuration(entry.bookmark.positionSeconds)}` +
              `  ${entry.fileName}${entry.bookmark.note ? `  — ${entry.bookmark.note}` : ""}`,
          );
        }
        return;
      }
      case "bookmark-add": {
        const entry = createVideoBookmark(
          deps.videoLibraryRepo,
          {
            videoId: Number(flags.id),
            partIndex: flags.part ? Number(flags.part) - 1 : 0,
            positionSeconds: parseLength(flags.at ?? ""),
            note: flags.note ?? "",
          },
          null,
        );
        console.log(`Added bookmark #${entry.bookmark.id} at ${formatDuration(entry.bookmark.positionSeconds)} in ${entry.fileName}.`);
        return;
      }
      case "bookmark-edit": {
        const bookmark = updateVideoBookmark(deps.videoLibraryRepo, {
          id: Number(flags.bookmark),
          positionSeconds: flags.at === undefined ? undefined : parseLength(flags.at),
          note: flags.note,
        });
        console.log(`Bookmark #${bookmark.id}: ${formatDuration(bookmark.positionSeconds)}${bookmark.note ? `  — ${bookmark.note}` : ""}`);
        return;
      }
      case "bookmark-delete": {
        deleteVideoBookmark(deps.videoLibraryRepo, Number(flags.bookmark));
        console.log(`Deleted bookmark #${flags.bookmark}.`);
        return;
      }
      case "bookmark-note": {
        // "Show note on bookmark when playing bookmarked video", Configuration → Playback.
        const [value] = rest;
        if (value === undefined) {
          console.log(`Show note on bookmark: ${settings.showBookmarkNote ? "on" : "off"}`);
          return;
        }
        if (value !== "on" && value !== "off") throw new Error("Use: video-library bookmark-note [on|off]");
        const next = setVideoLibrarySwitch(deps.moduleRepo, deps.moduleSettingsRepo, "showBookmarkNote", value === "on");
        console.log(`Show note on bookmark: ${next.showBookmarkNote ? "on" : "off"}`);
        return;
      }
      case "erase-source-folder": {
        // "Erase source folder after intake", Configuration → Intake (2026-12-15).
        const [value] = rest;
        if (value === undefined) {
          console.log(`Erase source folder after intake: ${settings.eraseSourceFolder ? "on" : "off"}`);
          return;
        }
        if (value !== "on" && value !== "off") throw new Error("Use: video-library erase-source-folder [on|off]");
        const next = setVideoLibrarySwitch(deps.moduleRepo, deps.moduleSettingsRepo, "eraseSourceFolder", value === "on");
        console.log(`Erase source folder after intake: ${next.eraseSourceFolder ? "on" : "off"}`);
        return;
      }
      case "auto-erase-source-folder": {
        // "Automatic Delete source folder after intake is completed.", Configuration → Intake (2026-12-21).
        const [value] = rest;
        if (value === undefined) {
          console.log(`Automatic delete source folder: ${settings.autoEraseSourceFolder ? "on" : "off"}`);
          return;
        }
        if (value !== "on" && value !== "off") throw new Error("Use: video-library auto-erase-source-folder [on|off]");
        const next = setVideoLibrarySwitch(deps.moduleRepo, deps.moduleSettingsRepo, "autoEraseSourceFolder", value === "on");
        console.log(`Automatic delete source folder: ${next.autoEraseSourceFolder ? "on" : "off"}`);
        return;
      }
      case "check-duplicate-id": {
        // "Check for duplicate video ID before saving", Configuration → Intake (2026-12-27).
        const [value] = rest;
        if (value === undefined) {
          console.log(`Check for duplicate video ID: ${settings.checkDuplicateVideoId ? "on" : "off"}`);
          return;
        }
        if (value !== "on" && value !== "off") throw new Error("Use: video-library check-duplicate-id [on|off]");
        const next = setVideoLibrarySwitch(deps.moduleRepo, deps.moduleSettingsRepo, "checkDuplicateVideoId", value === "on");
        console.log(`Check for duplicate video ID: ${next.checkDuplicateVideoId ? "on" : "off"}`);
        return;
      }
      case "preview-autoplay": {
        // "Autoplay when preview video file", Configuration → Playback (2027-01-01).
        const [value] = rest;
        if (value === undefined) {
          console.log(`Autoplay when preview video file: ${settings.previewAutoplay ? "on" : "off"}`);
          return;
        }
        if (value !== "on" && value !== "off") throw new Error("Use: video-library preview-autoplay [on|off]");
        const next = setVideoLibrarySwitch(deps.moduleRepo, deps.moduleSettingsRepo, "previewAutoplay", value === "on");
        console.log(`Autoplay when preview video file: ${next.previewAutoplay ? "on" : "off"}`);
        return;
      }
      case "personal": {
        // The Personal tab's two fields (migration 0202). Either alone; --rating 0 clears
        // the stars, --note "" clears the note.
        if (flags.rating === undefined && flags.note === undefined) {
          throw new Error('Use: video-library personal --id N [--rating 0-5] [--note "..."]');
        }
        const video = setVideoPersonal(deps.videoLibraryRepo, {
          videoId: Number(flags.id),
          rating: flags.rating === undefined ? undefined : Number(flags.rating),
          note: flags.note,
        });
        console.log(`#${video.id}  ${video.title}  rating: ${video.personalRating || "none"}  note: ${video.personalNote || "(none)"}`);
        return;
      }
      case "intake": {
        if (flags.pick !== undefined) {
          // Pick files on the NAS (2026-12-10): one level inside the intake folder.
          const listing = await browseIntakeFiles(files, flags.pick);
          console.log(`In         ${listing.path === "" ? "(the intake folder)" : listing.path}`);
          for (const name of listing.folders) console.log(`Folder     ${name}/`);
          for (const file of listing.files) {
            console.log(
              `Video      ${formatBytes(file.byteSize)}  ${file.fileName}  [${file.videoCode || "no ID"} · ${
                file.nfoFileName ?? "no .nfo"
              } · ${file.thumbnailFileName ?? "no .jpg"}]`,
            );
            // Its same-name files, which `file --pick` moves with it (2026-12-15).
            if (file.sameNameFileNames.length > 0) console.log(`  + moves  ${file.sameNameFileNames.join(", ")}`);
          }
          return;
        }
        if (flags.folder) {
          // A metadata folder: what File it would start from (2026-12-07).
          const summary = await inspectIntakeFolder(files, flags.folder);
          console.log(`Folder     ${summary.folderName}`);
          console.log(`Video ID   ${summary.videoCode || "(none)"}`);
          console.log(`Title      ${summary.title || "(none in the folder name)"}`);
          console.log(`.nfo       ${summary.nfoFileName ?? "(not found)"}`);
          console.log(`Thumbnail  ${summary.thumbnailFileName ?? `(no ${summary.videoCode || "<ID>"}.jpg or fanart.jpg)`}`);
          for (const file of summary.mp4Files) console.log(`Part       ${formatBytes(file.byteSize)}  ${file.fileName}`);
          if (summary.mp4Files.length === 0) console.log("Part       (no .mp4 at the top of this folder)");
          return;
        }
        const waiting = await listIntakeFiles(files);
        for (const file of waiting) console.log(`${file.modifiedAt.slice(0, 16)}  ${formatBytes(file.byteSize)}  ${file.fileName}`);
        console.log(`${waiting.length} file(s) waiting in ${settings.intakeFolder}`);
        return;
      }
      case "file": {
        // `--names "a.mp4,b.mp4"` files several intake files as one video's parts, in that
        // order; `--name` is the one-file shorthand. Commas inside a file name are not
        // supported here — the browser is the place for those.
        const names = (flags.names ?? flags.name ?? "")
          .split(",")
          .map((name) => name.trim())
          .filter((name) => name !== "");
        // `--folder` files a metadata folder whole: every .mp4 in it, the .nfo as the
        // description and fanart.jpg as the thumbnail — the same as the browser.
        if (names.length === 0 && !flags.folder) {
          throw new Error("--name (or --names, or --folder) is required: the file(s) in the intake folder.");
        }
        // `--pick <folder>` (relative to the intake folder; "" is the intake folder) with
        // `--name`/`--names`: picked files, their .nfo and <ID>.jpg found by ID (2026-12-10).
        const prefill =
          flags.pick !== undefined
            ? await prefillFromPickedFiles(files, deps.videoImageProcessor, flags.pick, names, listIntakeTagRules(deps.videoLibraryRepo))
            : flags.folder
              ? await prefillFromIntakeFolder(files, deps.videoImageProcessor, flags.folder, listIntakeTagRules(deps.videoLibraryRepo))
              : await prefillFromIntake(files, names);
        for (const note of prefill.notes ?? []) console.log(`Note: ${note}`);
        const sameName = prefill.relatedFiles?.sameNameFileNames ?? [];
        if (sameName.length > 0) console.log(`Also moving: ${sameName.join(", ")}`);
        const yes = (value: string | undefined, fallback: boolean) =>
          value === undefined ? fallback : ["yes", "true", "1", "y"].includes(value.toLowerCase());
        const list = (value: string | undefined) => (value ?? "").split(",");
        const fields = {
          intakeFileNames: prefill.parts.map((part) => part.fileName),
          videoCode: flags.code ?? prefill.videoCode,
          title: flags.title ?? prefill.title,
          description: flags.description ?? prefill.description,
          durationSeconds: flags.length ? parseLength(flags.length) : prefill.durationSeconds,
          isVr: yes(flags.vr, prefill.isVr),
          language: (flags.language as VideoLanguage | undefined) ?? "japanese",
          hasCaptions: yes(flags.captions, false),
          categories: list(flags.categories),
          // The .nfo's genres unless --tags is given, as the form prefills them.
          tags: flags.tags !== undefined ? list(flags.tags) : prefill.tags,
          // A metadata folder's .nfo actors unless --actors is given.
          actors: flags.actors !== undefined ? list(flags.actors) : prefill.actors,
          // The form's Personal rating and note (2026-12-10); the schema checks them.
          personalRating: flags.rating === undefined ? undefined : Number(flags.rating),
          personalNote: flags.note,
        };
        let video;
        if (prefill.pickFolder !== undefined) {
          // Moves the parts and the .nfo, then deletes the <ID>.jpg (its picture is in
          // `prefill.thumbnail`, saved below).
          const filed = await fileVideoFromPickedFiles(
            deps.videoLibraryRepo,
            files,
            { ...fields, pickFolder: prefill.pickFolder },
            null,
          );
          video = filed.video;
          for (const warning of filed.warnings) console.log(`Warning: ${warning}`);
        } else {
          video = await fileVideoFromIntake(
            deps.videoLibraryRepo,
            files,
            { ...fields, sourceFolder: prefill.sourceFolder },
            null,
          );
        }
        if (prefill.thumbnail) {
          await setVideoThumbnail(deps.videoLibraryRepo, files, deps.videoImageProcessor, {
            videoId: video.id,
            image: prefill.thumbnail as { mimeType: "image/jpeg"; base64Data: string },
          });
        }
        console.log(`Filed #${video.id} “${video.title}” as ${video.files.map((file) => file.relativePath).join(", ")}`);
        // "Erase source folder after intake" (2026-12-15): the browser's Yes, asked for up
        // front. A metadata folder only, and only while the switch is on — as the browser.
        // "Automatic Delete source folder" on (2026-12-21): erased with no flag, as the
        // browser erases with no prompt.
        if (settings.autoEraseSourceFolder && flags.folder && prefill.pickFolder === undefined) {
          try {
            console.log(`Erased ${await eraseIntakeSourceFolder(files, flags.folder)}`);
          } catch (error) {
            console.log(`Warning: the folder was not erased: ${error instanceof Error ? error.message : String(error)}`);
            process.exitCode = 1;
          }
        } else if (yes(flags["erase-folder"], false)) {
          if (!flags.folder || prefill.pickFolder !== undefined) {
            console.log("Warning: --erase-folder applies to --folder only; nothing was erased.");
          } else if (!settings.eraseSourceFolder) {
            console.log("Warning: Erase source folder after intake is off (erase-source-folder on); nothing was erased.");
          } else {
            try {
              console.log(`Erased ${await eraseIntakeSourceFolder(files, flags.folder)}`);
            } catch (error) {
              // The video is filed either way.
              console.log(`Warning: the folder was not erased: ${error instanceof Error ? error.message : String(error)}`);
              process.exitCode = 1;
            }
          }
        }
        return;
      }
      case "file-shorts": {
        // Short videos in a batch (2026-12-11): every listed file in `--pick` (relative to
        // the intake folder; "" is its top) becomes its own video, all sharing the tags.
        // `--all` takes every video file in that folder instead of `--names`.
        const pickFolder = flags.pick ?? "";
        const names =
          flags.all !== undefined
            ? (await browseIntakeFiles(files, pickFolder)).files.map((file) => file.fileName)
            : (flags.names ?? flags.name ?? "")
                .split(",")
                .map((name) => name.trim())
                .filter((name) => name !== "");
        const list = (value: string | undefined) => (value ?? "").split(",");
        const result = await fileShortVideos(
          deps.videoLibraryRepo,
          files,
          { pickFolder, intakeFileNames: names, categories: list(flags.categories), tags: list(flags.tags) },
          null,
        );
        for (const entry of result.filed) console.log(`Filed #${entry.videoId}  ${entry.fileName} -> ${entry.relativePath}`);
        for (const entry of result.failed) console.log(`FAILED  ${entry.fileName}: ${entry.error}`);
        console.log(`${result.filed.length} filed, ${result.failed.length} failed.`);
        if (result.failed.length > 0) process.exitCode = 1;
        return;
      }
      case "discard-uploads": {
        // "Upload several files" (2026-12-29): permanently deletes top-level video files
        // of the intake folder by name — what the screen does with uploads that failed to file.
        const fileNames = (flags.names ?? flags.name ?? "")
          .split(",")
          .map((name) => name.trim())
          .filter((name) => name !== "");
        const result = await discardIntakeUploads(files, { fileNames });
        for (const name of result.deleted) console.log(`Deleted  ${name}`);
        for (const entry of result.failed) console.log(`FAILED  ${entry.fileName}: ${entry.error}`);
        if (result.failed.length > 0) process.exitCode = 1;
        return;
      }
      case "autopilot": {
        // "Autopilot (#) on server" from the terminal (2026-12-22): the same run, in the
        // foreground, each log line printed as it happens. Folders are `|`-separated (a
        // folder name may hold a comma); picked files are each their own video.
        const items: IntakeQueueItem[] = [
          ...(flags.folders ?? flags.folder ?? "")
            .split("|")
            .map((folder) => folder.trim())
            .filter((folder) => folder !== "")
            .map((folder): IntakeQueueItem => ({ kind: "folder", folder, label: folderLabelOf(folder) })),
          ...(flags.pick !== undefined
            ? (flags.names ?? flags.name ?? "")
                .split(",")
                .map((name) => name.trim())
                .filter((name) => name !== "")
                .map((name): IntakeQueueItem => ({ kind: "pick", pickFolder: flags.pick ?? "", fileNames: [name], label: name }))
            : []),
        ];
        if (items.length === 0) {
          throw new Error('Use: video-library autopilot --folders "<path>|<path>" and/or --pick DIR --names "a.mp4,b.mp4" [--erase-folder yes]');
        }
        const eraseAfterFiling = ["yes", "true", "1", "y"].includes((flags["erase-folder"] ?? "").toLowerCase());
        // The Queue card's category pick (2026-12-27): JAV unless given; the first is the folder.
        const categories = autopilotCategoriesSchema.parse((flags.categories ?? flags.category ?? "").split(","));
        const registry = new VideoAutopilotJobRegistry({
          onLine: (tone, text) => console.log(`${tone === "warning" ? "Warning: " : ""}${text}`),
        });
        const opened = registry.create(items, "cli", eraseAfterFiling);
        if (!opened) throw new Error("Autopilot could not start.");
        opened.reporter.log("info", autopilotLog.filingUnder(categories));
        const outcome = await runIntakeAutopilot(
          items,
          autopilotStepsFor({
            repo: deps.videoLibraryRepo,
            files,
            processor: deps.videoImageProcessor,
            frames: deps.videoFrameGrabber(settings.ffmpegPath),
            tagRules: listIntakeTagRules(deps.videoLibraryRepo),
            createdBy: null,
          }),
          {
            shouldErase: () => settings.autoEraseSourceFolder || (settings.eraseSourceFolder && eraseAfterFiling),
            categories,
          },
          opened.reporter,
        );
        registry.finish(opened.id, outcome);
        if (outcome.skipped > 0) process.exitCode = 1;
        return;
      }
      case "random": {
        // The Home screen's "🎲 Random video" (2026-12-23): one video drawn from the Home
        // list (short videos left off unless --shorts), narrowed by tags (each one narrows).
        const tags = (flags.tags ?? flags.tag ?? "").split(",").filter((tag) => tag.trim() !== "");
        const pool = withoutShortVideos(listVideos(deps.videoLibraryRepo), { showShortVideos: flags.shorts !== undefined });
        const picked = pickRandomVideo(pool, { tags });
        if (picked === undefined) {
          console.error(tags.length > 0 ? `No video has all of these tags: ${tags.join(", ")}` : "No videos in the library.");
          process.exitCode = 1;
          return;
        }
        console.log(`#${picked.id}  ${picked.videoCode !== "" ? `${picked.videoCode}  ` : ""}${picked.title}  ${formatDuration(picked.durationSeconds)}  [${picked.tags.join(", ")}]`);
        console.log(`Drawn from ${videosWithTags(pool, tags).length} video(s).`);
        return;
      }
      case "shorts": {
        // The Short Videos screen's list (2026-12-11): every short video, narrowed by tags
        // (each one narrows) and the search.
        const tags = (flags.tags ?? flags.tag ?? "").split(",").filter((tag) => tag.trim() !== "");
        const videos = filterShortVideos(listVideos(deps.videoLibraryRepo), { search: flags.search, tags });
        for (const video of videos) {
          console.log(`#${video.id}  ${video.title}  ${formatDuration(video.durationSeconds)}  [${video.tags.join(", ")}]`);
        }
        console.log(`${videos.length} short video(s).`);
        return;
      }
      case "keywords": {
        const videos = listVideos(deps.videoLibraryRepo);
        if (flags.word) {
          for (const video of videosForKeyword(videos, flags.word)) console.log(`#${video.id}  ${video.title}`);
          return;
        }
        const ranking = rankVideoKeywords(videos, { excludedWords: settings.ignoredKeywords });
        for (const keyword of ranking.keywords) console.log(`${String(keyword.videoCount).padStart(5)}  ${keyword.word}`);
        console.log(`${ranking.keywords.length} of ${ranking.totalWords} words. Ignored: ${settings.ignoredKeywords.join(", ") || "none"}`);
        return;
      }
      case "review": {
        const review = await reviewVideoLibrary(listVideos(deps.videoLibraryRepo), files);
        console.log(`Possible duplicates: ${review.duplicateGroups.length} group(s)`);
        for (const group of review.duplicateGroups) {
          const { file } = group[0];
          const where = group.map((entry) => `#${entry.video.id} part ${entry.file.partNumber}`).join(", ");
          console.log(`  ${formatBytes(file.fileSizeBytes)}, ${formatDuration(file.durationSeconds)}: ${where}`);
        }
        console.log(`Same video ID: ${review.sameIdGroups.length} group(s)`);
        for (const group of review.sameIdGroups) {
          const where = group.files
            .map((entry) => `#${entry.video.id} part ${entry.file.partNumber} (${formatBytes(entry.file.fileSizeBytes)})`)
            .join(", ");
          console.log(`  ${group.videoCode}: ${where}`);
        }
        if (!review.isLibraryConfigured) console.log("Missing files: not checked — no library folder is set.");
        else {
          console.log(`Missing files: ${review.missingFiles.length}`);
          for (const entry of review.missingFiles) {
            console.log(`  #${entry.video.id} part ${entry.file.partNumber}  ${entry.file.relativePath}`);
          }
        }
        return;
      }
      case "clean-duplicates": {
        const review = await reviewVideoLibrary(listVideos(deps.videoLibraryRepo), files);
        if (!review.isLibraryConfigured) throw new Error("No library folder is set.");
        const plan = planDuplicateCleanup(review.duplicateGroups, new Set(review.missingFiles.map(({ file }) => file.id)));
        if (flags["dry-run"] !== undefined) {
          for (const entry of plan) console.log(`Would remove #${entry.videoId}  ${entry.relativePath}  (keeping #${entry.keptVideoId})`);
          console.log(`${plan.length} file(s) would be deleted.`);
          return;
        }
        let failed = 0;
        for (const entry of plan) {
          console.log(`removing ${entry.relativePath}...`);
          try {
            const { leftBehind } = await cleanUpDuplicateFile(deps.videoLibraryRepo, files, entry.fileId);
            if (leftBehind.length > 0) console.log(`  removed, but could not delete: ${leftBehind.join(", ")}`);
          } catch (error) {
            failed += 1;
            console.log(`  failed: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
        console.log(`${plan.length - failed} removed, ${failed} failed.`);
        if (failed > 0) process.exitCode = 1;
        return;
      }
      case "relocate-screenshots": {
        const dryRun = flags["dry-run"] !== undefined;
        const result = await relocateLegacyScreenshots(deps.videoLibraryRepo, files, { dryRun });
        const verb = dryRun ? "Would move" : "Moved";
        for (const entry of result.moved) console.log(`${verb} #${entry.videoId}  ${entry.from}  ->  ${entry.to}`);
        for (const entry of result.failed) console.log(`NOT moved #${entry.videoId}  ${entry.path}: ${entry.reason}`);
        console.log(`${verb} ${result.moved.length} screenshot(s); ${result.failed.length} not moved.`);
        if (result.failed.length > 0) process.exitCode = 1;
        return;
      }
      case "relocate-thumbnails": {
        const dryRun = flags["dry-run"] !== undefined;
        const result = await relocateLegacyThumbnails(deps.videoLibraryRepo, files, { dryRun });
        const verb = dryRun ? "Would write" : "Wrote";
        for (const entry of result.moved) console.log(`${verb} #${entry.videoId}  ->  ${entry.to}`);
        for (const entry of result.failed) console.log(`NOT written #${entry.videoId}: ${entry.reason}`);
        console.log(`${verb} ${result.moved.length} thumbnail(s); ${result.failed.length} not written.`);
        if (result.failed.length > 0) process.exitCode = 1;
        return;
      }
      case "favorites": {
        for (const entry of listFavoriteVideos(deps.videoLibraryRepo)) {
          console.log(`#${entry.video.id}  ${entry.video.title}  (${entry.favoritedAt.slice(0, 10)})${entry.note ? `  — ${entry.note}` : ""}`);
        }
        return;
      }
      case "albums": {
        if (flags.id) {
          const album = getVideoAlbum(deps.videoLibraryRepo, Number(flags.id));
          if (!album) throw new Error(`There is no album with id ${flags.id}.`);
          console.log(`${album.name}${album.description ? `  — ${album.description}` : ""}`);
          album.videos.forEach((video, index) => console.log(`  ${index + 1}. #${video.id}  ${video.title}`));
          return;
        }
        for (const album of listVideoAlbums(deps.videoLibraryRepo)) {
          console.log(`#${album.id}  ${album.name}  (${album.videoCount} video${album.videoCount === 1 ? "" : "s"})`);
        }
        return;
      }
      case "resume": {
        // "Resume video when playing again", the Configuration screen's switch.
        const [value] = rest;
        if (value === undefined) {
          console.log(`Resume video when playing again: ${settings.resumePlayback ? "on" : "off"}`);
          return;
        }
        if (value !== "on" && value !== "off") throw new Error("Use: video-library resume [on|off]");
        const next = setVideoResumePlayback(deps.moduleRepo, deps.moduleSettingsRepo, value === "on");
        console.log(`Resume video when playing again: ${next.resumePlayback ? "on" : "off"}`);
        return;
      }
      case "positions": {
        // Each reader's own (migration 0201), so a user is required, by username as the
        // calculator's CLI takes it.
        const username = flags.user;
        if (!username) throw new Error("positions needs --user <username>.");
        const user = listUsers(deps.userRepo).find((candidate) => candidate.username === username);
        if (!user) throw new Error(`There is no user called "${username}".`);
        if (flags.clear) {
          clearWatchPosition(deps.videoLibraryRepo, user.id, Number(flags.clear));
          console.log(`Forgot where ${username} stopped in video #${flags.clear}.`);
          return;
        }
        for (const entry of listWatchPositions(deps.videoLibraryRepo, user.id)) {
          const { resume } = entry;
          const part = resume.partCount > 1 ? `part ${resume.partIndex + 1}/${resume.partCount}, ` : "";
          console.log(
            `#${entry.video.id}  ${entry.video.title}  ${part}${formatDuration(resume.positionSeconds)}` +
              `  (${Math.round(resume.progress * 100)}%, ${entry.updatedAt})`,
          );
        }
        return;
      }
      case "entries": {
        // Library Entries: the same resolve the screen runs on ?saved= / ?filter=.
        const savedId = flags.saved ? Number(flags.saved) : undefined;
        const resolved = resolveVideoEntriesFilter(deps.videoLibraryRepo, { savedId, query: flags.filter });
        if (resolved.error) throw new Error(resolved.error);
        const videos = findVideosByFilter(deps.videoLibraryRepo, resolved.filter);
        console.log(`Filter: ${describeVideoFilter(resolved.filter)}`);
        for (const video of videos) {
          const code = video.videoCode === "" ? "" : `[${video.videoCode}] `;
          console.log(`#${video.id}  ${code}${video.title}  ${formatDuration(video.durationSeconds)}  ${video.isVr ? "VR" : "flat"}`);
        }
        console.log(`${videos.length} video(s).`);
        return;
      }
      case "filters": {
        for (const saved of listSavedVideoFilters(deps.videoLibraryRepo)) {
          const category = saved.category === "" ? "" : `  [${saved.category}]`;
          console.log(`#${saved.id}  ${saved.name}${category}  ${formatVideoFilterQuery(saved.filter) || "(no conditions)"}`);
        }
        return;
      }
      case "filter-save": {
        if (!flags.name || !flags.filter) throw new Error("filter-save needs --name and --filter.");
        const saved = saveSavedVideoFilter(deps.videoLibraryRepo, {
          id: flags.id ? Number(flags.id) : undefined,
          name: flags.name,
          category: flags.category ?? "",
          description: flags.description ?? "",
          filter: parseVideoFilterQuery(flags.filter),
        });
        console.log(`Saved filter #${saved.id} "${saved.name}": ${describeVideoFilter(saved.filter)}`);
        return;
      }
      case "filter-delete": {
        deleteSavedVideoFilter(deps.videoLibraryRepo, Number(flags.id));
        console.log(`Deleted filter #${flags.id}. No videos were changed.`);
        return;
      }
      case "tag-rules": {
        for (const rule of listIntakeTagRules(deps.videoLibraryRepo)) {
          console.log(`#${rule.id}  ${rule.inputTag}  →  ${rule.skip ? "(do not add)" : rule.targetTags.join(" + ")}`);
        }
        return;
      }
      case "tag-rule-save": {
        if (!flags.input) throw new Error("tag-rule-save needs --input, and --to or --skip.");
        const rule = saveIntakeTagRule(deps.videoLibraryRepo, {
          id: flags.id ? Number(flags.id) : undefined,
          inputTag: flags.input,
          skip: flags.skip !== undefined,
          targetTags: (flags.to ?? "").split(","),
        });
        console.log(`Saved rule #${rule.id}: ${rule.inputTag} → ${rule.skip ? "(do not add)" : rule.targetTags.join(" + ")}`);
        return;
      }
      case "tag-rule-delete": {
        deleteIntakeTagRule(deps.videoLibraryRepo, Number(flags.id));
        console.log(`Deleted rule #${flags.id}. Videos already filed keep their tags.`);
        return;
      }
      case "templates": {
        for (const template of listVideoPrefillTemplates(deps.videoLibraryRepo)) {
          console.log(`#${template.id}  ${template.name}${template.isEnabled ? "" : "  (disabled)"}  ${describeVideoPrefillFields(template.fields)}`);
        }
        return;
      }
      default:
        console.error(
          "Usage: video-library list [--actor NAME] | entries [--filter Q | --saved ID] | filters | filter-save --name N --filter Q [--category C] [--description D] [--id ID] | filter-delete --id ID | tag-rules | tag-rule-save --input TAG (--to A,B | --skip) [--id ID] | tag-rule-delete --id ID | actors | actor --name N | actor-save --name N [--description T] | actor-rename --name N --to M | actor-headshot --name N --file F|--clear | actor-delete --name N | actor-favorite --name N [--off] | show --id N | missing-files --id N | remove-part --file ID [--to-intake] | intake | file --name FILE [--title ...] | file-shorts --pick DIR --names A,B|--all [--tags T] [--categories C] | discard-uploads --names A,B | shorts [--tags T] [--search S] | random [--tags T] [--shorts] | keywords [--word W] | review | relocate-screenshots [--dry-run] | relocate-thumbnails [--dry-run] | templates | favorites | albums [--id N] | positions --user NAME [--clear ID] | resume [on|off] | personal --id N [--rating 0-5] [--note TEXT] | bookmarks [--id N] [--by category|tag [--group NAME]] | bookmark-add --id N --at T [--part P] [--note TEXT] | bookmark-edit --bookmark B [--at T] [--note TEXT] | bookmark-delete --bookmark B | bookmark-note [on|off] | erase-source-folder [on|off] | auto-erase-source-folder [on|off] | check-duplicate-id [on|off] | preview-autoplay [on|off] | library-rooms [--room R [--reset | --size S --floor F --carpet-pattern P --carpet-color C|theme --carpet ID|none --wall-texture T --wall-color HEX|theme --wall ID|none --furniture on|off --plants on|off --projector on|off]]",
        );
        process.exitCode = 1;
    }
  } catch (error) {
    console.error(messageOf(error));
    process.exitCode = 1;
  }
}

/** `--length`, through the same reader the editor's length box uses. */
function parseLength(text: string): number {
  const seconds = parseDuration(text);
  if (seconds === undefined) throw new Error(`--length "${text}" is not a length. Use 1:30:05, 90:05 or seconds.`);
  return seconds;
}
