// The one-screen home's attention strip: one row of chips for what needs the reader,
// replacing the classic screen's stacked banners. Draws nothing for an empty list, so
// a quiet day has no strip at all.
//
// Items are composed in `src/lib/home-dashboard/attention.ts`; this only prints them.
// Not dismissable on purpose: each chip clears when the thing behind it is reviewed,
// the same rule as the banners it replaces (migrations/0045).
//
// Phone and desktop: the chips wrap, which needs no breakpoint.

import Link from "next/link";

export interface AttentionStripItem {
  id: string;
  tone: "danger" | "warning";
  text: string;
  actionLabel: string;
  href: string;
}

export interface AttentionStripProps {
  items: AttentionStripItem[];
  className?: string;
}

const TONE_CLASS: Record<AttentionStripItem["tone"], { chip: string; dot: string; action: string }> = {
  danger: { chip: "border-red-500/45 bg-red-500/10", dot: "bg-red-500", action: "text-red-500" },
  warning: { chip: "border-amber-500/45 bg-amber-500/10", dot: "bg-amber-500", action: "text-amber-500" },
};

export function AttentionStrip({ items, className = "" }: AttentionStripProps) {
  if (items.length === 0) return null;
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`} aria-label="Needs your attention">
      {items.map((item) => {
        const tone = TONE_CLASS[item.tone];
        return (
          <li key={item.id}>
            <Link
              href={item.href}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold text-ink transition-colors hover:bg-paper-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass ${tone.chip}`}
            >
              <span className={`h-2 w-2 shrink-0 rounded-full ${tone.dot}`} aria-hidden="true" />
              {item.text}
              <span className={tone.action}>{item.actionLabel}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
