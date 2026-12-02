"use client";

import { useEffect, useState, useTransition } from "react";
import { loadPublicSignupSettingAction, setPublicSignupSettingAction } from "./signup-actions";

/**
 * The `allow_public_signup` switch (migration 0190), on Application Configuration.
 *
 * Saves on change, like the Photo thumbnails switch beside it — the page's Save
 * button belongs to the application name, not to these. Starts unchecked and
 * disabled until the stored value arrives, so the first paint never shows signup
 * as open when it is not.
 */
export function PublicSignupControl() {
  const [allowSignup, setAllowSignup] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    void loadPublicSignupSettingAction().then((enabled) => {
      if (cancelled) return;
      setAllowSignup(enabled);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function toggle(enabled: boolean) {
    setAllowSignup(enabled);
    startTransition(async () => {
      setAllowSignup(await setPublicSignupSettingAction(enabled));
    });
  }

  return (
    <div className="mt-6 border-t border-line pt-5">
      <p className="font-medium text-ink">Public sign-up</p>
      <p className="mt-1 text-sm text-muted">
        Who can create an account. Accounts you make in User Management, or with the
        create-user command, are never affected by this switch.
      </p>

      <label className="mt-4 flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={allowSignup}
          disabled={!loaded}
          onChange={(event) => toggle(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-brass"
        />
        <span>
          <span className="font-medium text-ink">Allow visitors to create their own account</span>
          <span className="block text-muted">
            Shows &ldquo;Create account&rdquo; on the sign-in page, and lets a Google account
            with no linked user sign in by creating one. New accounts start with no module
            access. Off: the register page is closed, and a Google address must be linked to
            a user by an admin first.
          </span>
        </span>
      </label>

      <p className="mt-3 text-xs text-muted">
        {isPending ? "Saving…" : "Takes effect on the next visit to the sign-in page."}
      </p>
    </div>
  );
}
