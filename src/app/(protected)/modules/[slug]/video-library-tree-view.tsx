"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { notifyResult } from "@/components/toast-notify";
import { TreeIcon } from "@/components/tree-icons";
import { setFavoriteAction } from "./video-library-actions";
import { Button } from "@/components/button";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { TaxonomyChipRow, TaxonomyIcon } from "@/components/taxonomy-icon";
import { UNCATEGORIZED_ID, type TaxonomyTreeCategory } from "@/lib/shared/taxonomy-tree";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { VIDEO_LANGUAGE_LABELS, formatDuration } from "@/lib/video-library/schema";
import type { ResumePoint, Video, VideoBookmarkEntry, VideoScreenshot, VideoTaxonomyItem } from "@/lib/video-library/types";
import { PAGE_CONTAINER } from "../../page-container";
import { VideoLibraryPlayButtons } from "./video-library-play-buttons";
import { VideoBookmarkList } from "./video-library-bookmark-list";
import { VideoPersonalPanel } from "./video-library-personal-panel";
import { VideoResumeLabel } from "./video-library-resume";
import { videoLibraryEditHref } from "./video-library-sections";

// Video Library → Video Tree: categories down the left, the tags in use under the open
// one, the matching videos beside them, and the picked video below the list with its
// pictures and a Play button. The Document Library's tree screen, with a player where
// its file list was. Every position (category, tag, video) is in the URL, because the
// tree remounts on navigation and client state would lose the reader's place.

const BASE_PATH = "/modules/video-library/tree";

function iconUrl(segment: "categories" | "tags", name: string, hasIcon: boolean, updatedAt: string): string | undefined {
  if (!hasIcon) return undefined;
  return `/api/video-library/${segment}/${encodeURIComponent(name)}/icon?v=${encodeURIComponent(updatedAt)}`;
}

function taxonomyUrls(items: VideoTaxonomyItem[], segment: "categories" | "tags"): Map<string, string> {
  const urls = new Map<string, string>();
  for (const item of items) {
    const url = iconUrl(segment, item.name, item.hasIcon, item.updatedAt);
    if (url) urls.set(item.name.toLowerCase(), url);
  }
  return urls;
}

