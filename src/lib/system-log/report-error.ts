// Records a failed server action in the system log, as an ERROR line.
//
// The classification — is this the reader's mistake, the infrastructure's, or a
// bug? — is `classifyError` in `lib/shared/action-result.ts`. This file only decides
// what to do with the answer: a `user` failure is the app working ("Name is
// required.") and is never written; `system` and `bug` always are, because ERROR has
// no switch.

import type { ClassifiedError } from "@/lib/shared/action-result";
import type { SystemLogger } from "./ports";

/**
 * Writes one ERROR line for a `system` or `bug` failure; does nothing for `user`.
 *
 * `source` names the action file, e.g. `"journal-actions"`, so the System Log's
 * search finds every failure from one screen. Never throws — it runs inside a
 * `catch`, and the logger already swallows its own failures.
 */
export function reportClassifiedError(
  logger: SystemLogger,
  source: string,
  classified: ClassifiedError,
): void {
  if (classified.kind === "user") return;
  try {
    logger.error(source, classified.logMessage, classified.logDetail);
  } catch {
    // The real logger never throws; this guards an injected one that does. The
    // reader still gets their failed result — losing the line is the right trade.
  }
}
