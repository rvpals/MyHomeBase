"use client";

// A card of log lines: what a running job did, newest at the bottom, in its own scroll.
//
// First caller: the Video Library intake queue (2026-12-17), which writes each filing,
// warning, erase and skip here instead of popping a toast per video. Generic on purpose
// — any batch job (File Center, a bulk import) can hand it lines.
//
// Pure presentation: the caller owns the lines and decides when to clear them.
//
// Narrow: full width, a shorter scroll box; long lines wrap rather than scroll sideways.

import { useLayoutEffect, useRef } from "react";
import { Button } from "@/components/button";

export type LogWindowTone = "info" | "success" | "warning";

export interface LogWindowLine {
  /** When it happened, ISO 8601 — shown as the local time of day. Omit for no time column. */
  at?: string;
  tone?: LogWindowTone;
  text: string;
}

export interface LogWindowProps {
  lines: readonly LogWindowLine[];
  /** The card's heading. */
  title?: string;
  /** Shown when there are no lines. */
  emptyText?: string;
  /** When given, the header grows a Clear button. */
  onClear?: () => void;
  /**
   * Drop the card chrome and the heading — for a log placed inside a card the caller
   * already draws, such as a tab of the intake Queue card (2026-12-20). The line count
   * and Clear stay. Default `false`.
   */
  bare?: boolean;
  /** Caller-supplied classes, merged last so they win. */
  className?: string;
}

// The palette has no red or green: the tone is carried by a mark and the ink weight, so
// it reads the same in every theme.
const TONE_MARK: Record<LogWindowTone, string> = { info: "·", success: "✓", warning: "!" };
const TONE_CLASS: Record<LogWindowTone, string> = {
  info: "text-muted",
  success: "text-ink",
  warning: "text-ink font-medium",
};
const MARK_CLASS: Record<LogWindowTone, string> = {
  info: "text-muted",
  success: "text-brass-dark",
  warning: "text-brass",
};

function timeOf(at: string): string {
  const date = new Date(at);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function LogWindow({
  lines,
  title = "Log",
  emptyText = "Nothing logged yet.",
  onClear,
  bare = false,
  className = "",
}: LogWindowProps) {
  const scrollRef = useRef<HTMLOListElement>(null);

  // Follow the newest line, as a terminal does.
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [lines.length]);

  return (
    <section
      aria-label={title}
      className={`${bare ? "" : "card-raised rounded-xl border border-line bg-paper-raised px-4 py-3"} flex flex-col gap-2 ${className}`}
    >
      <div className="flex items-center gap-2">
        {!bare && <h3 className="text-sm font-medium text-ink">{title}</h3>}
        <span className="text-xs text-muted">{lines.length > 0 ? `${lines.length} line${lines.length === 1 ? "" : "s"}` : ""}</span>
        {onClear && (
          <Button size="sm" variant="secondary" className="ml-auto" disabled={lines.length === 0} onClick={onClear}>
            Clear log
          </Button>
        )}
      </div>
      <ol
        ref={scrollRef}
        role="log"
        aria-live="polite"
        className="panel-inset flex max-h-64 flex-col gap-0.5 overflow-auto rounded-md bg-paper px-3 py-2 font-mono text-xs max-lg:max-h-48"
      >
        {lines.length === 0 ? (
          <li className="text-muted">{emptyText}</li>
        ) : (
          lines.map((line, index) => {
            const tone = line.tone ?? "info";
            return (
              <li key={index} className={`flex gap-2 ${TONE_CLASS[tone]}`}>
                {line.at !== undefined && <span className="shrink-0 text-muted">{timeOf(line.at)}</span>}
                <span aria-hidden="true" className={`w-3 shrink-0 text-center ${MARK_CLASS[tone]}`}>
                  {TONE_MARK[tone]}
                </span>
                <span className="min-w-0 break-words [overflow-wrap:anywhere]">{line.text}</span>
              </li>
            );
          })
        )}
      </ol>
    </section>
  );
}