export function VideoLibraryTreeView({
  tree,
  videos,
  categories,
  tags,
  selectedCategory,
  selectedTag,
  selectedVideo,
  selectedScreenshots,
  playPaths,
  resume,
  bookmarks,
  showBookmarkNote,
}: {
  /** Built from the UNFILTERED library, so counts don't shrink as the reader narrows. */
  tree: TaxonomyTreeCategory[];
  /** The videos in the current selection — filtered on the server. */
  videos: Video[];
  categories: VideoTaxonomyItem[];
  tags: VideoTaxonomyItem[];
  selectedCategory: string;
  selectedTag: string;
  selectedVideo?: number;
  /** The open video's screenshots — read for that one video only. */
  selectedScreenshots: VideoScreenshot[];
  playPaths: Record<number, string[]>;
  /** This reader's saved spots, by video id (migration 0201). */
  resume: Record<number, ResumePoint>;
  /** The picked video's bookmarks (migration 0203). */
  bookmarks: VideoBookmarkEntry[];
  showBookmarkNote: boolean;
}) {
  const router = useRouter();
  const categoryIcons = taxonomyUrls(categories, "categories");
  const tagIcons = taxonomyUrls(tags, "tags");
  const detail = videos.find((row) => row.id === selectedVideo);

  function pushSelection(category: string, tag: string, video: number | undefined) {
    const params = new URLSearchParams();
    if (category !== "") params.set("category", category);
    if (tag !== "") params.set("tag", tag);
    if (video !== undefined) params.set("video", String(video));
    const query = params.toString();
    router.push(query === "" ? BASE_PATH : `${BASE_PATH}?${query}`);
  }

  const columns: DataGridColumn<Video>[] = [
    {
      key: "title",
      compact: "title",
      renderCompact: (row) => row.title,
      header: "Title",
      value: (row) => row.title,
      searchValue: (row) => row.videoCode,
      render: (row) => (
        <div className="flex flex-col">
          <span className="text-ink">
            {row.title}
            {row.videoCode !== "" && <span className="ml-2 text-xs text-muted">{row.videoCode}</span>}
          </span>
          {row.description !== "" && (
            <span className="truncate text-xs text-muted" title={row.description}>
              {row.description}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "tags",
      compact: "meta",
      header: "Tags",
      value: (row) => row.tags.join(", "),
      render: (row) => <TaxonomyChipRow kind="tag" size="md" items={row.tags.map((name) => ({ name, url: tagIcons.get(name.toLowerCase()) }))} />,
    },
    {
      key: "length",
      compact: "trailing",
      header: "Length",
      value: (row) => row.durationSeconds,
      render: (row) => <span className="tabular-nums text-muted">{formatDuration(row.durationSeconds)}</span>,
    },
    {
      key: "show",
      header: "",
      excludeFromRecordView: true,
      render: (row) => (
        <Button
          size="sm"
          variant={row.id === selectedVideo ? "primary" : "secondary"}
          onClick={() => pushSelection(selectedCategory, selectedTag, row.id)}
          title={`Show ${row.title} below`}
        >
          {row.id === selectedVideo ? "Showing" : "Show"}
        </Button>
      ),
    },
  ];

  const node = tree.find((item) => item.id === selectedCategory);

  return (
    <div className={PAGE_CONTAINER}>
      <div className="flex gap-4 max-lg:flex-col">
        <div className="shrink-0 overflow-y-auto rounded-md border border-line bg-paper-raised p-2 lg:max-h-[70vh] lg:w-72">
          <CategoryTree
            tree={tree}
            selectedCategory={selectedCategory}
            selectedTag={selectedTag}
            categoryIcons={categoryIcons}
            onSelectCategory={(category) => pushSelection(category, "", undefined)}
            onSelectTag={(tag) => pushSelection(selectedCategory, tag, undefined)}
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <section className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg text-ink">
                {selectedCategory === "" ? "All videos" : (node?.label ?? selectedCategory)}
                {selectedTag !== "" && <span className="text-muted"> › {selectedTag}</span>}
                <span className="ml-2 text-sm text-muted">({videos.length})</span>
              </h2>
              {(selectedCategory !== "" || selectedTag !== "") && (
                <Button size="sm" variant="secondary" onClick={() => pushSelection("", "", undefined)}>
                  Show everything
                </Button>
              )}
            </div>
            <DataGrid
              compactLayout="list"
              columns={columns}
              rows={videos}
              getRowKey={(row) => row.id}
              storageKey="video-library-tree-list"
              emptyMessage="Nothing is filed here. Pick another category or tag."
              exportFileName="video-tree"
              onRowClick={(row) => pushSelection(selectedCategory, selectedTag, row.id)}
            />
          </section>

          <VideoDetail
            video={detail}
            screenshots={selectedScreenshots}
            playPaths={detail ? (playPaths[detail.id] ?? []) : []}
            resume={detail ? resume[detail.id] : undefined}
            bookmarks={bookmarks}
            showBookmarkNote={showBookmarkNote}
            categoryIcons={categoryIcons}
            tagIcons={tagIcons}
          />
        </div>
      </div>
    </div>
  );
}

/** The categories, with the open one's tags beneath it. Copied in shape from Documents'. */
function CategoryTree({
  tree,
  selectedCategory,
  selectedTag,
  categoryIcons,
  onSelectCategory,
  onSelectTag,
}: {
  tree: TaxonomyTreeCategory[];
  selectedCategory: string;
  selectedTag: string;
  categoryIcons: Map<string, string>;
  onSelectCategory: (category: string) => void;
  onSelectTag: (tag: string) => void;
}) {
  if (tree.length === 0) {
    return (
      <p className="px-1 py-2 text-sm text-muted">
        No categories yet. Add one on Meta Data, or file a video under a new one.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2.5" role="tree">
      {tree.map((node) => {
        const isSelected = node.id === selectedCategory;
        return (
          <div key={node.id} className="card-embossed overflow-hidden rounded-lg border border-line bg-paper-raised">
            <button
              type="button"
              role="treeitem"
              aria-expanded={isSelected}
              aria-selected={isSelected}
              onClick={() => onSelectCategory(isSelected ? "" : node.id)}
              className={`flex w-full items-center gap-2 px-2.5 py-2 text-left text-sm transition-colors hover:bg-line/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brass ${
                isSelected ? "shell-accent-text border-b border-line bg-brass-soft font-semibold" : "font-medium text-ink"
              }`}
            >
              <span aria-hidden className={`shrink-0 text-xs text-muted transition-transform ${isSelected ? "rotate-90" : ""}`}>
                ▶
              </span>
              {node.id === UNCATEGORIZED_ID ? (
                <span aria-hidden className="shrink-0 text-muted">
                  —
                </span>
              ) : (
                <TaxonomyIcon url={categoryIcons.get(node.name.toLowerCase())} name={node.name} size="lg" />
              )}
              <span className="min-w-0 flex-1 truncate">{node.label}</span>
              <span className="shrink-0 font-mono text-xs font-normal text-muted">{node.count}</span>
            </button>
            {isSelected && (
              <div role="group" className="px-2.5 py-2">
                {node.tags.length === 0 ? (
                  <p className="text-xs text-muted">{node.count === 0 ? "Nothing is filed here yet." : "No tags on these videos."}</p>
                ) : (
                  <ul className="flex flex-col gap-0.5">
                    {node.tags.map((tag) => {
                      const isTagSelected = tag.name.toLowerCase() === selectedTag.toLowerCase();
                      return (
                        <li key={tag.name}>
                          <button
                            type="button"
                            role="treeitem"
                            aria-selected={isTagSelected}
                            onClick={() => onSelectTag(isTagSelected ? "" : tag.name)}
                            className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs transition-colors hover:bg-line/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brass ${
                              isTagSelected ? "shell-accent-text bg-brass-soft font-semibold" : "text-ink"
                            }`}
                          >
                            <TaxonomyIcon url={iconUrl("tags", tag.name, tag.hasIcon, tag.updatedAt)} name={tag.name} size="lg" />
                            <span className="min-w-0 flex-1 truncate">{tag.name}</span>
                            <span className="shrink-0 font-mono text-[0.625rem] font-normal text-muted">{tag.count}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** ♡ / ♥ for the detail pane — a state glyph, so a bare TreeIcon (outline vs solid). */
function FavoriteToggle({ videoId, isFavorite, title }: { videoId: number; isFavorite: boolean; title: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const label = isFavorite ? `Remove ${title} from Favorites` : `Add ${title} to Favorites`;
  return (
    <Button
      variant="secondary"
      disabled={isPending}
      ariaLabel={label}
      title={label}
      onClick={() =>
        startTransition(async () => {
          const result = await setFavoriteAction([videoId], !isFavorite);
          notifyResult(result, isFavorite ? "Removed from Favorites" : "Added to Favorites", "change the favourites");
          if (result.ok) router.refresh();
        })
      }
    >
      <TreeIcon name={isFavorite ? "heart-filled" : "heart"} className={`h-4 w-4 ${isFavorite ? "text-brass-dark" : ""}`} />
    </Button>
  );
}

/** The picked video: thumbnail, facts, taxonomy, screenshots, Play and Edit. */
function VideoDetail({
  video,
  screenshots,
  playPaths,
  resume,
  bookmarks,
  showBookmarkNote,
  categoryIcons,
  tagIcons,
}: {
  video?: Video;
  screenshots: VideoScreenshot[];
  /** Each part's full server path, in play order. */
  playPaths: string[];
  resume: ResumePoint | undefined;
  bookmarks: VideoBookmarkEntry[];
  showBookmarkNote: boolean;
  categoryIcons: Map<string, string>;
  tagIcons: Map<string, string>;
}) {
  if (!video) {
    return (
      <p className="rounded-md border border-dashed border-line px-3 py-6 text-center text-sm text-muted">
        Pick a video in the list to see it here.
      </p>
    );
  }
  return (
    <section className="flex flex-col gap-3 rounded-md border border-line bg-paper-raised p-3">
      <div className="flex gap-4 max-lg:flex-col">
        {video.hasThumbnail && (
          // eslint-disable-next-line @next/next/no-img-element -- a private, session-guarded route.
          <img
            src={`/api/video-library/${video.id}/thumbnail?v=${encodeURIComponent(video.updatedAt)}`}
            alt={`Thumbnail for ${video.title}`}
            className="max-h-44 self-start rounded border border-line object-contain"
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h3 className="font-display text-lg text-ink">{video.title}</h3>
          <p className="text-xs text-muted">
            {[
              video.videoCode,
              formatDuration(video.durationSeconds),
              video.isVr ? "VR" : "Flat",
              VIDEO_LANGUAGE_LABELS[video.language],
              video.hasCaptions ? "Captions" : "",
              formatBytes(video.fileSizeBytes),
            ]
              .filter((part) => part !== "")
              .join(" · ")}
          </p>
          {video.description !== "" && <p className="whitespace-pre-wrap text-sm text-ink">{video.description}</p>}
          <TaxonomyChipRow kind="category" size="md" items={video.categories.map((name) => ({ name, url: categoryIcons.get(name.toLowerCase()) }))} />
          <TaxonomyChipRow kind="tag" size="md" items={video.tags.map((name) => ({ name, url: tagIcons.get(name.toLowerCase()) }))} />
          {/* Personal rating and note (migration 0202), editable in place. Keyed by the
              video so picking another one starts from its own values. */}
          <div className="mt-1 rounded-md border border-line bg-paper p-2">
            <VideoPersonalPanel key={video.id} video={video} compact />
          </div>
          {resume && <VideoResumeLabel resume={resume} className="mt-1" />}
          <div className="mt-1 flex flex-wrap gap-2">
            <VideoLibraryPlayButtons video={video} playPaths={playPaths} resume={resume} />
            <FavoriteToggle videoId={video.id} isFavorite={video.isFavorite} title={video.title} />
            <Button variant="secondary" href={videoLibraryEditHref(video.id)}>
              Edit
            </Button>
          </div>
        </div>
      </div>
      {screenshots.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 max-lg:grid-cols-2">
          {screenshots.map((shot) => (
            <li key={shot.id}>
              <a href={`/api/video-library/${video.id}/screenshots/${shot.id}`} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- a private, session-guarded route. */}
                <img
                  src={`/api/video-library/${video.id}/screenshots/${shot.id}`}
                  alt={`Screenshot ${shot.sortOrder}`}
                  loading="lazy"
                  className="aspect-video w-full rounded border border-line object-cover"
                />
              </a>
            </li>
          ))}
        </ul>
      )}
      {/* Its bookmarks (migration 0203), the same list as Edit's Bookmarks tab. Only when
          there are some: an empty grid under every picked video would be noise. */}
      {bookmarks.length > 0 && (
        <div className="flex flex-col gap-1">
          <h4 className="text-xs font-medium uppercase tracking-wide text-muted">Bookmarks ({bookmarks.length})</h4>
          <VideoBookmarkList entries={bookmarks} playPaths={{ [video.id]: playPaths }} showNote={showBookmarkNote} />
        </div>
      )}
    </section>
  );
}
