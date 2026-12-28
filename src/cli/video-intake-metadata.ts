import { VideoAutopilotJobRegistry, getVideoLibrarySettings, listIntakeTagRules } from "@/lib/video-library";
import {
  getIntakeMetadataSettings,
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
 * it happens. Both folders must be inside Video Library Preparation's root.
 *
 *   intake-with-metadata --in <folder>                         list what the input holds, with IDs
 *   intake-with-metadata --in <folder> --out <folder> --all    run every video that can be queued
 *   intake-with-metadata --in … --out … --names "A.mp4|DEVR-066 (vr)"   only these (`|`-separated)
 *     [--categories "JAV,VR"] [--clean-up false] [--screenshots false] [--erase-folder yes]
 *
 * Ctrl+C stops it the hard way.
 */
export async function intakeWithMetadataCommand(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  const root = getVideoPrepRoot(deps.moduleRepo, deps.moduleSettingsRepo);
  try {
    if (!flags.in) throw new Error('Use: intake-with-metadata --in <folder> [--out <folder> --all | --names "a.mp4|folder"]');
    const listing = await listIntakeMetadataInput(root, flags.in, deps.videoPrepDeps.files);

    if (!flags.out) {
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
        outputPath: flags.out,
        items,
        eraseAfterFiling: ["yes", "true", "1", "y"].includes((flags["erase-folder"] ?? "").toLowerCase()),
        categories: (flags.categories ?? flags.category ?? "").split(","),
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
      { startedBy: "cli", readEraseSettings: () => getIntakeMetadataSettings(deps.moduleRepo, deps.moduleSettingsRepo) },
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
