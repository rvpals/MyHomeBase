import {
  VideoPrepError,
  getVideoPrepRoot,
  prepareVideos,
  videoPrepRunSchema,
  type VideoPrepReporter,
} from "@/lib/video-prep";
import { deps } from "@/lib/wiring";
import { parseFlags } from "./parse-flags";

/**
 * Tools → Video Library Preparation, from the terminal — the same use-case the screen
 * runs, confined to the same admin-configured root folder.
 *
 *   video-prep --in /volume1/video/inbox --out /volume1/video/ready
 *   video-prep --in … --out … --clean-up true     move (not copy) each video, so the input is gone
 *   video-prep --in … --out … --vr true           each sub-folder of --in is one VR video
 *   video-prep --in … --out … --screenshots false  no <ID>_SS_01.jpg / _02 (on by default)
 *
 * Ctrl+C stops it the hard way; there is no Stop between files here.
 */
export async function videoPrepCommand(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  const parsed = videoPrepRunSchema.safeParse({
    inputPath: flags.in ?? "",
    outputPath: flags.out ?? "",
    // `--clean-up true`, with a value: `parseFlags` reads the next argument as the value.
    cleanUpInput: flags["clean-up"] !== undefined && flags["clean-up"].toLowerCase() !== "false",
    vrMode: flags.vr !== undefined && flags.vr.toLowerCase() !== "false",
    // On unless `--screenshots false` (2026-12-27).
    downloadScreenshots: flags.screenshots === undefined || flags.screenshots.toLowerCase() !== "false",
  });
  if (!parsed.success) {
    console.error(parsed.error.issues[0]?.message ?? "Check the flags.");
    console.error("Usage: video-prep --in <folder> --out <folder> [--clean-up true] [--vr true] [--screenshots false]");
    process.exitCode = 1;
    return;
  }

  const reporter: VideoPrepReporter = {
    log: (level, text) => (level === "error" ? console.error(text) : console.log(text)),
    progress: () => {},
    shouldStop: () => false,
  };

  try {
    const root = getVideoPrepRoot(deps.moduleRepo, deps.moduleSettingsRepo);
    const summary = await prepareVideos(parsed.data, root, deps.videoPrepDeps, reporter);
    if (summary.failed > 0 || summary.gaveUp !== undefined) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof VideoPrepError ? error.message : `Preparation failed: ${String(error)}`);
    process.exitCode = 1;
  }
}
