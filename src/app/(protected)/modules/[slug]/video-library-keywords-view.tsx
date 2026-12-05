"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { notifyResult } from "@/components/toast-notify";
import { formatDuration } from "@/lib/video-library/schema";
import type { VideoKeyword } from "@/lib/video-library/keywords";
import type { Video } from "@/lib/video-library/types";
import { PAGE_CONTAINER } from "../../page-container";
import { setKeywordIgnoredAction } from "./video-library-actions";
import { videoLibraryEditHref } from "./video-library-sections";

// Video Library → Keywords: the library's own vocabulary, ranked, with the videos behind
// the picked word beside it. The picked word is `?keyword=`, so it survives a refresh.
// ✕ ignores a noise word (a studio name on every title); ignored words are listed below
// with a way back. Narrow: the two panes stack.

const BASE_PATH = "/modules/video-library/keywords";

export function VideoLibraryKeywordsView({
  keywords,
  totalWords,
  videosScanned,
  selectedKeyword,
  matchingVideos,
  ignoredKeywords,
}: {
  keywords: VideoKeyword[];
  totalWords: number;
  videosScanned: number;
  selectedKeyword: string;
  matchingVideos: Video[];
  ignoredKeywords: string[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function pick(word: string) {
    router.push(word === "" ? BASE_PATH : `${BASE_PATH}?keyword=${encodeURIComponent(word)}`);
  }

  function setIgnored(word: string, ignore: boolean) {
    startTransition(async () => {
      const result = await setKeywordIgnoredAction(word, ignore);
      notifyResult(result, ignore ? `“${word}” ignored` : `“${word}” brought back`, "update the ignored words");
      if (!result.ok) return;
      if (ignore && word === selectedKeyword) pick("");
      else router.refresh();
    });
  }

  const columns: DataGridColumn<Video>[] = [
    {
      key: "title",
      compact: "title",
      header: "Title",
      value: (row) => row.title,
      searchValue: (row) => `${row.videoCode} ${row.description}`,
      render: (row) => (
        <Link href={videoLibraryEditHref(row.id)} className="text-ink hover:text-brass">
          {row.title}
          {row.videoCode !== "" && <span className="ml-2 text-xs text-muted">{row.videoCode}</span>}
        </Link>
      ),
    },
    {
      key: "length",
      compact: "trailing",
      header: "Length",
      value: (row) => row.durationSeconds,
      render: (row) => <span className="tabular-nums text-muted">{formatDuration(row.durationSeconds)}</span>,
    },
  ];

  return (
    <div className={PAGE_CONTAINER}>
      <div className="flex gap-4 max-lg:flex-col">
        <section className="flex shrink-0 flex-col gap-2 lg:w-80">
          <p className="text-xs text-muted">
            {keywords.length === totalWords
              ? `${totalWords} words across ${videosScanned} videos.`
              : `Top ${keywords.length} of ${totalWords} words across ${videosScanned} videos.`}
          </p>
          {keywords.length === 0 ? (
            <p className="text-sm text-muted">No words yet — they come from video titles and descriptions.</p>
          ) : (
            <ul className="flex max-h-[70vh] flex-col gap-0.5 overflow-y-auto rounded-md border border-line bg-paper-raised p-1">
              {keywords.map((keyword) => {
                const isSelected = keyword.word === selectedKeyword;
                return (
                  <li key={keyword.word} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => pick(isSelected ? "" : keyword.word)}
                      aria-pressed={isSelected}
                      className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded px-2 py-1 text-left text-sm transition-colors hover:bg-line/40 ${
                        isSelected ? "shell-accent-text bg-brass-soft font-semibold" : "text-ink"
                      }`}
                    >
                      <span className="truncate">{keyword.word}</span>
                      <span className="shrink-0 font-mono text-xs text-muted" title={`${keyword.occurrences} uses in all`}>
                        {keyword.videoCount}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setIgnored(keyword.word, true)}
                      title={`Stop ranking “${keyword.word}”`}
                      aria-label={`Ignore ${keyword.word}`}
                      className="shrink-0 rounded px-1.5 text-xs text-muted hover:text-red-400 disabled:opacity-40"
                    >
                      ✕
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="flex min-w-0 flex-1 flex-col gap-3">
          {selectedKeyword === "" ? (
            <p className="rounded-md border border-dashed border-line px-3 py-6 text-center text-sm text-muted">
              Pick a word to see the videos that use it.
            </p>
          ) : (
            <>
              <h2 className="font-display text-lg text-ink">
                “{selectedKeyword}” <span className="text-sm text-muted">({matchingVideos.length})</span>
              </h2>
              <DataGrid
                compactLayout="list"
                columns={columns}
                rows={matchingVideos}
                getRowKey={(row) => row.id}
                storageKey="video-library-keyword-list"
                emptyMessage="No video uses this word any more."
                exportFileName={`videos-${selectedKeyword}`}
              />
            </>
          )}

          {ignoredKeywords.length > 0 && (
            <div className="flex flex-col gap-2 rounded-md border border-line bg-paper px-3 py-2">
              <span className="text-xs font-medium uppercase tracking-wide text-muted">Ignored words</span>
              <div className="flex flex-wrap gap-2">
                {ignoredKeywords.map((word) => (
                  <Button
                    key={word}
                    size="sm"
                    variant="secondary"
                    disabled={isPending}
                    onClick={() => setIgnored(word, false)}
                    title={`Rank “${word}” again`}
                  >
                    {word} ↺
                  </Button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
