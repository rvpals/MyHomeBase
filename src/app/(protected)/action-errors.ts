// The one `toErrorResult` every server-action file uses.
//
// An action file binds it once, under the name its call sites already use:
//
//   const toErrorResult = actionErrorReporter("journal-actions");
//   ...
//   } catch (error) {
//     return toErrorResult(error, "Could not save the entry.");
//   }
//
// What it does with the error is decided in `lib`: `classifyError`
// (lib/shared/action-result.ts) words it for the reader, and `reportClassifiedError`
// (lib/system-log) writes an ERROR line for a database/file/network failure or a bug.
// This file only supplies the real logger, which is why it lives in the app layer.
//
// Not a "use server" file, and must not become one: it exports a plain function,
// which Next forbids there. Import it from action files; never call it from a client.

import { classifyError, failureResult, type ActionResult } from "@/lib/shared/action-result";
import { reportClassifiedError } from "@/lib/system-log";
import { deps } from "@/lib/wiring";

/**
 * A `toErrorResult(error, fallback)` that also records the failure.
 *
 * `source` is the action file's name without its extension — what the System Log's
 * Source column shows and its search matches.
 */
export function actionErrorReporter(
  source: string,
): (error: unknown, fallback: string) => ActionResult {
  return (error, fallback) => {
    const classified = classifyError(error, fallback);
    reportClassifiedError(deps.systemLogger, source, classified);
    return failureResult(classified);
  };
}
