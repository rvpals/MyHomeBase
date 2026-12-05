"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/button";
import { FolderBrowser } from "@/components/folder-browser";
import { browseBackupFoldersAction } from "../backup/actions";
import { loadVrVideoRootAction, saveVrVideoRootAction } from "./vr-video-root-actions";

// Code Tester -> VR Video's folder, on the Application configuration page.
//
// Admin-only, and the boundary of what the card can read: it browses and streams .mp4
// files inside this folder and nothing outside it. Blank switches the card off.
//
// Saves with its own button, not the page's: the row is in sys_app_settings, outside the
// shell's draft (see the actions file). Browse here walks the WHOLE server, because the
// admin is choosing the boundary, so it uses the backup screen's admin-guarded browse
// action, as the Camera Roll Sorter root beside it does.
//
// Phone: the field, Browse… and Save stack full-width (`max-lg:` only).

export function VrVideoRootControl() {
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [isBrowsing, setIsBrowsing] = useState(false);
  const [message, setMessage] = useState<{ isError: boolean; text: string }>();
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    void loadVrVideoRootAction().then((root) => {
      if (cancelled) return;
      setValue(root);
      setSaved(root);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function save() {
    setMessage(undefined);
    startTransition(async () => {
      const result = await saveVrVideoRootAction(value);
      if (!result.ok) {
        setMessage({ isError: true, text: result.error });
        return;
      }
      setValue(result.root);
      setSaved(result.root);
      setMessage({
        isError: false,
        text:
          result.root === ""
            ? "Saved. The VR Video card is off."
            : `Saved. ${result.mp4Count ?? 0} .mp4 file${result.mp4Count === 1 ? "" : "s"} directly inside; sub-folders are browsable from the card.`,
      });
    });
  }

  const isDirty = value.trim() !== saved;

  return (
    <div className="mt-6 border-t border-line pt-5">
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-ink">VR video folder</span>
        <div className="flex items-center gap-2 max-lg:flex-col max-lg:items-stretch">
          <input
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setMessage(undefined);
            }}
            disabled={!loaded}
            placeholder="e.g. /volume1/MEDIA/VIDEO"
            aria-describedby="vr-video-root-hint"
            className="w-full rounded-md border border-line bg-paper px-3 py-1.5 font-mono text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          />
          <Button size="sm" variant="secondary" onClick={() => setIsBrowsing(true)} disabled={!loaded || isPending}>
            Browse…
          </Button>
          <Button size="sm" onClick={save} disabled={!loaded || isPending || !isDirty}>
            {isPending ? "Checking…" : "Save"}
          </Button>
        </div>
      </label>
      <p id="vr-video-root-hint" className="mt-2 text-sm text-muted">
        Administration → Code Tester → VR Video browses and streams .mp4 files from inside
        this folder only, read-only. Save checks the server can open it.{" "}
        <strong className="text-ink">Leave it blank to switch the card off.</strong>
      </p>
      {message !== undefined && (
        <p role={message.isError ? "alert" : "status"} className={`mt-2 text-sm ${message.isError ? "text-red-400" : "text-ink"}`}>
          {message.text}
        </p>
      )}

      {isBrowsing && (
        <FolderBrowser
          startPath={value}
          onBrowse={browseBackupFoldersAction}
          onCancel={() => setIsBrowsing(false)}
          onPick={(picked) => {
            setValue(picked);
            setMessage(undefined);
            setIsBrowsing(false);
          }}
          hint="Choose the folder that holds the VR videos. Save it to apply."
        />
      )}
    </div>
  );
}
