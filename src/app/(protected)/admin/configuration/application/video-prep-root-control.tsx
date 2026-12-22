"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/button";
import { FolderBrowser } from "@/components/folder-browser";
// The leaf, not `@/lib/video-prep`: the barrel pulls in `node:fs`.
import { VIDEO_PREP_MODULE_SLUG, VIDEO_PREP_SETTING_KEYS } from "@/lib/video-prep/settings";
import { useAdminSettings } from "../../admin-shell";
import { browseBackupFoldersAction } from "../backup/actions";

// Video Library Preparation's root folder, on the Application configuration page — the
// same control as the Camera Roll Sorter's beside it.
//
// Admin-only because it decides how much of the server any Tools user may copy into and
// erase from: the tool refuses every folder outside it, and is off while it is blank.
// Edits the Tools module-setting draft the admin shell already holds, so it saves with
// the page's Save button.
//
// Browse here walks the WHOLE server (it is the admin choosing the boundary), so it uses
// the backup screen's admin-guarded browse action rather than the tool's own, which is
// confined to this very root.

export function VideoPrepRootControl() {
  const { moduleSettings, updateModuleSetting, addModuleSetting } = useAdminSettings();
  const entries = useMemo(() => moduleSettings[VIDEO_PREP_MODULE_SLUG] ?? [], [moduleSettings]);
  const index = entries.findIndex((entry) => entry.key === VIDEO_PREP_SETTING_KEYS.root);
  const value = index === -1 ? "" : entries[index].value;
  const [isBrowsing, setIsBrowsing] = useState(false);

  function commit(next: string) {
    if (index === -1) {
      addModuleSetting(VIDEO_PREP_MODULE_SLUG);
      const appended = entries.length;
      updateModuleSetting(VIDEO_PREP_MODULE_SLUG, appended, "key", VIDEO_PREP_SETTING_KEYS.root);
      updateModuleSetting(VIDEO_PREP_MODULE_SLUG, appended, "value", next);
      return;
    }
    updateModuleSetting(VIDEO_PREP_MODULE_SLUG, index, "value", next);
  }

  return (
    <div className="mt-6 border-t border-line pt-5">
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-ink">Video Library Preparation root folder</span>
        <div className="flex items-center gap-2 max-lg:flex-col max-lg:items-stretch">
          <input
            value={value}
            onChange={(event) => commit(event.target.value)}
            placeholder="e.g. /volume1/video"
            aria-describedby="video-prep-root-hint"
            className="w-full rounded-md border border-line bg-paper px-3 py-1.5 font-mono text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          />
          <Button size="sm" variant="secondary" onClick={() => setIsBrowsing(true)}>
            Browse…
          </Button>
        </div>
      </label>
      <p id="video-prep-root-hint" className="mt-2 text-sm text-muted">
        Tools → Video Library Preparation copies videos and can erase the originals, so its
        input and output folders both have to be inside this one.{" "}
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
          hint="Choose the folder Video Library Preparation may work inside."
        />
      )}
    </div>
  );
}
