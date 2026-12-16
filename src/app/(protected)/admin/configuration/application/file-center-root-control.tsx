"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/button";
import { FolderBrowser } from "@/components/folder-browser";
// The leaf, not `@/lib/file-center`: the barrel pulls in `node:fs`.
import { FILE_CENTER_MODULE_SLUG, FILE_CENTER_SETTING_KEYS } from "@/lib/file-center/settings";
import { useAdminSettings } from "../../admin-shell";
import { browseBackupFoldersAction } from "../backup/actions";

// Tools → File Center's root folder, on the Application configuration page.
//
// Admin-only because it decides how much of the server any Tools user may browse, copy,
// move and delete in — File Center refuses every path outside it, and is off while it is
// blank. Edits the Tools module-setting draft the admin shell already holds, so it saves
// with the page's Save button, exactly like the Camera Roll Sorter's root beside it.
//
// Browse here walks the WHOLE server (it is the admin choosing the boundary), so it uses
// the backup screen's admin-guarded browse action rather than File Center's own, which
// is confined to this very root.

export function FileCenterRootControl() {
  const { moduleSettings, updateModuleSetting, addModuleSetting } = useAdminSettings();
  const entries = useMemo(() => moduleSettings[FILE_CENTER_MODULE_SLUG] ?? [], [moduleSettings]);
  const index = entries.findIndex((entry) => entry.key === FILE_CENTER_SETTING_KEYS.root);
  const value = index === -1 ? "" : entries[index].value;
  const [isBrowsing, setIsBrowsing] = useState(false);

  function commit(next: string) {
    if (index === -1) {
      addModuleSetting(FILE_CENTER_MODULE_SLUG);
      const appended = entries.length;
      updateModuleSetting(FILE_CENTER_MODULE_SLUG, appended, "key", FILE_CENTER_SETTING_KEYS.root);
      updateModuleSetting(FILE_CENTER_MODULE_SLUG, appended, "value", next);
      return;
    }
    updateModuleSetting(FILE_CENTER_MODULE_SLUG, index, "value", next);
  }

  return (
    <div className="mt-6 border-t border-line pt-5">
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-ink">File Center root folder</span>
        <div className="flex items-center gap-2 max-lg:flex-col max-lg:items-stretch">
          <input
            value={value}
            onChange={(event) => commit(event.target.value)}
            placeholder="e.g. /volume1"
            aria-describedby="file-center-root-hint"
            className="w-full rounded-md border border-line bg-paper px-3 py-1.5 font-mono text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          />
          <Button size="sm" variant="secondary" onClick={() => setIsBrowsing(true)}>
            Browse…
          </Button>
        </div>
      </label>
      <p id="file-center-root-hint" className="mt-2 text-sm text-muted">
        Tools → File Center browses, copies, moves, deletes, zips and uploads files, and only
        inside this folder. Deleted items go to a <code className="font-mono text-xs">#recycle</code>{" "}
        folder at its top — at the top of a Synology shared folder that is the share&apos;s own
        recycle bin. <strong className="text-ink">Leave it blank to switch the tool off.</strong>{" "}
        Anyone granted the Tools module can use it.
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
          hint="Choose the folder File Center may work inside."
        />
      )}
    </div>
  );
}
