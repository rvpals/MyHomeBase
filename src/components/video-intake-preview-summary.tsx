"use client";

// VideoIntakePreviewSummary: the "Intake Preview Summary" card on Video Library → Intake
// (Min, 2026-12-17). It shows what a pick found (video file(s), ID, .nfo, thumbnail),
// with a nested "Video Preview" card, collapsed by default, that plays the source video
// inline.
//
//   <VideoIntakePreviewSummary
//     heading="ABP-073 [Prestige] - some text"
//     rows={[{ label: "Video ID", value: "ABP-073" }, …]}
//     previewSources={[{ label: "Part 1 — ABP-073-1.mp4", path: "/volume1/…/ABP-073-1.mp4" }]}
//   >
//     <Button variant="primary" href={…}>File it</Button>
//   </VideoIntakePreviewSummary>
//
// Presentation only: the caller builds the rows, decides which full paths may play
// (see `locateVideo` in src/lib/video/roots.ts), and passes the footer.
// It imports one value from lib, the pure `videoStreamUrl`, the same way `VideoPlayer`
// does. Nothing streams until Video Preview is expanded: `CollapsibleCard` unmounts a
// closed body, and the player then loads metadata only.
//
// Narrow: the rows stack to one column; the player is full width and plays inline.

import { useState, type ReactNode } from "react";
import { CollapsibleCard } from "@/components/collapsible-card";
import { videoStreamUrl } from "@/lib/video/stream";

export interface IntakePreviewRow {
  label: string;
  value: ReactNode;
}

export interface IntakePreviewSource {
  /** What the part picker shows for it. */
  label: string;
  /** The full server path the stream route accepts. */
  path: string;
}

export interface VideoIntakePreviewSummaryProps {
  /** An optional line above the rows (the folder name, say). */
  heading?: ReactNode;
  rows: IntakePreviewRow[];
  /** The parts that can play, in order. Empty → `previewUnavailableText` shows instead. */
  previewSources: IntakePreviewSource[];
  /** Why there is nothing to preview. */
  previewUnavailableText?: string;
  /** The footer, under the preview: the caller's actions. */
  children?: ReactNode;
  /** Caller-supplied classes, merged last so they win. */
  className?: string;
}

export function VideoIntakePreviewSummary({
  heading,
  rows,
  previewSources,
  previewUnavailableText = "No video file to preview.",
  children,
  className = "",
}: VideoIntakePreviewSummaryProps) {
  return (
    <CollapsibleCard title="Intake Preview Summary" defaultOpen className={className}>
      <div className="flex flex-col gap-3 text-sm">
        {heading && <p className="break-all font-medium text-ink">{heading}</p>}
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 max-lg:grid-cols-1">
          {rows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-muted">{row.label}</dt>
              <dd className="break-all text-ink">{row.value}</dd>
            </div>
          ))}
        </dl>

        <CollapsibleCard title="Video Preview">
          {previewSources.length === 0 ? (
            <p className="text-sm text-muted">{previewUnavailableText}</p>
          ) : (
            <PreviewPlayer sources={previewSources} />
          )}
        </CollapsibleCard>

        {children}
      </div>
    </CollapsibleCard>
  );
}

/** The inline player, with a part picker when there are several. */
function PreviewPlayer({ sources }: { sources: IntakePreviewSource[] }) {
  const [index, setIndex] = useState(0);
  // A new pick can bring fewer parts than the index points at.
  const source = sources[Math.min(index, sources.length - 1)];

  return (
    <div className="flex flex-col gap-2">
      {sources.length > 1 && (
        <select
          className="rounded-md border border-line bg-paper px-2 py-1 text-sm text-ink"
          value={String(Math.min(index, sources.length - 1))}
          aria-label="Which part to preview"
          onChange={(event) => setIndex(Number(event.target.value))}
        >
          {sources.map((entry, entryIndex) => (
            <option key={entry.path} value={String(entryIndex)}>
              {entry.label}
            </option>
          ))}
        </select>
      )}
      <video
        key={source.path}
        src={videoStreamUrl(source.path)}
        controls
        preload="metadata"
        playsInline
        className="w-full rounded border border-line bg-black"
      />
    </div>
  );
}
