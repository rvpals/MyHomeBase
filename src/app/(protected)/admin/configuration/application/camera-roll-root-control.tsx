"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/button";
import { FolderBrowser } from "@/components/folder-browser";
// The leaf, not `@/lib/camera-roll`: the barrel pulls in `node:fs`.
import { CAMERA_ROLL_MODULE_SLUG, CAMERA_ROLL_SETTING_KEYS } from "@/lib/camera-roll/settings";
import { useAdminSettings } from "../../admin-shell";
import { browseBackupFoldersAction } from "../backup/actions";

// The Camera Roll Sorter's root folder, on the Application configuration page.
//
// Admin-only because it decides how much of the server any Tools user may copy, move
// and rename files in — the sorter refuses every folder outside it, and is off while it
// is blank. Edits the Tools module-setting draft the admin shell already holds, so it
// saves with the page's Save button, the same as the upload cap beside it.
//
// Browse here walks the WHOLE server (it is the admin choosing the boundary), so it uses
// the backup screen's admin-guarded browse action rather than the sorter's own, which
// is confined to this very root.

export function CameraRollRootControl() {
  const { moduleSettings, updateModuleSetting, addModuleSetting } = useAdminSettings();
  const entries = useMemo(() => moduleSettings[CAMERA_ROLL_MODULE_SLUG] ?? [], [moduleSettings]);
  const index = entries.findIndex((entry) => entry.key === CAMERA_ROLL_SETTING_KEYS.root);
  const value = index === -1 ? "" : entries[index].value;
  const [isBrowsing, setIsBrowsing] = useState(false);

  function commit(next: string) {
    if (index === -1) {
      addModuleSetting(CAMERA_ROLL_MODULE_SLUG);
      const appended = entries.length;
      updateModuleSetting(CAMERA_ROLL_MODULE_SLUG, appended, "key", CAMERA_ROLL_SETTING_KEYS.root);
      updateModuleSetting(CAMERA_ROLL_MODULE_SLUG, appended, "value", next);
      return;
    }
    updateModuleSetting(CAMERA_ROLL_MODULE_SLUG, index, "value", next);
  }

  return (
    <div className="mt-6 border-t border-line pt-5">
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-ink">Camera Roll Sorter root folder</span>
        <div className="flex items-center gap-2 max-lg:flex-col max-lg:items-stretch">
          <input
            value={value}
            onChange={(event) => commit(event.target.value)}
            placeholder="e.g. /volume1/photo"
            aria-describedby="camera-roll-root-hint"
            className="w-full rounded-md border border-line bg-paper px-3 py-1.5 font-mono text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          />
          <Button size="sm" variant="secondary" onClick={() => setIsBrowsing(true)}>
            Browse…
          </Button>
        </div>
      </label>
      <p id="camera-roll-root-hint" className="mt-2 text-sm text-muted">
        Tools → Camera Roll Sorter copies, moves and renames files, so every folder it uses —
        the camera roll, the target and the saved favorites — has to be inside this one.{" "}
        <strong className="text-ink">Leave it blank to switch the tool off.</strong> Anyone
        granted the Tools module can use it.
      </p>

      {isBrowsing && (
        <FolderBrowser
          startPath={value}
          onBrowse={browseBackupFoldersAction}
          onCancel={() => setIsBrowsing(false)}
          onPick={(picked) => {
            commit(picked);
            setIsBrowsing(false);
          }}
          hint="Choose the folder the Camera Roll Sorter may work inside."
        />
      )}
    </div>
  );
}
