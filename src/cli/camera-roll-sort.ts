import {
  CameraRollError,
  cameraRollRunSchema,
  getCameraRollRoot,
  sortCameraRoll,
  type CameraRollReporter,
} from "@/lib/camera-roll";
import { deps } from "@/lib/wiring";
import { parseFlags } from "./parse-flags";

/**
 * Tools → Camera Roll Sorter, from the terminal — the same use-case the screen runs,
 * confined to the same admin-configured root folder.
 *
 *   camera-roll-sort --source /volume1/photo/inbox --target /volume1/photo/2026
 *   camera-roll-sort --source … --target … --keep false --format "YYYY-MM-DD HH.mm.SS"
 *   camera-roll-sort --source … --target … --dry-run true     log only, change nothing
 *   camera-roll-sort --source … --target … --verify true      compare renamed copies to originals
 *
 * `--keep` defaults to true (copy, originals untouched); `--keep false` moves. The
 * gallery is skipped here — there is no screen to show it on.
 */
export async function cameraRollSortCommand(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  const parsed = cameraRollRunSchema.safeParse({
    sourcePath: flags.source ?? "",
    targetPath: flags.target ?? "",
    keepOriginals: flags.keep === undefined ? true : flags.keep.toLowerCase() !== "false",
    // `--dry-run true`, with a value: `parseFlags` reads the next argument as the value,
    // so a bare `--dry-run` would swallow the flag after it.
    dryRun: flags["dry-run"] !== undefined && flags["dry-run"].toLowerCase() !== "false",
    verifyAfter: flags.verify !== undefined && flags.verify.toLowerCase() !== "false",
    ...(flags.format ? { nameFormat: flags.format } : {}),
  });
  if (!parsed.success) {
    console.error(parsed.error.issues[0]?.message ?? "Check the flags.");
    console.error("Usage: camera-roll-sort --source <folder> --target <folder> [--keep true|false] [--verify true] [--dry-run true] [--format YYYYMMDD_HHMMSS]");
    process.exitCode = 1;
    return;
  }

  let lastPercent = -1;
  const reporter: CameraRollReporter = {
    log: (level, text) => (level === "error" ? console.error(text) : console.log(text)),
    progress: (done, total) => {
      const percent = total === 0 ? 100 : Math.floor((done / total) * 100);
      if (percent % 10 === 0 && percent !== lastPercent) {
        lastPercent = percent;
        console.log(`  … ${percent}%`);
      }
    },
    thumbnail: () => {},
  };

  try {
    const root = getCameraRollRoot(deps.moduleRepo, deps.moduleSettingsRepo);
    const summary = await sortCameraRoll(parsed.data, root, { files: deps.cameraRollFiles }, reporter);
    console.log(
      `${summary.dryRun ? "DRY RUN — would rename" : "Renamed"} ${summary.renamed}, left as is ${summary.leftAsIs}, failed ${summary.failed}` +
        ` (${summary.photos} photos, ${summary.videos} videos, ${summary.misc} other).` +
        (parsed.data.verifyAfter && !summary.dryRun
          ? ` Verified ${summary.verified}, MISMATCHED ${summary.mismatched}.`
          : ""),
    );
    if (summary.failed > 0 || summary.mismatched > 0) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof CameraRollError ? error.message : `Sort failed: ${String(error)}`);
    process.exitCode = 1;
  }
}
