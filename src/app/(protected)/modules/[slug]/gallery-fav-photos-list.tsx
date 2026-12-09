"use client";

// The My Favorite Photos list: the grid, the inline note editor, the photo viewer, and
// the two bulk actions.
//
// A one-off home-screen island, not a registered component, for the same reason
// random-photo-widget.tsx is one: nothing else in the app asks for a list of favourite
// photographs. If a second caller ever appears, this is the moment to promote it — not
// before.
//
// This was the body of a dialog opened from the Random Photo card. It became its own
// screen once it grew bulk actions: selecting rows, downloading a zip and deleting
// several favourites is work, and work wants a page with a URL and a back button
// rather than an overlay you might dismiss halfway through. The card's button now
// navigates here.
//
// That screen was `/favorite-photos`, belonging to no module; it is now the Picture
// Gallery module's "Favorite photos" section, and the old route is gone.

import { useCallback, useMemo, useState } from "react";
import { notifyError } from "@/components/toast-notify";
import { Button } from "@/components/button";
import { BulkConfirm } from "@/components/bulk-confirm";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { BusyOverlay } from "@/components/busy-overlay";
import { CullControls } from "@/components/cull-controls";
import { useCulling, type CullVerdict } from "@/components/use-culling";
import { cullGalleryPhotosAction } from "./gallery-culling-actions";
import { PhotoViewer } from "@/components/photo-viewer";
import { TreeIcon } from "@/components/tree-icons";
import type { FavPhoto } from "@/lib/fav-photos";
import { listArchiveFolderAction, readPhotoDetailsAction } from "../../photos-viewer-actions";
import {
  listFavPhotosAction,
  removeFavPhotosAction,
  setFavPhotoNoteAction,
} from "./gallery-photo-actions";
import { useAlbumFiling } from "./use-album-filing";

/** The URL for one photo's bytes. Encoded whole: these folder names contain spaces. */
function photoUrl(relativePath: string): string {
  return `/api/journal/photos?path=${encodeURIComponent(relativePath)}`;
}

/** The strip thumbnail: a few KB instead of the original. See `readPhotoThumbnail`. */
function thumbUrl(relativePath: string): string {
  return `/api/journal/photos/thumb?path=${encodeURIComponent(relativePath)}`;
}

/** The file name, for the caption column. */
function fileNameOf(relativePath: string): string {
  return relativePath.split("/").pop() ?? relativePath;
}

/** The folder it came from, for the dimmer second line. */
function folderOf(relativePath: string): string {
  const segments = relativePath.split("/");
  return segments.slice(0, -1).join(" / ");
}

/**
 * One row's note, editable in place.
 *
 * A local draft rather than writing on every keystroke: a server action per character
 * would be a write storm over an SMB-backed app, and an input whose value round-trips
 * to the server loses the caret. The draft is committed on blur and on Enter, which is
 * what a table cell that looks like a text field is expected to do.
 *
 * Keyed by path at the call site, so switching rows remounts with a fresh draft rather
 * than carrying the previous row's text over.
 */
