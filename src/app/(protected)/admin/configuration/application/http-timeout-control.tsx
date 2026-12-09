"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/button";
// The leaf, not `@/lib/settings`: pure constants, safe in a client bundle.
import { MAX_HTTP_TIMEOUT_SECONDS } from "@/lib/settings/http-timeout";
import { loadHttpTimeoutSettingAction, setHttpTimeoutSettingAction } from "./http-timeout-actions";

/**
 * The outside-service request timeout (migration 0204), on Application Configuration.
 *
 * Saves with its own button rather than the page's Save, like the sign-up switch
 * beside it. The box keeps the text as typed, so "1" on the way to "15" isn't
 * rejected mid-word; it is checked when saved. Disabled until the stored value
 * arrives, so the first paint never shows a number that isn't in effect.
 *
 * Narrow screens: the box and button wrap under the description; nothing here is
 * wider than a phone.
 */
export function HttpTimeoutControl() {
  const [text, setText] = useState("");
  const [saved, setSaved] = useState<number>();
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    void loadHttpTimeoutSettingAction().then((seconds) => {
      if (cancelled) return;
      setSaved(seconds);
      setText(String(seconds));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const parsed = Number(text);
  const isValid =
    text.trim() !== "" && Number.isInteger(parsed) && parsed >= 0 && parsed <= MAX_HTTP_TIMEOUT_SECONDS;
  const isDirty = saved !== undefined && isValid && parsed !== saved;

  function save() {
    setError(undefined);
    startTransition(async () => {
      const result = await setHttpTimeoutSettingAction(parsed);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(result.seconds);
      setText(String(result.seconds));
    });
  }

  return (
    <div className="mt-6 border-t border-line pt-5">
      <p className="font-medium text-ink">Outside services: request timeout</p>
      <p className="mt-1 text-sm text-muted">
        How long a call to Google sign-in, place search, lyrics, song stories, weather or
        YouTube may take before it is given up as failed. <strong className="text-ink">0</strong>{" "}
        means no timeout: the call waits for as long as the service takes, which is how these
        have always behaved. Services with a limit of their own (quotes, news, logos, calendar
        feeds) keep it.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_HTTP_TIMEOUT_SECONDS}
            step={1}
            value={text}
            disabled={saved === undefined}
            onChange={(event) => setText(event.target.value)}
            aria-invalid={!isValid}
            aria-describedby="http-timeout-hint"
            className="w-24 rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          />
          <span className="text-muted">seconds</span>
        </label>
        <Button size="sm" onClick={save} disabled={!isDirty || isPending}>
          {isPending ? "Saving…" : "Save"}
        </Button>
      </div>

      <p id="http-timeout-hint" className="mt-3 text-xs text-muted">
        {error ??
          (!isValid
            ? `A whole number from 0 to ${MAX_HTTP_TIMEOUT_SECONDS}.`
            : saved === 0
              ? "Currently: no timeout."
              : saved !== undefined
                ? `Currently: ${saved} seconds. Takes effect on the next call, no restart.`
                : "Loading…")}
      </p>
    </div>
  );
}
