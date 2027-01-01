"use client";

// Picture Gallery → Configuration: the Picture Browser's starting folder.
//
// The setting lives in `sys_module_settings` under Picture Gallery, so adding it needed
// no migration. See `src/lib/picture-browser/settings.ts` for why it governs the Picture
// Browser only, and why empty falls back to the Journal archive.
//
// Narrow: the card is full width, the path field takes the whole row and the buttons
// wrap beneath it. Nothing here needs a different component on a phone.

import { useState } from "react";
import { Button } from "@/components/button";
import type { PictureBrowserRootCheck } from "@/lib/picture-browser";
import {
  checkPictureBrowserRootAction,
  setPictureBrowserRootAction,
} from "./gallery-configuration-actions";

export interface GalleryConfigurationViewProps {
  /** The stored starting folder; `""` when unset. */
  browseRoot: string;
  /** The Journal archive the browser falls back to; `""` when that is unset too. */
  archiveRoot: string;
  /** How many Picture Browser favourite folders exist — they are relative to the folder. */
  favoriteCount: number;
  /** Whether this reader may change it — the setting is module-wide. */
  canEdit: boolean;
}

export function GalleryConfigurationView({
  browseRoot,
  archiveRoot,
  favoriteCount,
  canEdit,
}: GalleryConfigurationViewProps) {
  const [stored, setStored] = useState(browseRoot);
  const [value, setValue] = useState(browseRoot);
  const [busy, setBusy] = useState<"save" | "check" | undefined>();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [check, setCheck] = useState<PictureBrowserRootCheck>();

  const trimmed = value.trim();
  const changed = trimmed !== stored;

  async function handleSave() {
    setBusy("save");
    setError("");
    setSaved(false);
    const result = await setPictureBrowserRootAction(trimmed);
    setBusy(undefined);
    if (result.ok) {
      setStored(result.browseRoot ?? "");
      setValue(result.browseRoot ?? "");
      setSaved(true);
    } else {
      setError(result.error ?? "Could not save the starting folder.");
    }
  }

  async function handleCheck() {
    setBusy("check");
    setError("");
    setCheck(undefined);
    const result = await checkPictureBrowserRootAction(trimmed);
    setBusy(undefined);
    if (result.ok) setCheck(result.check);
    else setError(result.error ?? "Could not read that folder.");
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-line bg-paper-raised p-4">
        <label htmlFor="picture-browser-root" className="mb-1 block text-sm font-medium text-ink">
          Picture Browser starting folder
        </label>
        <p className="mb-2 text-xs text-muted">
          The folder on the NAS that Picture Browser opens on. Nobody can browse, search or
          download above it. Give the full path, e.g. <code>{"//NAS_DS223/photo/Family"}</code>.
          Leave it empty to start from the Journal&apos;s photo archive. This applies to
          everyone — it is a module setting, not a personal one. The other sections always
          read the Journal&apos;s photo archive.
        </p>

        <input
          id="picture-browser-root"
          type="text"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setSaved(false);
            setCheck(undefined);
          }}
          disabled={!canEdit}
          placeholder={archiveRoot !== "" ? archiveRoot : "//NAS_DS223/photo"}
          spellCheck={false}
          className="w-full rounded-md border border-line bg-paper px-3 py-1.5 font-mono text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass disabled:opacity-50"
        />

        <p className="mt-2 text-xs text-muted">
          {stored !== "" ? (
            <>Picture Browser currently starts from <code>{stored}</code>.</>
          ) : archiveRoot !== "" ? (
            <>Not set — Picture Browser currently starts from the Journal archive, <code>{archiveRoot}</code>.</>
          ) : (
            <>Not set, and no Journal archive is configured either — Picture Browser has nothing to open.</>
          )}
        </p>

        {canEdit && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={handleSave} disabled={busy !== undefined || !changed}>
              {busy === "save" ? "Saving…" : trimmed === "" && stored !== "" ? "Clear" : "Save"}
            </Button>
            <Button variant="secondary" onClick={handleCheck} disabled={busy !== undefined || trimmed === ""}>
              {busy === "check" ? "Checking…" : "Check access"}
            </Button>
          </div>
        )}

        {canEdit && changed && favoriteCount > 0 && (
          <p className="mt-2 text-xs text-muted">
            Picture Browser&apos;s {favoriteCount} favorite folder{favoriteCount === 1 ? "" : "s"}{" "}
            {favoriteCount === 1 ? "is" : "are"} saved relative to the starting folder. After a
            change {favoriteCount === 1 ? "it" : "they"} may no longer open; remove and re-add as
            needed.
          </p>
        )}

        {!canEdit && (
          <p className="mt-2 text-xs text-muted">Only an administrator can change this.</p>
        )}

        {check && (
          <p className="mt-2 text-sm text-ink">
            The server can read <code>{check.root}</code>: {check.folderCount} folder
            {check.folderCount === 1 ? "" : "s"}, {check.imageCount} picture
            {check.imageCount === 1 ? "" : "s"} and {check.otherFileCount} other file
            {check.otherFileCount === 1 ? "" : "s"} at the top level.
          </p>
        )}

        {/* `text-red-400`, not `text-danger`: there is no `danger` colour token. */}
        {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
        {saved && <p className="mt-2 text-sm text-muted">Saved.</p>}
      </div>
    </div>
  );
}
