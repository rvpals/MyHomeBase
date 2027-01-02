"use client";

import { Button } from "@/components/button";
import { useAdminSettings } from "../../admin-shell";
import { PAGE_CONTAINER } from "../../../page-container";
import { CameraRollRootControl } from "./camera-roll-root-control";
import { CullCapControl } from "./cull-cap-control";
import { FileCenterRootControl } from "./file-center-root-control";
import { UploadCapControl } from "./upload-cap-control";
import { DocumentLimitsControl } from "./document-limits-control";
import { HttpTimeoutControl } from "./http-timeout-control";
import { HomeUrlControl } from "./home-url-control";
import { SystemLogControl } from "./system-log-control";
import { PhotoResizeControl } from "./photo-resize-control";
import { PublicSignupControl } from "./signup-control";
import { SecurityAlertsControl } from "./security-alerts-control";
import { HomeLayoutControl } from "./home-layout-control";
import { VrVideoRootControl } from "./vr-video-root-control";
import { VideoPrepRootControl } from "./video-prep-root-control";

export default function ApplicationConfigurationPage() {
  const { applicationName, setApplicationName, reset, isSaving } = useAdminSettings();

  return (
    <div className={PAGE_CONTAINER}>
      <p className="font-mono text-xs font-medium uppercase tracking-widest text-brass-dark">
        Configuration
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-ink">
        Application Configuration
      </h1>
      <p className="mt-2 text-sm text-muted">Settings that apply across the whole application.</p>

      <div className="mt-8 rounded-xl border border-line bg-paper-raised p-5">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Application name</span>
          <input
            value={applicationName}
            onChange={(event) => setApplicationName(event.target.value)}
            className="w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          />
        </label>

        <HomeUrlControl />
        <UploadCapControl />
        <CameraRollRootControl />
        <FileCenterRootControl />
        <VideoPrepRootControl />
        <VrVideoRootControl />
        <CullCapControl />
        <DocumentLimitsControl />
        <SystemLogControl />
        <PhotoResizeControl />
        <PublicSignupControl />
        <HomeLayoutControl />
        <SecurityAlertsControl />
        <HttpTimeoutControl />
      </div>

      {/* Reset to Default used to sit in a `fixed` bar beside Save on every admin
          screen (retired 2026-12-31, when Save moved into the hero row). It resets
          settings for the whole application, so it lives in one place, marked as
          dangerous. `reset()` asks for confirmation before it does anything. */}
      <div className="mt-8 rounded-xl border border-red-800/60 bg-paper-raised p-5">
        <h2 className="text-sm font-semibold text-red-400">Reset to defaults</h2>
        <p className="mt-1 text-sm text-muted">
          Puts every application-wide setting back to its seeded value, not just the ones on this
          screen: the name, theme, icons, fonts, borders and chrome, the home screen&apos;s widgets and
          layout, the backup schedule and folders, the system log, sign-up and the other settings
          stored for the whole application. It also restores the modules&apos; names, order and
          visibility. Module settings, users and content are left alone. This cannot be undone.
        </p>
        <div className="mt-4">
          <Button variant="danger" onClick={reset} disabled={isSaving}>
            Reset to defaults
          </Button>
        </div>
      </div>
    </div>
  );
}
