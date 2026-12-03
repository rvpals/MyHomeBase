import path from "node:path";
import type { ConcurrencyLimit } from "../shared/concurrency";
import type { CameraRollFileStore } from "./ports";
import type { CameraRollReporter, VerifyPair } from "./types";

// "Verify the files after processing": every renamed photo and video is compared with
// the original it was copied from. Only possible when the originals were kept.
//
// Two checks, cheapest first: the sizes, which settle most bad copies without reading
// a byte, then a SHA-256 of each file. Both files are read in full for the hash, so
// this is as slow as reading the roll twice — the price of actually proving the copy.

export interface VerifyResult {
  verified: number;
  mismatched: number;
}

/**
 * Compares every pair, `limit` at a time, and logs one line per pair. A mismatch or an
 * unreadable file is an error line and counts as `mismatched`; nothing is deleted or
 * copied again. `onStep` is called once per pair, for the progress bar.
 */
export async function verifyCopies(
  pairs: VerifyPair[],
  files: CameraRollFileStore,
  limit: ConcurrencyLimit,
  reporter: CameraRollReporter,
  onStep: () => void,
): Promise<VerifyResult> {
  const result: VerifyResult = { verified: 0, mismatched: 0 };
  if (pairs.length === 0) return result;

  reporter.log("info", "Starting verification of the files after processing...");
  await Promise.all(
    pairs.map((pair) =>
      limit(async () => {
        const original = path.basename(pair.originalPath);
        const copy = `${path.basename(path.dirname(pair.copyPath))}/${path.basename(pair.copyPath)}`;
        try {
          const problem = await compare(pair, files);
          if (problem === undefined) {
            result.verified += 1;
            reporter.log("info", `Verified ${original} = ${copy}`);
          } else {
            result.mismatched += 1;
            reporter.log("error", `MISMATCH: ${copy} is not the same as ${original} — ${problem}.`);
          }
        } catch (error) {
          result.mismatched += 1;
          reporter.log(
            "error",
            `Could not verify ${copy} against ${original}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
        onStep();
      }),
    ),
  );

  reporter.log(
    result.mismatched > 0 ? "warn" : "info",
    `Verification finished: ${result.verified} of ${pairs.length} files match their original` +
      (result.mismatched > 0 ? `, ${result.mismatched} DO NOT — see the errors above.` : "."),
  );
  return result;
}

/** Why the copy differs, or `undefined` when it is identical. */
async function compare(pair: VerifyPair, files: CameraRollFileStore): Promise<string | undefined> {
  const [originalStat, copyStat] = await Promise.all([files.stat(pair.originalPath), files.stat(pair.copyPath)]);
  if (originalStat.size !== copyStat.size) {
    return `the sizes differ (${originalStat.size} vs ${copyStat.size} bytes)`;
  }
  const [originalHash, copyHash] = await Promise.all([files.hashFile(pair.originalPath), files.hashFile(pair.copyPath)]);
  return originalHash === copyHash ? undefined : "the contents differ (SHA-256)";
}