function NoteCell({
  favorite,
  onSave,
}: {
  favorite: FavPhoto;
  onSave: (relativePath: string, note: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState(favorite.note);
  const [isSaving, setIsSaving] = useState(false);

  async function commit() {
    // Nothing changed — don't spend a round trip on a click-through.
    if (draft === favorite.note) return;
    setIsSaving(true);
    try {
      await onSave(favorite.relativePath, draft);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <input
      type="text"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        // Escape abandons the edit rather than bubbling anywhere.
        if (event.key === "Escape") {
          event.stopPropagation();
          setDraft(favorite.note);
        }
      }}
      // A click in the note must not also open the lightbox — the row is clickable.
      onClick={(event) => event.stopPropagation()}
      disabled={isSaving}
      maxLength={500}
      placeholder="Add a note…"
      aria-label={`Note for ${fileNameOf(favorite.relativePath)}`}
      className="w-full rounded border border-line bg-paper px-2 py-1 text-sm text-ink placeholder:text-muted focus:border-brass-dark focus:outline-none disabled:opacity-50"
    />
  );
}

export function FavPhotosList({
  initialFavorites,
  onChanged,
}: {
  /** The list as the server read it for this page load, so the screen opens with content. */
  initialFavorites: FavPhoto[];
  /**
   * Raised after any write, with the fresh list.
   *
   * Optional because the page has nobody to tell — it IS the list. The Random Photo
   * card used to need this to un-fill its heart when the shown photo was removed here;
   * kept on the props so that wiring is available again without a redesign if the list
   * ever goes back inside something.
   */
  onChanged?: (favorites: FavPhoto[]) => void;
}) {
  const [favorites, setFavorites] = useState(initialFavorites);
  const [error, setError] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const [isBulkBusy, setIsBulkBusy] = useState(false);
  // A multi-photo remove waiting on its confirmation dialog.
  const [confirmRemove, setConfirmRemove] = useState<{
    relativePaths: string[];
    onDone?: () => void;
  }>();

  // Culling the kept photographs.
  //
  // Dimming happens in the THUMBNAIL CELL rather than on the row: `DataGrid` has no
  // row-class hook, and adding one would touch a component with 62 call sites across
  // the app for the sake of one screen. A greyed thumbnail reads clearly enough.
  const cullRun = useCulling(cullGalleryPhotosAction);
  const [isShowingCull, setIsShowingCull] = useState(false);
  const [keepCount, setKeepCount] = useState<number | undefined>();

  // Which photo the viewer OPENS on; `-1` means closed. Only the opening index, not the
  // current one -- `PhotoViewer` owns the index once it is up, so this is not kept in
  // step as the reader arrows through.
  const [openAtIndex, setOpenAtIndex] = useState(-1);
  // Whether it opens already running, for the Slideshow button above the grid. Read
  // once at mount by the viewer, which owns the play state afterwards.
  const [openPlaying, setOpenPlaying] = useState(false);

  // The viewer's "add to album" plumbing. A favourite and an album are different acts
  // -- keeping a picture, versus filing it somewhere -- so a photo can be both, and
  // this screen offers the second while being the list of the first.
  const albumFiling = useAlbumFiling();

  // Re-reads after every write, rather than patching the row locally. The list is
  // small and this is one round trip on an action the reader just took, which buys
  // correctness when the same person has the app open on their phone as well.
  const refresh = useCallback(async () => {
    const fresh = await listFavPhotosAction();
    setFavorites(fresh);
    onChanged?.(fresh);
    return fresh;
  }, [onChanged]);

  const handleSaveNote = useCallback(
    async (relativePath: string, note: string) => {
      setError(undefined);
      try {
        const written = await setFavPhotoNoteAction(relativePath, note);
        if (!written) {
          // The row went away between opening the screen and this blur.
          setError("That photo is no longer a favourite, so the note wasn't saved.");
        }
        await refresh();
      } catch {
        setError("Couldn't save the note.");

        notifyError("save the note");
      }
    },
    [refresh],
  );

  /**
   * Un-stars one or several favourites.
   *
   * One path for both the row's trash button and the bulk action, because they are the
   * same operation at different sizes — and the server call takes a list either way.
   * Only the bulk case confirms: a single row's button is one undo-able mistake, while
   * "remove 40 photos" is not something to do on a mis-tap.
   */
  const removeNow = useCallback(
    async (relativePaths: string[], onDone?: () => void) => {
      setError(undefined);
      setNotice(undefined);
      setIsBulkBusy(true);
      try {
        const result = await removeFavPhotosAction(relativePaths);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        // The two numbers only differ when the list on screen was stale — a row removed
        // on another device in the meantime. Worth saying, but not worth a sentence when
        // everything went as asked.
        setNotice(
          result.missing > 0
            ? `Removed ${result.removed} of ${relativePaths.length} — the rest were already gone.`
            : `Removed ${result.removed} from favorites.`,
        );
        onDone?.();
        await refresh();
      } catch {
        setError("Couldn't remove those favourites.");

        notifyError("remove those favourites");
      } finally {
        setIsBulkBusy(false);
      }
    },
    [refresh],
  );

  const handleRemove = useCallback(
    async (relativePaths: string[], onDone?: () => void) => {
      if (relativePaths.length === 0) return;
      if (relativePaths.length > 1) {
        setConfirmRemove({ relativePaths, onDone });
        return;
      }
      await removeNow(relativePaths, onDone);
    },
    [removeNow],
  );

  /**
   * Downloads the selected photographs as one zip.
   *
   * A `fetch` and a blob rather than pointing an `<a download>` at the route, because
   * the route is a POST — see the route's own comment for why the selection travels in
   * a body instead of a query string. The cost is this function: the response has to be
   * read, turned into a blob and saved by hand, and errors arrive as JSON rather than
   * as a browser download failure. Worth it to keep 200 long paths out of a URL.
   *
   * The selection is deliberately KEPT afterwards. Downloading a set and then removing
   * it is the obvious next move, and clearing the ticks would make the reader select
   * all of it again.
   */
  const handleDownload = useCallback(async (rows: FavPhoto[]) => {
    if (rows.length === 0) return;
    setError(undefined);
    setNotice(undefined);
    setIsBulkBusy(true);

    try {
      const response = await fetch("/api/journal/photos/zip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paths: rows.map((row) => row.relativePath) }),
      });

      if (!response.ok) {
        // The route reports the actionable cases (too many, too large, none readable)
        // as JSON with a message meant to be shown.
        const body = await response.json().catch(() => undefined);
        setError(body?.error ?? "Couldn't build that download.");

        notifyError("build that download", body?.error);
        return;
      }

      // The name the route chose, so the date in it comes from one place. Falls back
      // only if the header is somehow absent.
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "favorite-photos.zip";
      const missing = Number(response.headers.get("X-Missing-Photos") ?? "0");

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);

      // A favourite whose file has gone is skipped by the route rather than failing the
      // whole download, so the count is reported here instead of silently differing
      // from what was selected.
      setNotice(
        missing > 0
          ? `Downloaded ${rows.length - missing} of ${rows.length} — ${missing} could not be found in the archive.`
          : `Downloaded ${rows.length} photo${rows.length === 1 ? "" : "s"}.`,
      );
    } catch {
      setError("Couldn't download those photos.");

      notifyError("download those photos");
    } finally {
      setIsBulkBusy(false);
    }
  }, []);

  /**
   * The viewer's photo set.
   *
   * Memoised rather than built inline in the JSX: this screen re-renders on every note
   * keystroke, every selection tick and every bulk-action state change, and an inline
   * `.map()` would hand `PhotoViewer` a new array — and so a new `photo` object — each
   * time. Anything inside the viewer keyed on the photo object rather than on its path
   * is reset by that.
   */
  const viewerPhotos = useMemo(
    () =>
      favorites.map((favorite) => ({
        name: fileNameOf(favorite.relativePath),
        relativePath: favorite.relativePath,
        // The note is the better caption when there is one — it is what the reader
        // wrote about the picture. The file name is the fallback, not the headline.
        caption: favorite.note !== "" ? favorite.note : fileNameOf(favorite.relativePath),
        subcaption: folderOf(favorite.relativePath),
      })),
    [favorites],
  );

  // A removal can leave the opening index past the end of a now-shorter list. Clamped
  // during render rather than corrected in an effect: an effect would paint one frame of
  // the wrong photo first, so closing it is a matter of not rendering it.
  const openIndex = openAtIndex < favorites.length ? openAtIndex : -1;

  /** Opens the viewer on the first photo, already running. */
  function startSlideshow() {
    if (favorites.length === 0) return;
    setOpenAtIndex(0);
    setOpenPlaying(true);
  }

  /** Closing clears the autoplay flag too, so opening a photo by hand is not a show. */
  function closeViewer() {
    setOpenAtIndex(-1);
    setOpenPlaying(false);
  }

  const columns: DataGridColumn<FavPhoto>[] = [
    {
      key: "thumbnail", compact: "leading",
      header: "Photo",
      // No `value`: an image sorts, searches and exports as nothing useful. The name
      // column carries the sortable text for this row.
      render: (row) => {
        const verdict = isShowingCull ? cullRun.verdicts?.[row.relativePath] : undefined;
        const isDimmed = verdict !== undefined && !verdict.isKeeper;
        return (
          /* eslint-disable-next-line @next/next/no-img-element -- the bytes come from our
             own session-guarded route over an SMB share, not a static asset next/image
             can optimize. */
          <img
            src={photoUrl(row.relativePath)}
            alt=""
            loading="lazy"
            title={
              verdict === undefined
                ? undefined
                : `${verdict.score.toFixed(2)} — ${verdict.reason}` +
                  (verdict.isKeeper
                    ? ""
                    : `
Set aside: ${verdict.rejectReason}` +
                      (verdict.duplicateOf === undefined
                        ? ""
                        : `
duplicate of ${fileNameOf(verdict.duplicateOf)}`))
            }
            className={`h-16 w-16 rounded object-cover max-lg:h-12 max-lg:w-12 ${
              isDimmed ? "opacity-40 grayscale" : ""
            }`}
          />
        );
      },
      className: "w-24 max-lg:w-16",
    },
    {
      key: "photo", compact: "title", renderCompact: (row) => fileNameOf(row.relativePath),
      header: "Photo name",
      value: (row) => row.relativePath,
      render: (row) => (
        <div className="min-w-0">
          <div className="truncate text-ink">{fileNameOf(row.relativePath)}</div>
          <div className="truncate text-xs text-muted">{folderOf(row.relativePath)}</div>
        </div>
      ),
    },
    {
      key: "note",
      header: "Note",
      value: (row) => row.note,
      // Keyed by path so a re-ordered or re-read list gives each row its own draft
      // rather than reusing the one mounted at that position.
      render: (row) => <NoteCell key={row.relativePath} favorite={row} onSave={handleSaveNote} />,
    },
    {
      key: "createdAt", compact: "meta",
      header: "Added",
      value: (row) => row.createdAt,
      render: (row) => <span className="text-sm text-muted">{row.createdAt}</span>,
    },
    {
      key: "actions",
      header: "",
      excludeFromRecordView: true,
      // The wrapper, not the Button, stops the click: `Button`'s `onClick` takes no
      // event, and the row underneath is clickable — without this, removing a
      // favourite would also open the lightbox on the row being deleted.
      render: (row) => (
        <span
          onClick={(event) => event.stopPropagation()}
          role="presentation"
          className="inline-flex"
        >
          <Button
            size="sm"
            variant="secondary"
            disabled={isBulkBusy}
            onClick={() => void handleRemove([row.relativePath])}
            title="Remove from favorites"
            ariaLabel={`Remove ${fileNameOf(row.relativePath)} from favorites`}
          >
            <TreeIcon name="trash" className="h-4 w-4" />
          </Button>
        </span>
      ),
    },
  ];

  return (
    <div>
      {error && <p className="mb-3 text-sm text-red-400">{error}</p>}
      {notice && <p className="mb-3 text-sm text-muted">{notice}</p>}

      {/* Above the grid, not in the selection bar: it plays the whole list, so it is
          not an action on the ticked rows. `flex-wrap` so it sits on its own line on a
          phone rather than squeezing anything. */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={favorites.length === 0}
          onClick={startSlideshow}
          title="Show every favourite, five seconds each"
        >
          {/* Text plus a character, matching the neighbouring "Download N" — there is
              no play glyph in the icon set. */}
          ▶ Slideshow
        </Button>
        {favorites.length > 0 && (
          <span className="text-xs text-muted">
            {favorites.length} photo{favorites.length === 1 ? "" : "s"}, 5 seconds each
          </span>
        )}
      </div>

      {favorites.length > 0 && (
        <CullControls
          className="mb-3"
          total={favorites.length}
          isCulling={cullRun.isCulling}
          keeperCount={cullRun.keeperCount}
          requested={cullRun.progressTotal}
          examined={cullRun.examined}
          wasTruncated={false}
          unreadableCount={cullRun.unreadableCount}
          isShowingCull={isShowingCull}
          error={cullRun.error}
          keepCount={keepCount}
          onKeepCountChange={setKeepCount}
          onCull={() => void cullRun.start(favorites.map((favorite) => favorite.relativePath), keepCount)}
          onToggleCullView={() => setIsShowingCull((current) => !current)}
        />
      )}

      <DataGrid
        compactLayout="list"
        columns={columns}
        rows={favorites}
        getRowKey={(row) => row.relativePath}
        emptyMessage="No favourite photos yet — press the heart on the random photo card to keep one."
        exportFileName="favorite-photos"
        storageKey="home:fav-photos"
        enableSelection
        renderSelectionActions={(selectedRows, clearSelection) => (
          <>
            <Button
              size="sm"
              variant="secondary"
              disabled={isBulkBusy}
              onClick={() => void handleDownload(selectedRows)}
            >
              {/* Text, not a glyph: there is no `download` icon in the set, and
                  inventing one for a bulk action would be the wrong place to start. */}
              {isBulkBusy ? "Working…" : `Download ${selectedRows.length}`}
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={isBulkBusy}
              onClick={() =>
                void handleRemove(
                  selectedRows.map((row) => row.relativePath),
                  clearSelection,
                )
              }
            >
              Remove from favorites
            </Button>
          </>
        )}
        // Clicking a row opens the photo. The note field, the checkbox and the remove
        // button stop their own clicks from reaching it, so each control does one thing.
        // Clearing the autoplay flag matters as well as setting the index: a removal
        // can close the overlay by shortening the list (see the clamp above), which
        // leaves the flag set with nothing rendered to consume it — and the next click
        // on a row would then open straight into a running slideshow nobody asked for.
        onRowClick={(row) => {
          setOpenPlaying(false);
          setOpenAtIndex(favorites.findIndex((one) => one.relativePath === row.relativePath));
        }}
      />

      {/* The viewer walks the whole favourites list, not just the row clicked, so
          prev/next browses what was kept.

          The SET form: this list is a filtered selection of paths from all over the
          archive, which no single folder listing could produce. `key` on the opening
          index remounts it when a different row is clicked, which is what makes
          `initialIndex` — read once at mount — land on the right photo every time
          rather than only the first.

          No favourite props: every photo here is already a favourite by definition, so a
          heart would be permanently filled and its only use would be removing the row
          out from under the overlay. The grid's own remove control does that, in the
          place where the consequence is visible. */}
      {openIndex >= 0 && (
        <PhotoViewer
          key={openIndex}
          photos={viewerPhotos}
          onCull={cullGalleryPhotosAction}
          initialIndex={openIndex}
          autoPlay={openPlaying}
          photoUrl={photoUrl}
          thumbUrl={thumbUrl}
          onPhotoDetails={readPhotoDetailsAction}
          onBrowseFolder={listArchiveFolderAction}
          {...albumFiling}
          onClose={closeViewer}
        />
      )}

      {/* A sibling of the viewer, not a child: `BusyOverlay` is z-[60] where the
          viewer's own chrome sits lower, so the thing being waited on dims too. */}
      <BusyOverlay
        isBusy={cullRun.isCulling}
        progress={{ value: cullRun.progressDone, max: cullRun.progressTotal }}
        onCancel={cullRun.cancel}
        message={`Culled ${cullRun.progressDone} of ${cullRun.progressTotal} photographs…`}
        detail="Every photograph is opened and measured. Nothing is moved, deleted or unstarred."
      />

      {/* Removing favourites deletes no picture, so `primary`, not `danger`. */}
      {confirmRemove && (
        <BulkConfirm
          title="Remove these photos from your favorites?"
          description="The pictures themselves are not deleted."
          count={confirmRemove.relativePaths.length}
          noun={{ one: "photo", many: "photos" }}
          confirmLabel="Remove from favorites"
          tone="primary"
          isBusy={isBulkBusy}
          onCancel={() => setConfirmRemove(undefined)}
          onConfirm={async () => {
            await removeNow(confirmRemove.relativePaths, confirmRemove.onDone);
            setConfirmRemove(undefined);
          }}
        />
      )}
    </div>
  );
}
