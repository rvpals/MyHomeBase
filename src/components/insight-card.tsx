"use client";

// One plain-English finding, ranked by severity: a coloured accent edge and state
// glyph, a title, one sentence, and an optional metric line and link.
//
// Pure presentation. It knows nothing about how a finding was produced — the
// Expense Analysis digest is the first caller, but anything that ranks
// info/warning/alert findings can use it. Registered in components.md.
//
// The glyphs are state glyphs (what kind of finding), not place icons, so they
// stay bare `TreeIcon` names rather than slots — see coding-guide.md → Icons.
//
// Colour: `alert` and `warning` are semantic (red / amber), literal by the same
// rule that keeps gain/loss red and green in every theme (design.md → The token
// system). `info` uses the theme accent.

import Link from "next/link";
import { type ReactNode } from "react";
import { TreeIcon } from "./tree-icons";

export type InsightCardSeverity = "info" | "warning" | "alert";

export interface InsightCardProps {
  severity: InsightCardSeverity;
  title: string;
  /** The finding, as a sentence. */
  description: string;
  /** A short figure line under the sentence, e.g. "$640 vs $450 avg". */
  metric?: ReactNode;
  /** Where "View transactions" goes. Omit for a finding with nothing to drill into. */
  href?: string;
  /** Link text. Defaults to "View transactions". */
  linkLabel?: string;
  className?: string;
}

const severityClasses: Record<InsightCardSeverity, { edge: string; glyph: string; label: string }> = {
  alert: { edge: "border-l-red-400", glyph: "text-red-400", label: "Alert" },
  warning: { edge: "border-l-amber-300", glyph: "text-amber-300", label: "Warning" },
  info: { edge: "border-l-brass", glyph: "text-brass", label: "Info" },
};

export function InsightCard({
  severity,
  title,
  description,
  metric,
  href,
  linkLabel = "View transactions",
  className = "",
}: InsightCardProps) {
  const style = severityClasses[severity];
  return (
    <article
      className={`card-raised flex flex-col gap-1.5 rounded-xl border border-line border-l-4 ${style.edge} bg-paper-raised p-4 ${className}`}
    >
      <header className="flex items-start gap-2">
        <span className={`mt-0.5 shrink-0 ${style.glyph}`} aria-label={style.label} role="img">
          <TreeIcon name={severity === "info" ? "info" : "warning"} className="h-4 w-4" />
        </span>
        <h3 className="font-display text-base font-semibold leading-snug text-ink">{title}</h3>
      </header>
      <p className="text-sm text-muted">{description}</p>
      {metric !== undefined && <p className="text-xs font-medium text-ink">{metric}</p>}
      {href && (
        <Link href={href} className="mt-auto self-start pt-1 text-xs text-brass-dark hover:underline">
          {linkLabel} →
        </Link>
      )}
    </article>
  );
}
