import { VideoPrepError, checkVideoPrepRun, prepareVideos, type VideoPrepDeps } from "./prepare";
import type { VideoPrepRunRegistry } from "./run-registry";
import type { VideoPrepRunInput } from "./types";

// Starting a run the screen can watch: check it, open a run, then do the work OUTSIDE
// the request. A server action that awaited the whole run would hold the request open
// for as long as the copies take, and the poll could never see its log.

export type StartRunResult = { ok: true; runId: number } | { ok: false; error: string };

export async function startVideoPrepRun(
  input: VideoPrepRunInput,
  root: string,
  deps: VideoPrepDeps,
  registry: VideoPrepRunRegistry,
): Promise<StartRunResult> {
  // Checked here as well as inside the run, so a bad folder is an answer to the click,
  // not a failed run the reader has to go and read.
  try {
    await checkVideoPrepRun(input, root, deps.files);
  } catch (error) {
    if (error instanceof VideoPrepError) return { ok: false, error: error.message };
    throw error;
  }

  const runId = registry.create();
  if (runId === undefined) return { ok: false, error: "A preparation is already running. Wait for it to finish, or stop it." };

  // Not awaited. The catch is the last resort, so an unexpected throw can never leave
  // the run `running` and lock the tool until a restart.
  void prepareVideos(input, root, deps, registry.reporterFor(runId))
    .then((summary) => registry.complete(runId, summary))
    .catch((error: unknown) => registry.fail(runId, error instanceof Error ? error.message : String(error)));

  return { ok: true, runId };
}
