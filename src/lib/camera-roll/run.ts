import type { CameraRollRunRegistry } from "./run-registry";
import { CameraRollError, checkCameraRollRun, sortCameraRoll, type CameraRollDeps } from "./sort";
import type { CameraRollRunInput } from "./types";

// Starting a sort that the screen can watch: check it, open a run, then do the work
// OUTSIDE the request. A server action that awaited the whole sort would hold the
// request open for as long as the NAS takes — minutes for a big roll — and the poll
// could never see its log.

export type StartRunResult = { ok: true; runId: number } | { ok: false; error: string };

export async function startCameraRollRun(
  input: CameraRollRunInput,
  root: string,
  deps: CameraRollDeps,
  registry: CameraRollRunRegistry,
): Promise<StartRunResult> {
  // Checked here as well as inside the sort so a bad folder is an answer to the click,
  // not a failed run the reader has to go and read.
  try {
    await checkCameraRollRun(input, root, deps.files);
  } catch (error) {
    if (error instanceof CameraRollError) return { ok: false, error: error.message };
    throw error;
  }

  const runId = registry.create();
  if (runId === undefined) {
    return { ok: false, error: "A sort is already running. Wait for it to finish first." };
  }

  // Not awaited. The catch is the last resort, so an unexpected throw can never leave
  // the run `running` and lock the tool until a restart.
  void sortCameraRoll(input, root, deps, registry.reporterFor(runId))
    .then((summary) => registry.complete(runId, summary))
    .catch((error: unknown) => registry.fail(runId, error instanceof Error ? error.message : String(error)));

  return { ok: true, runId };
}
