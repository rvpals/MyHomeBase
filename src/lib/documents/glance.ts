// The Document Library's at-a-glance line, in the one-screen hero beside the module
// name (new_module_ui.md §1c): "312 documents · last filed 3 days ago".
//
// "Filed" is the newest document's `created_at`, not `updated_at`: re-tagging an old
// document is housekeeping, not filing. One aggregate read (`getDocumentTally`).

import { daysBetweenIsoDates, describeDaysAgo, formatCount, localDateOfUtcStamp } from "../shared/glance";
import type { DocumentsRepository } from "./ports";

export interface DocumentsGlance {
  totalCount: number;
  /** The local date the newest document was filed, "YYYY-MM-DD". Absent when there are none. */
  lastFiledDate?: string;
  /** Whole days from `lastFiledDate` to today. Absent with the date. */
  daysSinceLastFiled?: number;
}

/**
 * `today` is "YYYY-MM-DD" (`todayIsoLocal()`); `toLocalDate` turns a UTC stamp into
 * the reader's local date. Both injected so tests read neither the clock nor the zone.
 */
export function getDocumentsGlance(
  repo: Pick<DocumentsRepository, "getDocumentTally">,
  today: string,
  toLocalDate?: (date: Date) => string,
): DocumentsGlance {
  const tally = repo.getDocumentTally();
  const lastFiledDate =
    tally.newestCreatedAt === undefined ? undefined : localDateOfUtcStamp(tally.newestCreatedAt, toLocalDate);
  if (lastFiledDate === undefined) return { totalCount: tally.count };
  return {
    totalCount: tally.count,
    lastFiledDate,
    daysSinceLastFiled: daysBetweenIsoDates(lastFiledDate, today),
  };
}

export function describeDocumentsGlance(glance: DocumentsGlance): string {
  if (glance.totalCount === 0) return "No documents yet";
  const count = formatCount(glance.totalCount, "document", "documents");
  const ago = glance.daysSinceLastFiled === undefined ? undefined : describeDaysAgo(glance.daysSinceLastFiled);
  // A clock set back can put the newest stamp after "today"; say the count alone.
  return ago ? `${count} · last filed ${ago}` : count;
}
