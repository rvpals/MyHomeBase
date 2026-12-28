"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { notifySuccess, notifyWarning } from "@/components/toast-notify";
import { ToggleSwitch } from "@/components/toggle-switch";
import { setIntakeMetadataSettingsAction } from "./video-library-intake-metadata-actions";

// Video Library → Configuration → the "Intake with metadata" card (Min, 2026-12-28): the
// process's own copy of the Intake's erase switches and queue limit. The intake folder,
// the library folder and ffmpeg are the cards above, shared with the Intake. A separate
// card (not a change to the Configuration view) so the Intake's settings stay as they were.
//
// Admins edit; everyone else reads. Narrow: the switches stack; the limit box and Save wrap.

const CONTROL_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass disabled:opacity-40";

export function VideoLibraryIntakeMetadataConfigCard({
  eraseSourceFolder,
  autoEraseSourceFolder,
  queueLimit,
  canEdit,
}: {
  eraseSourceFolder: boolean;
  autoEraseSourceFolder: boolean;
  queueLimit: number;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [limit, setLimit] = useState(String(queueLimit));
  const [isSaving, setIsSaving] = useState(false);

  async function save(change: Record<string, boolean | number>, done: string) {
    setIsSaving(true);
    const result = await setIntakeMetadataSettingsAction(change);
    setIsSaving(false);
    if (!result.ok) {
      notifyWarning(result.error ?? "Could not change that setting.");
      return;
    }
    notifySuccess(done);
    router.refresh();
  }

  return (
    <section
      aria-label="Intake with metadata"
      className="card-raised flex flex-col gap-3 rounded-xl border border-line bg-paper-raised px-4 py-3"
    >
      <div>
        <h3 className="text-sm font-medium text-ink">Intake with metadata</h3>
        <p className="text-xs text-muted">
          Its own settings, apart from the Intake&apos;s. It shares the intake folder, the library folder and ffmpeg above;
          its input and output folders must be inside the Video Library Preparation root folder (Administration →
          Configuration → Application).
        </p>
      </div>
      <div className="grid grid-cols-2 gap-4 max-lg:grid-cols-1">
        <ToggleSwitch
          label="Erase working folder after intake"
          description="Start asks whether to erase each video's folder in the output folder once it is filed."
          checked={eraseSourceFolder}
          disabled={!canEdit || isSaving}
          onChange={(value) => void save({ eraseSourceFolder: value }, "Saved.")}
        />
        <ToggleSwitch
          label="Automatic delete working folder after intake is completed"
          description="Each video's folder in the output folder is erased once it is filed, with no question."
          checked={autoEraseSourceFolder}
          disabled={!canEdit || isSaving}
          onChange={(value) => void save({ autoEraseSourceFolder: value }, "Saved.")}
        />
      </div>
      <label className="text-sm font-medium text-ink">
        Queue limit
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <input
            type="number"
            min={1}
            value={limit}
            disabled={!canEdit || isSaving}
            onChange={(event) => setLimit(event.target.value)}
            className={`${CONTROL_CLASS} w-28 font-normal`}
          />
          {canEdit && (
            <Button
              size="sm"
              variant="secondary"
              disabled={isSaving || limit === String(queueLimit)}
              onClick={() => void save({ queueLimit: Number(limit) }, "Queue limit saved.")}
            >
              Save
            </Button>
          )}
        </div>
      </label>
      {!canEdit && <p className="text-xs text-muted">Only an administrator can change these.</p>}
    </section>
  );
}
