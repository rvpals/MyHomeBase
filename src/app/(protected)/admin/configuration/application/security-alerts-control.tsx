"use client";

import { useEffect, useState, useTransition } from "react";
import {
  loadSecurityAlertsSettingAction,
  setSecurityAlertsSettingAction,
} from "./security-alerts-actions";

/**
 * The `show_security_alerts` switch (migration 0217), on Application Configuration.
 *
 * Saves on change, like the Public sign-up switch beside it. Starts checked and
 * disabled until the stored value arrives, matching the default.
 *
 * Phone and desktop: one label-and-checkbox row, which needs no breakpoint.
 */
export function SecurityAlertsControl() {
  const [showAlerts, setShowAlerts] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    void loadSecurityAlertsSettingAction().then((enabled) => {
      if (cancelled) return;
      setShowAlerts(enabled);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function toggle(enabled: boolean) {
    setShowAlerts(enabled);
    startTransition(async () => {
      setShowAlerts(await setSecurityAlertsSettingAction(enabled));
    });
  }

  return (
    <div className="mt-6 border-t border-line pt-5">
      <p className="font-medium text-ink">Security warnings</p>
      <p className="mt-1 text-sm text-muted">
        The red banners admins see on the home screen. Turning them off hides the banners
        only &mdash; failed sign-ins and site visits are still recorded under System
        Messages &rarr; Security.
      </p>

      <label className="mt-4 flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={showAlerts}
          disabled={!loaded}
          onChange={(event) => toggle(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-brass"
        />
        <span>
          <span className="font-medium text-ink">Show security warnings on the home screen</span>
          <span className="block text-muted">
            &ldquo;Suspicious visits to the site, please check.&rdquo; and the failed
            sign-in warning, each shown while something is waiting to be reviewed.
          </span>
        </span>
      </label>

      <p className="mt-3 text-xs text-muted">
        {isPending ? "Saving…" : "Takes effect on the next visit to the home screen."}
      </p>
    </div>
  );
}
