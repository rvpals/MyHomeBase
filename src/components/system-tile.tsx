// One system on the one-screen home's Today tab: its name, one live figure, and its
// modules as chips. Takes over from the Module carousel and the Control Center on that
// layout (the classic home keeps both). Mockup: docs/mockups/home-one-screen.html.
//
// **The colour is a tint key, never a colour** -- the same `.clip-tint-*` classes the
// Control Center's panels use, so a system reads in one hue on both layouts.
//
// Two kinds of link, never nested: the upper block (name + figure) opens the system's
// own tab; each chip goes straight to its module.
//
// Phone and desktop: the tile is fluid; the grid around it decides the columns
// (`max-lg:` one column, see `one-screen-home.tsx`).

import Link from "next/link";
import type { ReactNode } from "react";
import type { TintColor } from "@/lib/shared/tint";

/** Spelled out, not interpolated, so Tailwind's scanner and the CSS both see them. */
const TINT_CLASS: Record<TintColor | "", string> = {
  "": "border-line bg-paper-raised",
  rose: "clip-tint clip-tint-rose",
  amber: "clip-tint clip-tint-amber",
  sage: "clip-tint clip-tint-sage",
  ocean: "clip-tint clip-tint-ocean",
  indigo: "clip-tint clip-tint-indigo",
  slate: "clip-tint clip-tint-slate",
};

export interface SystemTileModule {
  slug: string;
  name: string;
  href: string;
}

export interface SystemTileProps {
  name: string;
  tagline: string;
  tint: TintColor | "";
  /** The system's slotted icon, already rendered by the caller. */
  icon: ReactNode;
  /** Where the upper block goes: the system's tab. */
  href: string;
  /** The big figure ("+$1,284.00"). */
  headline: string;
  /** The muted words after it ("today · +0.84%"). */
  detail: string;
  /** Colours the headline; undefined draws it in ink. */
  tone?: "up" | "down";
  modules: SystemTileModule[];
  className?: string;
}

const TONE_CLASS = { up: "text-emerald-500", down: "text-red-500" } as const;

export function SystemTile({
  name,
  tagline,
  tint,
  icon,
  href,
  headline,
  detail,
  tone,
  modules,
  className = "",
}: SystemTileProps) {
  return (
    <section className={`flex flex-col gap-3 rounded-2xl border p-4 ${TINT_CLASS[tint]} ${className}`}>
      <Link
        href={href}
        className="group flex flex-col gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
      >
        <span className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-paper-raised text-brass">
            {icon}
          </span>
          <span className="min-w-0">
            <span className="block font-semibold text-ink group-hover:text-brass">{name}</span>
            <span className="block truncate text-xs text-muted">{tagline}</span>
          </span>
        </span>
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className={`font-display text-2xl font-bold leading-tight tabular-nums ${tone ? TONE_CLASS[tone] : "text-ink"}`}>
            {headline}
          </span>
          <span className="text-sm font-medium text-muted">{detail}</span>
        </span>
      </Link>
      {modules.length > 0 && (
        <ul className="mt-auto flex flex-wrap gap-1.5" aria-label={`${name} modules`}>
          {modules.map((appModule) => (
            <li key={appModule.slug}>
              <Link
                href={appModule.href}
                className="inline-block rounded-full border border-line bg-paper px-2.5 py-1 text-xs font-semibold text-ink transition-colors hover:border-brass hover:text-brass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
              >
                {appModule.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
