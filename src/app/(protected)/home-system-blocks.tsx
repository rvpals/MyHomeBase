"use client";

// The Systems card's richer panel blocks: random recipes (Household), the most-played
// songs and a random photo (Media).
//
// One-off home-screen pieces, beside `home-systems-widget.tsx`, which is their only
// caller. Split out because each one owns client state — a re-roll, the player, a
// draw after mount — and the panel file is otherwise pure layout.
//
// No logic here: the draws are `pickRandomRecipes` / `listTopPlayedTracks` /
// `pickRandomPhoto` in `src/lib`, reached through server actions that authorise on
// their own module.

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useMusicPlayer, type PlayableTrack } from "@/components/music-player-provider";
import { PhotoViewer } from "@/components/photo-viewer";
import { TreeIcon } from "@/components/tree-icons";
// The leaf file, not the `@/lib/journal-photos` barrel: that barrel re-exports a
// Node file store, which a client component must not pull in.
import type { RandomPhotoPick } from "@/lib/journal-photos/random";
import { calendarAgeSince, formatCalendarAge } from "@/lib/shared/date";
import { drawRandomRecipesAction } from "./modules/[slug]/household-actions";
import {
  drawRandomPhotoAction,
  listFavPhotosAction,
  toggleFavPhotoAction,
} from "./modules/[slug]/gallery-photo-actions";
import {
  listAllPhotosInFolderAction,
  listArchiveFolderAction,
  readPhotoDetailsAction,
} from "./photos-viewer-actions";

/** One recipe row, as the page hands it over. */
export interface HomeRecipePick {
  id: number;
  name: string;
  category: string;
  hasPicture: boolean;
  /** Cache-buster for the picture route. */
  updatedAt: string;
}

/** One most-played song. Carries what the player needs to start it. */
export interface HomeTopTrack {
  id: number;
  title: string;
  artist: string;
  album: string;
  albumId?: number;
  durationSeconds?: number;
  playCount: number;
}


/**
 * How long ago the drawn photo was taken, in years and months — `"7 years, 6 months
 * ago"` — or `undefined` when its date is unknown. Days are dropped; a photo under a
 * month old keeps them, since "today" would be wrong. Computed per render, against now,
 * for the same reason as the Gallery card's title. A date that won't parse yields
 * `undefined` rather than taking the home screen down.
 */
function photoAgeOf(takenAt: string | undefined): string | undefined {
  if (takenAt === undefined) return undefined;
  try {
    const age = calendarAgeSince(takenAt);
    return age.years > 0 || age.months > 0
      ? formatCalendarAge({ ...age, days: 0 })
      : formatCalendarAge(age);
  } catch {
    return undefined;
  }
}

function recipeHref(id: number): string {
  return `/modules/household/recipes?recipe=${id}`;
}

function BlockHeading({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-1 flex items-center justify-between gap-2">
      <h4 className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</h4>
      {action}
    </div>
  );
}

/** The small re-roll glyph button. A row action, so a bare glyph rather than a slot. */
function RerollButton({
  label,
  busy,
  onClick,
}: {
  label: string;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      title={label}
      aria-label={label}
      className="rounded-full p-1 text-muted hover:bg-paper-raised hover:text-ink disabled:opacity-50"
    >
      <TreeIcon name="refresh" className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
    </button>
  );
}

/**
 * Household: recipes drawn at random, each opening its own viewer.
 *
 * How many is the admin's Control Center setting, already applied by the page's first
 * draw — so a re-roll asks for `initial.length` rather than carrying a second copy of
 * the number. When the household has fewer recipes than the setting, the first draw
 * returned all of them and a re-roll asking for that many returns the same pool.
 */
