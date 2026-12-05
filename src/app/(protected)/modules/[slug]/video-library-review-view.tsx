import Link from "next/link";
import { CollapsibleCard } from "@/components/collapsible-card";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { formatDuration } from "@/lib/video-library/schema";
import type { Video } from "@/lib/video-library/types";
import { PAGE_CONTAINER } from "../../page-container";
import { videoLibraryEditHref } from "./video-library-sections";

// Video Review: the two library-wide checks, read-only. Each entry links to its editor,
// where it can be fixed or deleted — this screen changes nothing itself. A server
// component: nothing on it is interactive beyond links.
//
// Narrow: the cards stack; each row wraps.

function VideoLine({ video }: { video: Video }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-md border border-line bg-paper px-3 py-1.5 text-sm">
      <Link href={videoLibraryEditHref(video.id)} className="text-ink hover:text-brass">
        {video.title}
        {video.videoCode !== "" && <span className="ml-2 text-xs text-muted">{video.videoCode}</span>}
      </Link>
      <code className="break-all text-xs text-muted">{video.relativePath}</code>
    </li>
  );
}

export function VideoLibraryReviewView({
  duplicateGroups,
  missingFiles,
  isLibraryConfigured,
}: {
  duplicateGroups: Video[][];
  missingFiles: Video[];
  isLibraryConfigured: boolean;
}) {
  return (
    <div className={PAGE_CONTAINER}>
      <div className="flex flex-col gap-4">
        <CollapsibleCard title={`Possible duplicates (${duplicateGroups.length})`} defaultOpen>
          {duplicateGroups.length === 0 ? (
            <p className="text-sm text-muted">No two videos share both a file size and a length.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {duplicateGroups.map((group) => (
                <div key={`${group[0].fileSizeBytes}:${group[0].durationSeconds}`} className="flex flex-col gap-1">
                  <p className="text-xs text-muted">
                    {group.length} videos · {formatBytes(group[0].fileSizeBytes)} · {formatDuration(group[0].durationSeconds)}
                  </p>
                  <ul className="flex flex-col gap-1">
                    {group.map((video) => (
                      <VideoLine key={video.id} video={video} />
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
            <p className="text-sm text-muted">Every video&apos;s file is where the library says it is.</p>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-muted">
                These entries point at a file that is not in the library folder — moved or deleted on the NAS. Put the
                file back at the path shown, or delete the entry.
              </p>
              <ul className="flex flex-col gap-1">
                {missingFiles.map((video) => (
                  <VideoLine key={video.id} video={video} />
                ))}
              </ul>
            </div>
          )}
        </CollapsibleCard>
      </div>
    </div>
  );
}
