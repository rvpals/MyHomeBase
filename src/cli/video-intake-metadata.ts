import { VideoAutopilotJobRegistry, getVideoLibrarySettings, listIntakeTagRules } from "@/lib/video-library";
import {
  listIntakeMetadataInput,
  startIntakeWithMetadata,
  type IntakeMetadataItem,
} from "@/lib/video-intake-metadata";
import { getVideoPrepRoot } from "@/lib/video-prep";
import { deps } from "@/lib/wiring";
import { parseFlags } from "./parse-flags";

/**
 * Video Library → Intake with metadata, from the terminal (Min, 2026-12-28) — the same
 * run the screen starts on the server, here in the foreground, each log line printed as
 * it happens. The input folder must be inside Video Library Preparation's root; each
 * video is built in `<input>/.intake-work/`, removed when the run ends.
 *
 *   intake-with-metadata --in <folder>                         list what the input holds, with IDs
 *   intake-with-metadata --in <folder> --all                   run every video that can be queued
 *   intake-with-metadata --in … --names "A.mp4|DEVR-066 (vr)"  only these (`|`-separated)
 *     [--categories "JAV,VR"] [--tags "a,b"] [--clean-up false] [--screenshots false]
 *
 * `--tags` are added to every video's parsed tags. A video whose ID is already in the
 * library is skipped before anything is looked up.
 *
 * Ctrl+C stops it the hard way: the next run in that input puts back what it left.
 */
export async function intakeWithMetadataCommand(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  const root = getVideoPrepRoot(deps.moduleRepo, deps.moduleSettingsRepo);
  try {
    if (!flags.in) throw new Error('Use: intake-with-metadata --in <folder> [--all | --names "a.mp4|folder"]');
    if (flags.out !== undefined) throw new Error("--out is gone: the run builds each video in <input>/.intake-work and removes it.");
    const listing = await listIntakeMetadataInput(root, flags.in, deps.videoPrepDeps.files);

    if (flags.all === undefined && flags.names === undefined) {
      console.log(`In ${listing.inputPath}: ${listing.candidates.length} video(s), ${listing.otherFiles} other file(s) left alone.`);
      for (const candidate of listing.candidates) {
        const what = candidate.kind === "folder" ? `Folder (${candidate.partCount} part(s))` : "File";
        const id = candidate.videoCode || "no ID";
        const note = candidate.personalNote !== "" ? ` · note: ${candidate.personalNote}` : "";
        const skip = candidate.skipReason ? ` · can't be queued: ${candidate.skipReason}` : "";
        console.log(`${what.padEnd(20)} ${candidate.name}  [${id}${note}${skip}]`);
      }
      return;
    }

    const wanted = (flags.names ?? "").split("|").map((name) => name.trim()).filter((name) => name !== "");
    if (flags.all === undefined && wanted.length === 0) throw new Error('Give --all, or --names "a.mp4|folder".');
    const items: IntakeMetadataItem[] = [];
    for (const candidate of listing.candidates) {
      if (flags.all === undefined && !wanted.includes(candidate.name)) continue;
      if (candidate.skipReason) {
        console.log(`Left out ${candidate.name}: ${candidate.skipReason}.`);
        continue;
      }
      items.push({ kind: candidate.kind, name: candidate.name });
    }
    for (const name of wanted) {
      if (!listing.candidates.some((candidate) => candidate.name === name)) console.log(`Not in the input folder: ${name}`);
    }

    const settings = getVideoLibrarySettings(deps.moduleRepo, deps.moduleSettingsRepo);
    const registry = new VideoAutopilotJobRegistry({
      onLine: (tone, text) => console.log(`${tone === "warning" ? "Warning: " : ""}${text}`),
    });
    const started = await startIntakeWithMetadata(
      {
        inputPath: flags.in,
        items,
        categories: (flags.categories ?? flags.category ?? "").split(","),
        tags: (flags.tags ?? flags.tag ?? "").split(","),
        cleanUpInput: (flags["clean-up"] ?? "true").toLowerCase() !== "false",
        downloadScreenshots: (flags.screenshots ?? "true").toLowerCase() !== "false",
      },
      {
        intake: {
          repo: deps.videoLibraryRepo,
          files: { store: deps.videoLibraryFileStore, libraryRoot: settings.libraryFolder, intakeRoot: settings.intakeFolder },
          processor: deps.videoImageProcessor,
          frames: deps.videoFrameGrabber(settings.ffmpegPath),
          tagRules: listIntakeTagRules(deps.videoLibraryRepo),
          createdBy: null,
        },
        prep: deps.videoPrepDeps,
        root,
      },
      registry,
      { startedBy: "cli" },
    );
    if (!started.ok) throw new Error(started.error);

    // The run is not awaited by `start`: wait here until it ends.
    while (registry.isRunning()) await new Promise((resolve) => setTimeout(resolve, 500));
    const job = registry.snapshot();
    if (!job || job.status === "failed" || job.skipped > 0) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