export function SystemRecipes({ initial }: { initial: HomeRecipePick[] }) {
  const [recipes, setRecipes] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function reroll() {
    setBusy(true);
    const result = await drawRandomRecipesAction(initial.length);
    setBusy(false);
    if (result.ok && result.recipes) {
      setRecipes(
        result.recipes.map((recipe) => ({
          id: recipe.id,
          name: recipe.name,
          category: recipe.category,
          hasPicture: recipe.hasPicture,
          updatedAt: recipe.updatedAt,
        })),
      );
    }
  }

  return (
    <div className="mt-3 border-t border-line pt-3">
      <BlockHeading
        title="Recipes to try"
        action={<RerollButton label="Draw other recipes" busy={busy} onClick={reroll} />}
      />
      <ul className="space-y-1 text-sm">
        {recipes.map((recipe) => (
          <li key={recipe.id}>
            <Link
              href={recipeHref(recipe.id)}
              className="flex items-center gap-2 rounded px-1 py-0.5 hover:bg-paper-raised"
            >
              {recipe.hasPicture ? (
                // A plain <img>: the picture route is session-guarded and already resized.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/household/recipes/${recipe.id}/picture?v=${encodeURIComponent(recipe.updatedAt)}`}
                  alt=""
                  className="h-7 w-7 shrink-0 rounded object-cover"
                  loading="lazy"
                />
              ) : (
                <span className="h-7 w-7 shrink-0 rounded bg-brass-soft" aria-hidden="true" />
              )}
              <span className="min-w-0 flex-1 truncate">{recipe.name}</span>
              {recipe.category && (
                <span className="shrink-0 text-xs text-muted">{recipe.category}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Media: the three most-played songs. A click plays the song now, in the shared player. */
export function SystemTopTracks({ tracks }: { tracks: HomeTopTrack[] }) {
  const player = useMusicPlayer();

  const playable: PlayableTrack[] = tracks.map((track) => ({
    id: track.id,
    title: track.title,
    artist: track.artist,
    album: track.album,
    albumId: track.albumId,
    durationSeconds: track.durationSeconds,
  }));

  return (
    <div className="mt-3 border-t border-line pt-3">
      <BlockHeading title="Most played" />
      <ul className="space-y-1 text-sm">
        {tracks.map((track, index) => (
          <li key={track.id}>
            <button
              type="button"
              // The three become the queue, starting at the one clicked, so the next
              // song after it is the next most-played rather than silence.
              onClick={() => {
                const target = playable[index];
                if (target) player?.play(target, playable);
              }}
              disabled={!player}
              title={`Play ${track.title}`}
              className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left hover:bg-paper-raised disabled:opacity-50"
            >
              <TreeIcon name="player" className="h-4 w-4 shrink-0 text-brass" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{track.title}</span>
                {track.artist && (
                  <span className="block truncate text-xs text-muted">{track.artist}</span>
                )}
              </span>
              <span className="shrink-0 text-xs text-muted">
                {track.playCount} {track.playCount === 1 ? "play" : "plays"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Media: one small photograph from anywhere in the archive.
 *
 * Drawn after mount, not on the server: the draw walks the NAS share (three directory
 * reads, more on a re-roll), and the home screen must not wait on that to render.
 * Draws nothing at all when the archive is unset or unreachable — the Picture Gallery
 * module is where that gets diagnosed, not a corner of the home screen.
 */
export function SystemRandomPhoto() {
  const [pick, setPick] = useState<RandomPhotoPick>();
  const [busy, setBusy] = useState(true);
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  // The kept photos' paths, for the viewer's heart. Read when the viewer opens, not on
  // mount: the home screen shouldn't pay for a list it shows nowhere until then.
  const [favoritePaths, setFavoritePaths] = useState<ReadonlySet<string>>(new Set());

  function openViewer() {
    setIsViewerOpen(true);
    listFavPhotosAction().then(
      (favorites) => setFavoritePaths(new Set(favorites.map((f) => f.relativePath))),
      () => setFavoritePaths(new Set()),
    );
  }

  const isPhotoFavorited = useCallback(
    (relativePath: string) => favoritePaths.has(relativePath),
    [favoritePaths],
  );

  // Awaits the re-read before resolving: the viewer's contract is that `isFavorite`
  // already gives the new answer when this resolves.
  const toggleFavoriteByPath = useCallback(async (relativePath: string) => {
    const landed = await toggleFavPhotoAction(relativePath);
    const favorites = await listFavPhotosAction();
    setFavoritePaths(new Set(favorites.map((f) => f.relativePath)));
    return landed;
  }, []);

  async function draw() {
    setBusy(true);
    try {
      setPick(await drawRandomPhotoAction());
    } catch {
      setPick(undefined);
    }
    setBusy(false);
  }

  // The first draw: `busy` already starts true, so only the result is set — in the
  // promise callbacks, never synchronously in the effect.
  useEffect(() => {
    let isCancelled = false;
    drawRandomPhotoAction().then(
      (next) => {
        if (isCancelled) return;
        setPick(next);
        setBusy(false);
      },
      () => {
        if (isCancelled) return;
        setPick(undefined);
        setBusy(false);
      },
    );
    return () => {
      isCancelled = true;
    };
  }, []);

  if (!busy && (!pick?.isAvailable || !pick.relativePath)) return null;

  const photoAge = photoAgeOf(pick?.takenAt);

  return (
    <div className="mt-3 border-t border-line pt-3">
      <BlockHeading
        title="From the archive"
        action={<RerollButton label="Draw another photo" busy={busy} onClick={draw} />}
      />
      {pick?.relativePath ? (
        // Opens THIS photo in the viewer. It used to link to the Picture Gallery, whose
        // landing card draws a fresh random photo — so the click showed a different
        // picture from the one clicked.
        <button
          type="button"
          onClick={openViewer}
          className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass rounded-lg"
          title={pick.folderName}
        >
          {/* The thumbnail route at its `card` size (480px short side), not the strip's
              160px one, which stretched to the card's width looked soft. A 4:3 box
              rather than a 96px strip, so a landscape photo shows whole instead of a
              band across its middle; portrait still crops, to keep the card's height. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={cardThumbUrl(pick.relativePath)}
            alt={pick.folderName ?? "A photo from the archive"}
            className="aspect-[4/3] w-full rounded-lg bg-paper-raised object-cover"
          />
          {(pick.folderName || photoAge) && (
            <span className="mt-1 block truncate text-xs text-muted">
              {pick.folderName}
              {photoAge && `${pick.folderName ? " " : ""}(${photoAge})`}
            </span>
          )}
        </button>
      ) : (
        <div className="aspect-[4/3] w-full animate-pulse rounded-lg bg-paper-raised" aria-hidden="true" />
      )}

      {/* The folder form, as the Picture Gallery's Random Photo card: lands on the drawn
          photo with the rest of its folder in the strip. A photo loose at the archive
          root has no folder to list, so it gets a set of one. Mounted only while open,
          so a re-roll never reads a folder behind the scenes. */}
      {isViewerOpen && pick?.relativePath && (
        folderPathOf(pick.relativePath) !== "" ? (
          <PhotoViewer
            folderPath={folderPathOf(pick.relativePath)}
            initialPhotoPath={pick.relativePath}
            folderLabel={pick.folderName}
            onListFolder={listAllPhotosInFolderAction}
            photoUrl={photoUrl}
            thumbUrl={thumbUrl}
            onPhotoDetails={readPhotoDetailsAction}
            onBrowseFolder={listArchiveFolderAction}
            isFavorite={isPhotoFavorited}
            onToggleFavorite={toggleFavoriteByPath}
            onClose={() => setIsViewerOpen(false)}
          />
        ) : (
          <PhotoViewer
            photos={[
              {
                name: pick.relativePath,
                relativePath: pick.relativePath,
                subcaption: pick.folderName,
              },
            ]}
            photoUrl={photoUrl}
            thumbUrl={thumbUrl}
            onPhotoDetails={readPhotoDetailsAction}
            onBrowseFolder={listArchiveFolderAction}
            isFavorite={isPhotoFavorited}
            onToggleFavorite={toggleFavoriteByPath}
            onClose={() => setIsViewerOpen(false)}
          />
        )
      )}
    </div>
  );
}

function photoUrl(relativePath: string): string {
  return `/api/journal/photos?path=${encodeURIComponent(relativePath)}`;
}

function thumbUrl(relativePath: string): string {
  return `/api/journal/photos/thumb?path=${encodeURIComponent(relativePath)}`;
}

/** The folder a photo sits in, or `""` for one loose at the archive root. */
function folderPathOf(relativePath: string): string {
  const lastSlash = relativePath.lastIndexOf("/");
  return lastSlash <= 0 ? "" : relativePath.slice(0, lastSlash);
}

/** The same route at its `card` size, for the block's own picture. */
function cardThumbUrl(relativePath: string): string {
  return `${thumbUrl(relativePath)}&size=card`;
}
