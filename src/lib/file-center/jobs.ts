import { describeFileError, FileCenterError, isAbortError } from "./errors";
import type { FileCenterJobRegistry } from "./job-registry";
import { checkFileCenterJob, describeJob, runFileCenterJob } from "./operations";
import type { FileCenterFileStore } from "./ports";
import type { FileCenterJobInput } from "./types";

// Starting a job the screen can watch: check it, open a job, then do the work OUTSIDE
// the request. A server action that awaited a 40 GB copy would hold the request open
// for as long as the NAS takes, and the poll could never see its progress.

export type StartJobResult = { ok: true; jobId: number } | { ok: false; error: string };

export async function startFileCenterJob(
  input: FileCenterJobInput,
  root: string,
  store: FileCenterFileStore,
  registry: FileCenterJobRegistry,
): Promise<StartJobResult> {
  if (registry.activeJobId() !== undefined) {
    return { ok: false, error: "Another job is still running. Wait for it to finish, or cancel it." };
  }
  let checked;
  try {
    checked = await checkFileCenterJob(input, root, store);
  } catch (error) {
    if (error instanceof FileCenterError) return { ok: false, error: error.message };
    throw error;
  }

  const opened = registry.create(input.kind, describeJob(input));
  if (!opened) return { ok: false, error: "Another job is still running. Wait for it to finish, or cancel it." };
  const { id, reporter } = opened;

  // Not awaited. The catch is the last resort, so an unexpected throw can never leave
  // the job `running` and lock the tool until a restart.
  void runFileCenterJob(checked, root, store, reporter)
    .then((outcome) => registry.complete(id, outcome.resultPath))
    .catch((error: unknown) => {
      if (isAbortError(error, reporter.signal)) registry.markCancelled(id);
      else registry.fail(id, describeFileError(error));
    });

  return { ok: true, jobId: id };
}
