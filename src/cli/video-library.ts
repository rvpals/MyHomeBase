import {
  VIDEO_LANGUAGE_LABELS,
  describeVideoPrefillFields,
  getVideoAlbum,
  listFavoriteVideos,
  listVideoAlbums,
  listVideoPrefillTemplates,
  rankVideoKeywords,
  reviewVideoLibrary,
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
  prefillFromIntakeFolder,
  setVideoThumbnail,
  type VideoLanguage,
} from "@/lib/video-library";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { deps } from "@/lib/wiring";
import { parseFlags } from "./parse-flags";

/**
 * The Video Library from the terminal — the same use-cases the web app's screens call,
 * through the same `index.ts` and the same `deps`.
 *
 *   video-library list [--search beach] [--category Drama] [--tag Sea] [--kind vr|flat]
 *   video-library show --id 17
 *   video-library intake
 *   video-library intake --folder "/volume1/drop/ABP-073 [Prestige] - Some text"   (a metadata folder)
 *   video-library file --name "drop.mp4" --title "Beach" [--code 3DVR-344]
 *   video-library file --names "part1.mp4,part2.mp4" ...   (several files, one video)
 *   video-library file --folder "<full path>" ...   (a metadata folder: ID, title, .nfo, fanart)
 *        [--vr yes|no] [--language japanese|chinese|english] [--captions yes|no]
 *        [--length 1:30:05] [--description "..."] [--categories "A,B"] [--tags "C,D"]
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
        for (const shot of screenshots) console.log(`Screenshot ${shot.sortOrder}: ${shot.relativePath}`);
        return;
      }
      case "intake": {
        if (flags.folder) {
          // A metadata folder: what File it would start from (2026-12-07).
          const summary = await inspectIntakeFolder(files, flags.folder);
          console.log(`Folder     ${summary.folderName}`);
          console.log(`Video ID   ${summary.videoCode || "(none)"}`);
          console.log(`Title      ${summary.title || "(none in the folder name)"}`);
          console.log(`.nfo       ${summary.nfoFileName ?? "(not found)"}`);
          console.log(`Thumbnail  ${summary.fanartFileName ?? "(no fanart.jpg)"}`);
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
        const prefill = flags.folder
          ? await prefillFromIntakeFolder(files, deps.videoImageProcessor, flags.folder)
          : await prefillFromIntake(files, names);
        for (const note of prefill.notes ?? []) console.log(`Note: ${note}`);
        const yes = (value: string | undefined, fallback: boolean) =>
          value === undefined ? fallback : ["yes", "true", "1", "y"].includes(value.toLowerCase());
        const list = (value: string | undefined) => (value ?? "").split(",");
        const video = await fileVideoFromIntake(
          deps.videoLibraryRepo,
          files,
          {
            intakeFileNames: prefill.parts.map((part) => part.fileName),
            sourceFolder: prefill.sourceFolder,
            videoCode: flags.code ?? prefill.videoCode,
            title: flags.title ?? prefill.title,
            description: flags.description ?? prefill.description,
            durationSeconds: flags.length ? parseLength(flags.length) : prefill.durationSeconds,
            isVr: yes(flags.vr, prefill.isVr),
            language: (flags.language as VideoLanguage | undefined) ?? "japanese",
            hasCaptions: yes(flags.captions, false),
            categories: list(flags.categories),
            tags: list(flags.tags),
          },
          null,
        );
        if (prefill.thumbnail) {
          await setVideoThumbnail(deps.videoLibraryRepo, deps.videoImageProcessor, {
            videoId: video.id,
            image: prefill.thumbnail as { mimeType: "image/jpeg"; base64Data: string },
          });
        }
        console.log(`Filed #${video.id} “${video.title}” as ${video.files.map((file) => file.relativePath).join(", ")}`);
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
        if (!review.isLibraryConfigured) console.log("Missing files: not checked — no library folder is set.");
        else {
          console.log(`Missing files: ${review.missingFiles.length}`);
          for (const entry of review.missingFiles) {
            console.log(`  #${entry.video.id} part ${entry.file.partNumber}  ${entry.file.relativePath}`);
          }
        }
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
      case "templates": {
        for (const template of listVideoPrefillTemplates(deps.videoLibraryRepo)) {
          console.log(`#${template.id}  ${template.name}${template.isEnabled ? "" : "  (disabled)"}  ${describeVideoPrefillFields(template.fields)}`);
        }
        return;
      }
      default:
        console.error(
          "Usage: video-library list | show --id N | intake | file --name FILE [--title ...] | keywords [--word W] | review | templates | favorites | albums [--id N]",
        );
        process.exitCode = 1;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

/** `--length`, through the same reader the editor's length box uses. */
function parseLength(text: string): number {
  const seconds = parseDuration(text);
  if (seconds === undefined) throw new Error(`--length "${text}" is not a length. Use 1:30:05, 90:05 or seconds.`);
  return seconds;
}
