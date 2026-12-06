import Link from "next/link";
import { CollapsibleCard } from "@/components/collapsible-card";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { formatDuration } from "@/lib/video-library/schema";
import type { ReviewedFile } from "@/lib/video-library/review";
import { PAGE_CONTAINER } from "../../page-container";
import { videoLibraryEditHref } from "./video-library-sections";

// Video Review: the two library-wide checks, read-only, file by file — a video may have
// several parts. Each line links to its video's editor, where it can be fixed or
// deleted; this screen changes nothing itself. A server component: nothing on it is
// interactive beyond links.
//
// Narrow: the cards stack; each row wraps.

function FileLine({ entry }: { entry: ReviewedFile }) {
  const { video, file } = entry;
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-md border border-line bg-paper px-3 py-1.5 text-sm">
      <Link href={videoLibraryEditHref(video.id)} className="text-ink hover:text-brass">
        {video.title}
        {video.videoCode !== "" && <span className="ml-2 text-xs text-muted">{video.videoCode}</span>}
        {video.files.length > 1 && <span className="ml-2 text-xs text-muted">part {file.partNumber}</span>}
      </Link>
      <code className="break-all text-xs text-muted">{file.relativePath}</code>
    </li>
  );
}

export function VideoLibraryReviewView({
  duplicateGroups,
  missingFiles,
  isLibraryConfigured,
}: {
  duplicateGroups: ReviewedFile[][];
  missingFiles: ReviewedFile[];
  isLibraryConfigured: boolean;
}) {
  return (
    <div className={PAGE_CONTAINER}>
      <div className="flex flex-col gap-4">
        <CollapsibleCard title={`Possible duplicates (${duplicateGroups.length})`} defaultOpen>
          {duplicateGroups.length === 0 ? (
            <p className="text-sm text-muted">No two files share both a size and a length.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {duplicateGroups.map((group) => (
                <div key={`${group[0].file.fileSizeBytes}:${group[0].file.durationSeconds}`} className="flex flex-col gap-1">
                  <p className="text-xs text-muted">
                    {group.length} files · {formatBytes(group[0].file.fileSizeBytes)} ·{" "}
                    {formatDuration(group[0].file.durationSeconds)}
                  </p>
                  <ul className="flex flex-col gap-1">
                    {group.map((entry) => (
                      <FileLine key={entry.file.id} entry={entry} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </CollapsibleCard>

        <CollapsibleCard title={`Missing files (${missingFiles.length})`} defaultOpen>
          {!isLibraryConfigured ? (
            <p className="text-sm text-ink">No library folder is set, so the files could not be checked.</p>
          ) : missingFiles.length === 0 ? (
            <p className="text-sm text-muted">Every part&apos;s file is where the library says it is.</p>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-muted">
                These parts point at a file that is not in the library folder — moved or deleted on the NAS. Put the file
                back at the path shown, or remove the part (or the video).
              </p>
              <ul className="flex flex-col gap-1">
                {missingFiles.map((entry) => (
                  <FileLine key={entry.file.id} entry={entry} />
                ))}
              </ul>
            </div>
          )}
        </CollapsibleCard>
      </div>
    </div>
  );
}
