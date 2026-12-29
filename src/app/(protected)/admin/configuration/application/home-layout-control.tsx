"use client";

import { useEffect, useState, useTransition } from "react";
import type { HomeScreenLayout } from "@/lib/settings/home-screen-layout";
import { loadHomeLayoutSettingAction, setHomeLayoutSettingAction } from "./home-layout-actions";

const OPTIONS: { value: HomeScreenLayout; label: string; detail: string }[] = [
  {
    value: "classic",
    label: "Classic",
    detail:
      "The original home screen: the navigation tree, and the cards from Dashboard Widgets in each person's own layout.",
  },
  {
    value: "one-screen",
    label: "One-screen",
    detail:
      "Home drawn like a module: a greeting, the systems behind the menu button, and a Today tab with the systems grid.",
  },
];

/**
 * The `home_screen_layout` switch (migration 0220), on Application Configuration.
 *
 * Saves on change, like the switches beside it. Starts on Classic and disabled until
 * the stored value arrives, matching the default.
 *
 * Phone and desktop: two stacked radio rows, which need no breakpoint.
 */
export function HomeLayoutControl() {
  const [layout, setLayout] = useState<HomeScreenLayout>("classic");
  const [loaded, setLoaded] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    void loadHomeLayoutSettingAction().then((stored) => {
      if (cancelled) return;
      setLayout(stored);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function pick(next: HomeScreenLayout) {
    setLayout(next);
    startTransition(async () => {
      setLayout(await setHomeLayoutSettingAction(next));
    });
  }

  return (
    <div className="mt-6 border-t border-line pt-5">
      <p className="font-medium text-ink">Home screen layout</p>
      <p className="mt-1 text-sm text-muted">
        One choice for everyone. Classic stays available as the fallback &mdash; switching
        back loses nothing.
      </p>

      <div className="mt-4 flex flex-col gap-3" role="radiogroup" aria-label="Home screen layout">
        {OPTIONS.map((option) => (
          <label key={option.value} className="flex items-start gap-3 text-sm">
            <input
              type="radio"
              name="home-screen-layout"
              value={option.value}
              checked={layout === option.value}
              disabled={!loaded}
              onChange={() => pick(option.value)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-brass"
            />
            <span>
              <span className="font-medium text-ink">{option.label}</span>
              <span className="block text-muted">{option.detail}</span>
            </span>
          </label>
        ))}
      </div>

      <p className="mt-3 text-xs text-muted">
        {isPending ? "Saving…" : "Takes effect on the next visit to the home screen."}
      </p>
    </div>
  );
}
