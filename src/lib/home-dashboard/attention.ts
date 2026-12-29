// The one-screen home's attention strip: the things that need the reader, as one row
// of chips instead of a stack of banners. Empty on a quiet day, so the strip draws
// nothing at all.
//
// Same sources, links and wording as the classic screen's `BadLoginAlert` and
// `SuspiciousVisitAlert`; the counts are read in the page on the same admin-only,
// `show_security_alerts` rule (migrations/0045, 0102, 0217).
//
// The startup message and the ticker-monitor popup are NOT chips: each is a one-shot
// notice the reader acknowledges, and they keep their own components on both layouts.

import { formatCount } from "../shared/glance";

export interface AttentionInput {
  /** Unreviewed failed sign-ins; 0 when not shown (non-admin, or the switch is off). */
  failedSignIns: number;
  /** Unreviewed `suspicious` site arrivals; 0 when not shown. */
  suspiciousVisits: number;
}

export interface AttentionItem {
  /** Stable React key. */
  id: "failed-sign-ins" | "suspicious-visits";
  tone: "danger" | "warning";
  text: string;
  actionLabel: string;
  href: string;
}

/** The chips to draw, most urgent first. Throws on a negative or fractional count. */
export function buildAttentionItems({ failedSignIns, suspiciousVisits }: AttentionInput): AttentionItem[] {
  for (const [name, value] of [
    ["failedSignIns", failedSignIns],
    ["suspiciousVisits", suspiciousVisits],
  ] as const) {
    if (!Number.isInteger(value) || value < 0) {
      throw new Error(`buildAttentionItems: ${name} must be a non-negative integer, got ${value}.`);
    }
  }
  const items: AttentionItem[] = [];
  if (failedSignIns > 0) {
    items.push({
      id: "failed-sign-ins",
      tone: "danger",
      text: `${formatCount(failedSignIns, "failed sign-in", "failed sign-ins")} not yet reviewed`,
      actionLabel: "Review",
      href: "/admin/system-messages?tab=security",
    });
  }
  if (suspiciousVisits > 0) {
    items.push({
      id: "suspicious-visits",
      tone: "warning",
      text: `${formatCount(suspiciousVisits, "suspicious visit", "suspicious visits")} not yet reviewed`,
      actionLabel: "Review",
      href: "/admin/system-messages?tab=security&sub=visit",
    });
  }
  return items;
}
