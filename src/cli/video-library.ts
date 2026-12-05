import {
  VIDEO_LANGUAGE_LABELS,
  describeVideoPrefillFields,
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
 *   video-library file --name "drop.mp4" --title "Beach" [--code 3DVR-344]
 *        [--vr yes|no] [--language japanese|chinese|english] [--captions yes|no]
 *        [--length 1:30:05] [--description "..."] [--categories "A,B"] [--tags "C,D"]
 *
 * `file` MOVES the intake file into the library folder, exactly as the browser's
 * File video button does. Any field not given takes what `prefillFromIntake` worked out
 * (code, title, VR, length), the same starting point the New Video form shows.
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
            }  ${formatBytes(video.fileSizeBytes)}  ${video.relativePath}`,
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
        console.log(`File: ${video.relativePath}  (was ${video.originalFileName}, ${formatBytes(video.fileSizeBytes)})`);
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
        const waiting = await listIntakeFiles(files);
        for (const file of waiting) console.log(`${file.modifiedAt.slice(0, 16)}  ${formatBytes(file.byteSize)}  ${file.fileName}`);
        console.log(`${waiting.length} file(s) waiting in ${settings.intakeFolder}`);
        return;
      }
      case "file": {
        if (!flags.name) throw new Error("--name is required: the file's name in the intake folder.");
        const prefill = await prefillFromIntake(files, flags.name);
        const yes = (value: string | undefined, fallback: boolean) =>
          value === undefined ? fallback : ["yes", "true", "1", "y"].includes(value.toLowerCase());
        const list = (value: string | undefined) => (value ?? "").split(",");
        const video = await fileVideoFromIntake(
          deps.videoLibraryRepo,
          files,
          {
            intakeFileName: prefill.fileName,
            videoCode: flags.code ?? prefill.videoCode,
            title: flags.title ?? prefill.title,
            description: flags.description ?? "",
            durationSeconds: flags.length ? parseLength(flags.length) : prefill.durationSeconds,
            isVr: yes(flags.vr, prefill.isVr),
            language: (flags.language as VideoLanguage | undefined) ?? "japanese",
            hasCaptions: yes(flags.captions, false),
            categories: list(flags.categories),
            tags: list(flags.tags),
          },
          null,
        );
        console.log(`Filed #${video.id} “${video.title}” as ${video.relativePath}`);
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
          console.log(`  ${formatBytes(group[0].fileSizeBytes)}, ${formatDuration(group[0].durationSeconds)}: ${group.map((video) => `#${video.id}`).join(", ")}`);
        }
        if (!review.isLibraryConfigured) console.log("Missing files: not checked — no library folder is set.");
        else {
          console.log(`Missing files: ${review.missingFiles.length}`);
          for (const video of review.missingFiles) console.log(`  #${video.id}  ${video.relativePath}`);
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
          "Usage: video-library list | show --id N | intake | file --name FILE [--title ...] | keywords [--word W] | review | templates",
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
