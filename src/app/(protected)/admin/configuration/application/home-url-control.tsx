"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/button";
import { loadHomeUrlSettingAction, setHomeUrlSettingAction } from "./home-url-actions";

/**
 * The application's HOME URL (migration 0230), on Application Configuration: the
 * address the Synology NAS answers on from outside. Links the app hands out are this
 * address with a path appended (a shared exhibition: `/share/exhibition/<token>`).
 *
 * Saves with its own button, like the request timeout beside it. Checked when saved, in
 * `@/lib/settings/home-url`; the box then shows the address as stored (no trailing
 * slash), so what is shown is what links are built on.
 *
 * Narrow screens: the box takes the full width and the button wraps under it.
 */
export function HomeUrlControl() {
  const [text, setText] = useState("");
  const [saved, setSaved] = useState<string>();
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    void loadHomeUrlSettingAction().then((url) => {
      if (cancelled) return;
      setSaved(url);
      setText(url);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const isDirty = saved !== undefined && text.trim() !== saved;

  function save() {
    setError(undefined);
    startTransition(async () => {
      const result = await setHomeUrlSettingAction(text);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(result.value);
      setText(result.value);
    });
  }

  return (
    <div className="mt-6 border-t border-line pt-5">
      <p className="font-medium text-ink">HOME URL</p>
      <p className="mt-1 text-sm text-muted">
        The address this application is reached at from outside your home: the Synology NAS&apos;s
        public address, for example <code className="text-ink">https://home.example.com</code>. Links
        the app hands out start with it. A shared exhibition, for one, is this address followed by{" "}
        <code className="text-ink">/share/exhibition/…</code>.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <input
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://home.example.com"
          value={text}
          disabled={saved === undefined}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && isDirty && !isPending) save();
          }}
          aria-invalid={error !== undefined}
          aria-describedby="home-url-hint"
          className="min-w-0 flex-1 rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass max-lg:basis-full"
        />
        <Button size="sm" onClick={save} disabled={!isDirty || isPending}>
          {isPending ? "Saving…" : "Save"}
        </Button>
      </div>

      <p id="home-url-hint" className={`mt-3 text-xs ${error ? "text-red-400" : "text-muted"}`}>
        {error ??
          (saved === undefined
            ? "Loading…"
            : saved === ""
              ? "Not set: shared links can't be shown until it is."
              : `Currently: ${saved}`)}
      </p>
    </div>
  );
}
