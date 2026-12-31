// THE photograph viewer. A full-screen stage, a thumbnail strip, a slide show, the
// capture details, a Journal link and a favourite heart.
//
// One component, replacing the two that used to split this job (`PhotoLightbox`, which
// took a set the caller had assembled, and `PhotosViewer`, which read a folder itself).
// They diverged on features rather than on purpose: the folder one grew the strip, the
// heart and the Journal link, the set one grew the play/pause control -- and a reader
// clicking a photograph got whichever the call site happened to use, with no way to tell
// why the good one was behind a small folder glyph. Merging them is what makes "enlarge
// this picture" and "browse this folder" the same experience.
//
// HOW IT GETS ITS PHOTOS -- exactly one of two ways, enforced by the props union:
//
//   photos={[...]}                     the caller assembled the set
//   folderPath=... onListFolder=...    the component reads the folder itself
//
// The union is what stops this being a two-mode blob: a caller cannot pass both or
// neither and still typecheck, so every call site is one shape or the other and the
// branch inside is a single `useEffect`.
//
// It owns its index and play state either way. That is the difference between a viewer
// and a controlled overlay, and it is why the callers that used to hold `lightboxIndex`
// no longer need to -- `initialIndex` and `autoPlay` set the opening state, and the
// viewer owns it after that.
//
// Still pure presentation: every read is an injected callback. No filesystem, archive or
// server-action type appears in this file, which is what keeps `src/components/` free of
// any dependency on `src/app/`.

"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { BusyOverlay } from "./busy-overlay";
import { useCulling } from "./use-culling";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CollapsibleCard } from "@/components/collapsible-card";
import { TreeIcon } from "@/components/tree-icons";
import { PhotoExifDialog } from "@/components/photo-exif-dialog";
import { Modal } from "@/components/modal";
// From the leaf files, not the `@/lib/journal-photos` barrel: that barrel also
// re-exports `NodePhotoFileStore`, which imports `node:fs/promises` and
// `node:path`. A client component pulling those in fails the webpack build with
// an unhandled-scheme error. Everything named here is pure. Same split
// `src/lib/dashboard-texture/index.ts` documents for `better-sqlite3`.
import {
  DEFAULT_SLIDESHOW_OPTIONS,
  SLIDESHOW_EFFECT_CHOICES,
  SLIDESHOW_INTERVAL_CHOICES,
  slideshowIntervalMs,
  type SlideshowEffect,
  type SlideshowOptions,
} from "@/lib/journal-photos/slideshow";
import { photoJournalDate } from "@/lib/journal-photos/viewer-date";
import {
  STRIP_REVEAL_BATCH,
  buildStripTiles,
  nearestFirst,
  revealFromRun,
} from "@/lib/journal-photos/strip-window";
import { ancestorFolders, joinArchivePath } from "@/lib/journal-photos/browse";
import {
  MAX_ZOOM,
  MIN_ZOOM,
  clampPan,
  stepZoom,
  wheelZoom,
  zoomPercentLabel,
  type PanOffset,
} from "@/lib/journal-photos/zoom";
import { PhotoFolderTree, type FolderTreeListing } from "@/components/photo-folder-tree";
import { useIsCompact } from "@/components/viewport-context";
import { useBodyScrollLock } from "@/components/body-scroll-lock";
import type { ExifGpsFix } from "@/lib/journal-photos/exif-all";
import type { ExifTag } from "@/lib/journal-photos/exif-tags";

/** One photo in the viewer. A type, not a record — the caller maps its own data in. */
export interface ViewerPhoto {
  /** File name, shown in the caption and used as the alt text. */
  name: string;
  /** Path from the photo root, which `photoUrl` turns into a URL. */
  relativePath: string;
  /**
   * A better caption than the file name, when the caller has one.
   *
   * Exists because the favourites screen captions with the NOTE the reader wrote — that
   * is what they said about the picture, and `IMG_20190609_143501.jpg` is not. Falls
   * back to `name`, which is what a folder browse wants.
   */
  caption?: string;
  /** A second caption line, e.g. which folder the photo came from. */
  subcaption?: string;
  /**
   * A longer story about the picture, shown in a panel by the `Note` button.
   *
   * Exists for Exhibitions, whose curation note can run to paragraphs, which the
   * one-line caption would truncate. Omit it, or pass `""`, and no button is drawn, so
   * every other caller is unchanged.
   */
  note?: string;
}

/**
 * What `onListFolder` resolves to.
 *
 * Declared here rather than imported from the action, so `src/components/` keeps no
 * dependency on `src/app/`. The action's own result type is structurally identical and
 * assignable to this.
 */
export interface ViewerFolderOutcome {
  ok: boolean;
  photos?: ViewerPhoto[];
  error?: string;
}

/**
 * What `onCull` resolves to.
 *
 * Declared here rather than imported from the action, so `src/components/` keeps no
 * dependency on `src/app/`. The gallery action's result is structurally assignable.
 */
export interface ViewerCullVerdict {
  relativePath: string;
  /** 0–1, higher is better. */
  score: number;
  /** The human-readable summary — "sharp, well exposed, low contrast". */
  reason: string;
  isKeeper: boolean;
  /** Why it was set aside. Absent on a keeper. */
  rejectReason?: string;
  /** The path of the keeper it duplicates, when it lost to one. */
  duplicateOf?: string;
}

export interface ViewerCullOutcome {
  ok: boolean;
  error?: string;
  photos?: ViewerCullVerdict[];
  keeperCount?: number;
  examined?: number;
  wasTruncated?: boolean;
}

/**
 * What `onPhotoDetails` resolves to — where the photo is, and when it was taken.
 *
 * Structurally matches the action's `PhotoDetailsResult`, declared here for the same
 * boundary reason as `ViewerFolderOutcome`.
 */
export interface ViewerPhotoDetails {
  ok: boolean;
  details?: {
    relativePath: string;
    takenAtDate?: string;
    takenAtTime?: string;
    /** `exif` is the camera's own record; the rest are inferred from names. */
    takenAtSource: "exif" | "file-name" | "folder" | "none";
    /**
     * Every EXIF tag the header held, for the EXIF panel.
     *
     * Rides along on this result rather than arriving through a prop of its own, and
     * that is the performance design: the tags come out of the SAME partial header read
     * that produced the timestamp above, so the panel costs no second trip to the NAS.
     * A prop would instead have forced every caller to read EXIF for every photo in the
     * set before opening the viewer -- which for a 1,187-photo folder is the stall this
     * whole lazy channel exists to avoid.
     *
     * Absent for a photo that carries none: a scan, a screenshot, an editor's re-save.
     * The `EXIF` button is hidden in that case rather than opening an empty panel.
     */
    exifTags?: ExifTag[];
    /**
     * The decimal position, when the GPS block held a usable fix.
     *
     * Drives the panel's map, and only that -- the GPS tab's table shows the stored
     * values as written. Derived from the same rows, so the two cannot disagree.
     */
    gps?: ExifGpsFix;
  };
  error?: string;
}

/**
 * One album in the `+` menu.
 *
 * Declared here rather than imported from `@/lib/albums`, for the same boundary reason
 * as `ViewerFolderOutcome`: `src/components/` keeps no dependency on a library module's
 * domain types beyond what it is handed. The album record is structurally assignable.
 */
export interface ViewerAlbum {
  id: number;
  name: string;
}

/** Props shared by both ways of supplying photos. */
interface PhotoViewerCommonProps {
  /** Builds the URL for one photo's bytes. */
  photoUrl: (relativePath: string) => string;
  /**
   * Builds the URL for one photo's strip THUMBNAIL -- a few KB rather than the original.
   *
   * Optional, falling back to `photoUrl`, so a caller without a thumbnail route still
   * works. Pass it wherever one exists: full-size strip images are what used to tie up
   * the browser's connections and make the viewer feel hung.
   */
  thumbUrl?: (relativePath: string) => string;
  /** Raised on Escape and on the close button. */
  onClose: () => void;
  /**
   * Which photo to open on, as an index into the set.
   *
   * For a caller-supplied set only — a folder read has no stable index before it
   * resolves, so use `initialPhotoPath` there. Out of range falls back to the first
   * photo rather than an empty stage.
   */
  initialIndex?: number;
  /**
   * Open with the slide show already running.
   *
   * This is what lets a "Slideshow" button elsewhere on the page hand over to the
   * viewer mid-gesture. Read ONCE at mount: the viewer owns the play state afterwards,
   * so this is not a way to drive it from outside.
   */
  autoPlay?: boolean;
  /**
   * Reads the full path and capture timestamp of the photo on the stage.
   *
   * LAZY AND PER PHOTO, which is the whole reason it is a callback rather than a field
   * on `ViewerPhoto`. Reading EXIF means opening a file over SMB; doing it for a
   * 1,187-photo folder up front would stall the viewer for minutes, while doing it for
   * the one picture someone is looking at is invisible.
   *
   * Omit to hide the details line entirely. Must be a STABLE REFERENCE — a module-scope
   * server action or a `useCallback` — since a fetch effect depends on it.
   */
  onPhotoDetails?: (relativePath: string) => Promise<ViewerPhotoDetails>;
  /**
   * Whether the photo on the stage is a kept one.
   *
   * A PREDICATE rather than a list of paths, because the viewer moves through hundreds
   * of pictures and the caller already holds the favourites it read for its own screen
   * — so this is a `useCallback` over that list, and the viewer keeps no second copy to
   * fall out of step with it.
   *
   * Optional, and only half a pair: the heart is rendered only when BOTH this and
   * `onToggleFavorite` are given, so a caller with no notion of favourites gets a
   * viewer with no favourite control rather than a dead one.
   */
  isFavorite?: (relativePath: string) => boolean;
  /**
   * Flips the favourite for one path.
   *
   * MUST NOT RESOLVE UNTIL `isFavorite` WOULD RETURN THE NEW ANSWER — that is the
   * contract this leans on. The viewer flips its own copy of the state the instant the
   * heart is clicked, because the write is a NAS-backed SQLite round trip and a reader
   * here is arrowing through a folder quickly. It then discards that local copy on
   * resolve and hands the glyph back to the predicate. A caller that resolves *before*
   * re-reading its list would make the heart flick back for one render.
   *
   * Rejecting is how a failed write is reported: the viewer restores the previous glyph
   * rather than leaving the click's intention on screen.
   */
  onToggleFavorite?: (relativePath: string) => Promise<boolean>;
  /**
   * The albums the `+` menu offers, and the plumbing to file a photo into one.
   *
   * ALL THREE OR NONE, exactly like the favourite pair above: the button is rendered
   * only when `albums`, `onAddToAlbum` and `albumIdsFor` are all given, so a caller
   * with no notion of albums gets a viewer without the control rather than a dead one.
   *
   * `albums` is the full list, held by the caller — the viewer does not fetch it. It
   * may be empty, and that is a meaningful state rather than a reason to hide the
   * button: the menu then offers only "New album", which is how a reader with no
   * albums yet makes their first one from the picture that prompted it.
   */
  albums?: ViewerAlbum[];
  /**
   * Which albums already hold a given photo, for the menu's ticks.
   *
   * A callback rather than a map, and it takes the path, because the viewer walks
   * hundreds of pictures and the answer differs per photo. The caller already holds
   * whatever it read, so this keeps no second copy to fall out of step with it.
   *
   * Returning `undefined` means "not known yet" — the menu shows the row without a
   * tick rather than asserting the photo is absent, which is the honest rendering
   * while a lookup is still in flight.
   */
  albumIdsFor?: (relativePath: string) => number[] | undefined;
  /**
   * Files the photo on the stage into an album.
   *
   * MUST NOT RESOLVE UNTIL `albumIdsFor` WOULD RETURN THE NEW ANSWER — the same
   * contract `onToggleFavorite` carries, and for the same reason: the menu drops its
   * optimistic tick when the promise resolves, so resolving early makes the tick flick
   * off for a render. Await your own re-read.
   *
   * Reject to report a failed write; the menu restores the previous tick and shows a
   * short message in the menu itself, which unlike the header has room for one.
   */
  onAddToAlbum?: (albumId: number, relativePath: string) => Promise<void>;
  /**
   * Makes a new album and files the photo into it, resolving to the album.
   *
   * Separate from `onAddToAlbum` because it is a different operation, not a special
   * case of one: it can fail on a duplicate name, which is a message about the text
   * the reader just typed rather than about the photo.
   *
   * Resolving to `{ ok: false, error }` reports a name clash inline. Rejecting is for
   * an unexpected failure.
   */
  onCreateAlbum?: (
    name: string,
    relativePath: string,
  ) => Promise<{ ok: true; album: ViewerAlbum } | { ok: false; error: string }>;
  /**
   * Scores the photographs in view and says which are worth keeping.
   *
   * OPTIONAL, and the Culling toggle appears only when it is supplied — a caller
   * without one gets exactly the viewer it had before.
   *
   * Expensive by contract: culling opens and decodes every file WHOLE, unlike the strip
   * which only rescales bytes the browser already fetched. On a large folder expect tens
   * of seconds, which is why switching the toggle on raises a busy overlay.
   *
   * Set-aside photographs are DIMMED IN THE STRIP, never removed from it. The arrows,
   * the counter and the slideshow still walk the whole set, so culling changes what the
   * strip LOOKS like and not what browsing means.
   */
  onCull?: (relativePaths: string[]) => Promise<ViewerCullOutcome>;
  /**
   * Reads one level of the photo archive (`""` is the root) for the Browse panel.
   *
   * OPTIONAL: the `Browse` pill appears only when it is supplied. Picking a photo in the
   * tree makes ITS FOLDER the viewer's set until the viewer closes -- whichever form the
   * caller opened it in. Pass a stable reference (a module-scope server action).
   */
  onBrowseFolder?: (relativePath: string) => Promise<FolderTreeListing>;
  /** Caller-supplied classes, merged last so they win. */
  className?: string;
}

/** The caller assembled the set. */
interface PhotoViewerSetProps extends PhotoViewerCommonProps {
  photos: ViewerPhoto[];
  folderPath?: never;
  onListFolder?: never;
  initialPhotoPath?: never;
  folderLabel?: string;
}

/** The viewer reads the folder itself. */
interface PhotoViewerFolderProps extends PhotoViewerCommonProps {
  photos?: never;
  /** The folder to browse, as a path from the photo root. */
  folderPath: string;
  /**
   * Reads the folder. Injected, so this component fetches nothing itself.
   *
   * PASS A STABLE REFERENCE — a module-scope server action, or one wrapped in
   * `useCallback`. The load effect depends on it, so an inline arrow defined in the
   * caller's render body is a new function every render and would re-read the folder in
   * a loop.
   */
  onListFolder: (folderPath: string) => Promise<ViewerFolderOutcome>;
  /**
   * Which photo opens first, as a path from the photo root.
   *
   * Matched against the listing rather than trusting an index, because the listing is
   * the only thing that knows the order — and a photo deleted since the caller drew it
   * falls back to the start of the folder rather than an empty stage.
   */
  initialPhotoPath?: string;
  /**
   * A friendlier name for the folder, shown above the file name.
   *
   * The archive's folder names carry a date and an event, so the caller usually has one.
   * Falls back to the last segment of `folderPath`.
   */
  folderLabel?: string;
}

export type PhotoViewerProps = PhotoViewerSetProps | PhotoViewerFolderProps;

/**
 * How many strip thumbnails may be downloading at once.
 *
 * The browser allows six connections to the app. Keeping thumbnails to three leaves the
 * rest for what the reader is doing -- the heart, the EXIF lookup, the next photo -- so
 * a strip filling in can never make the viewer feel hung. Which photos are in the strip
 * at all is `buildStripTiles` (two each side, the rest folded into "+n").
 */
const THUMBNAIL_CONCURRENCY = 3;

/** An empty set with a stable identity, for "nothing revealed yet". */
const NO_INDICES: ReadonlySet<number> = new Set();

/** The two selects share this, so the panel's controls cannot drift apart. */
const SELECT_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

/**
 * Stands in for `onCull` when the caller supplied none.
 *
 * Module scope, so it is a STABLE reference -- `useCulling` holds it in a `useCallback`
 * dependency, and an inline arrow would give that a new identity every render. Never
 * called: the toggle that would start a run is not rendered without a real `onCull`.
 */
const noCull = async () => ({ ok: false, error: "Culling is not available here." });

/** The header's pill controls share this, so the row reads as one family. */
const PILL_CLASS =
  "grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

export function PhotoViewer({
  photos: suppliedPhotos,
  folderPath,
  onListFolder,
  initialPhotoPath,
  folderLabel,
  photoUrl,
  thumbUrl = photoUrl,
  onClose,
  initialIndex,
  autoPlay = false,
  onPhotoDetails,
  isFavorite,
  onToggleFavorite,
  albums,
  albumIdsFor,
  onAddToAlbum,
  onCreateAlbum,
  onCull,
  onBrowseFolder,
  className = "",
}: PhotoViewerProps) {
  // The folder read's result. Unused when the caller supplied a set — `photos` below
  // picks whichever applies, so there is one list from here on and no branching in the
  // render.
  const [loadedPhotos, setLoadedPhotos] = useState<ViewerPhoto[]>([]);
  const [index, setIndex] = useState(() =>
    initialIndex !== undefined && initialIndex >= 0 ? initialIndex : 0,
  );
  const isFolderMode = folderPath !== undefined;
  // Only a folder read has a loading state. A caller-supplied set is already here, so
  // starting `true` would flash "Reading…" over photos that need no reading.
  const [isLoading, setIsLoading] = useState(isFolderMode);
  const [error, setError] = useState<string | undefined>(undefined);

  // Slideshow state. Options are NOT persisted — a freshly opened viewer always starts
  // from the defaults, so nobody wonders why tonight's slideshow inherited last month's
  // pace. `isPlaying` lives here rather than in the options because it is not a
  // preference, it is what the viewer is doing right now.
  const [options, setOptions] = useState<SlideshowOptions>(DEFAULT_SLIDESHOW_OPTIONS);
  const [isPlaying, setIsPlaying] = useState(autoPlay);

  // The capture details, keyed by path. A CACHE, not a single value: arrowing back to a
  // photo already inspected must not re-read its header over SMB, and the reader moves
  // back and forth constantly. `null` marks "asked, and there is nothing" so a second
  // look does not re-ask a file that has no EXIF.
  const [detailsByPath, setDetailsByPath] = useState<
    Record<string, ViewerPhotoDetails["details"] | null>
  >({});
  // Which path is being read right now, or `undefined`. A PATH rather than a boolean, so
  // the details line can tell "this photo is loading" from "some other photo is" — and
  // so a result arriving after the reader has moved on cannot leave a spinner behind.
  const [readingPath, setReadingPath] = useState<string | undefined>(undefined);
  // Which paths have already been ASKED about — the guard that stops a second read.
  //
  // A ref, and deliberately not derived from `detailsByPath`: the effect writes that
  // state, so depending on it would re-run the effect on every result and re-decide a
  // fetch already in flight. A ref is not a dependency, so the effect runs on a photo
  // change and nothing else.
  //
  // "Asked", not "answered", which is why this is written BEFORE the await rather than
  // alongside the result. A reader arrowing off a photo and straight back would
  // otherwise fire a second read for a request still in flight.
  const askedPathsRef = useRef<Set<string>>(new Set());

  // The heart's optimistic overrides, keyed by relative path.
  //
  // A MAP OF OVERRIDES rather than a copy of the favourites, because `isFavorite` stays
  // the source of truth: this holds only the paths this viewer has flipped and whose
  // effect has not yet come back through the caller's own state.
  const [favoriteOverrides, setFavoriteOverrides] = useState<Record<string, boolean>>({});
  const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);

  // Culling. A TOGGLE rather than a one-shot button: "Culling" is a way of looking at
  // the strip, which a reader turns on to see what is redundant and off to see the
  // folder as it is. The verdicts survive turning it off, so switching back on is free
  // -- only the first turn-on pays for the decode.
  // Which photograph's bytes have arrived on the stage.
  //
  // A PATH, not a boolean, for the same reason as `readingPath` below: these are
  // multi-megabyte reads off a NAS share, and the reader can page to the next photo
  // while one is still in flight. A bare `isLoading` flag would be cleared by whichever
  // image happened to finish, so the spinner would vanish from a photo that is still
  // blank. Comparing paths means the indicator always belongs to the photo on screen.
  //
  // Holds the LOADED path rather than the loading one so the initial mount is covered
  // without an effect: on first render nothing has loaded, which is exactly "still
  // loading" -- there is no moment where a fresh photo is wrongly treated as ready.
  const [loadedPath, setLoadedPath] = useState<string | undefined>(undefined);

  const [isCullOn, setIsCullOn] = useState(false);
  // The chunked runner: real progress and a cancel that stops actual work.
  // `onCull` is optional, so a caller without one gets a runner that is never started.
  const cullRun = useCulling(onCull ?? noCull);

  // The `+` menu: whether it is open, which albums this viewer has just filed the photo
  // into, and what to say if a write failed.
  //
  // `albumOverrides` is keyed by `"<albumId>|<path>"` and holds only the additions this
  // viewer has made whose effect has not yet come back through `albumIdsFor` — the same
  // shape and the same reasoning as `favoriteOverrides`. Filing is one-way here (the
  // menu adds; unfiling happens in the album, where the consequence is visible), so
  // this only ever holds `true`.
  // WHICH PHOTO the menu is open for, not a bare `isOpen` flag.
  //
  // That is what makes "the menu closes when you arrow to the next picture" derived
  // state rather than an effect that resets a boolean. The menu is about one
  // photograph -- it must not survive a change of subject, or it would show the
  // previous picture's ticks against the new one -- and storing the subject means the
  // rule is enforced by the render itself. The effect version also tripped
  // `react-hooks/set-state-in-effect`, correctly: it was a cascading render for
  // something that was never independent state.
  const [albumMenuPath, setAlbumMenuPath] = useState<string | undefined>(undefined);
  // Whether the EXIF panel is open. A BOOLEAN, not a path, unlike the album menu above:
  // the panel always describes the photo on the stage, so arrowing to the next picture
  // should refresh it rather than close it.
  const [isExifOpen, setIsExifOpen] = useState(false);
  // Whether the Note panel is open. A boolean for the same reason as EXIF: it follows
  // the photo on the stage.
  const [isNoteOpen, setIsNoteOpen] = useState(false);
  const [albumOverrides, setAlbumOverrides] = useState<Record<string, boolean>>({});
  const [albumBusyId, setAlbumBusyId] = useState<number | undefined>(undefined);
  const [albumError, setAlbumError] = useState<string | undefined>(undefined);
  // The inline "New album" field: `undefined` means the row is a button, a string means
  // it has become an input holding that draft.
  const [newAlbumName, setNewAlbumName] = useState<string | undefined>(undefined);
  const [isCreatingAlbum, setIsCreatingAlbum] = useState(false);

  const stripRef = useRef<HTMLDivElement>(null);

  // Photos the reader has opened out of a "+n" tile, by PATH. Paths rather than
  // indices so a caller that hands in a fresh-but-equal `photos` array does not fold
  // the strip back up. They stay shown for the life of the viewer.
  const [revealedPaths, setRevealedPaths] = useState<ReadonlySet<string>>(() => new Set());
  // Thumbnails whose bytes have arrived (or failed). Once here a slot keeps its
  // `<img>`, which the browser then serves from its cache if the slot remounts.
  const [doneThumbs, setDoneThumbs] = useState<ReadonlySet<string>>(() => new Set());
  const markThumbDone = useCallback((relativePath: string) => {
    setDoneThumbs((current) => {
      if (current.has(relativePath)) return current;
      const next = new Set(current);
      next.add(relativePath);
      return next;
    });
  }, []);

  // Full-size neighbour preloading is a desktop nicety: on a phone, ~5MB per
  // neighbour of mobile data is not worth a faster arrow press.
  const isCompact = useIsCompact();

  // Only for prefetching the journal link — this component never navigates.
  const router = useRouter();

  // Reads the folder once per folder. Skipped entirely for a caller-supplied set.
  //
  // The effect owns an `isStale` flag rather than an AbortController: the action is a
  // server call whose result we simply stop applying, and a reader who reopens on a
  // different folder must not see the first one's photos arrive late and win.
  useEffect(() => {
    if (folderPath === undefined || onListFolder === undefined) return;

    let isStale = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsLoading(true);
    setError(undefined);

    void onListFolder(folderPath).then((outcome) => {
      if (isStale) return;
      setIsLoading(false);

      if (!outcome.ok || outcome.photos === undefined) {
        setError(outcome.error ?? "Couldn't read that folder.");
        setLoadedPhotos([]);
        return;
      }

      setLoadedPhotos(outcome.photos);
      // Land on the photo the reader clicked. `findIndex` rather than trusting a
      // caller-supplied number, because the folder listing is the only thing that knows
      // the order — and a photo deleted since the card drew it simply is not found,
      // which falls back to the start of the folder.
      const found =
        initialPhotoPath === undefined
          ? -1
          : outcome.photos.findIndex((photo) => photo.relativePath === initialPhotoPath);
      setIndex(found >= 0 ? found : 0);
    });

    return () => {
      isStale = true;
    };
  }, [folderPath, initialPhotoPath, onListFolder]);

  // A folder the reader picked in the Browse panel. When set it WINS over both the
  // caller's set and the folder read above, and stays until the viewer closes -- the
  // reader went somewhere, and closing the panel is not a request to go back.
  const [browsed, setBrowsed] = useState<
    { folderPath: string; photos: ViewerPhoto[] } | undefined
  >(undefined);
  const [isBrowseOpen, setIsBrowseOpen] = useState(false);
  // The tree's opening state, captured when the panel opens so it starts expanded to the
  // photo then on the stage (see `openBrowse`).
  const [browseExpanded, setBrowseExpanded] = useState<string[]>([]);

  // One list from here on, whichever way it arrived.
  //
  // `useMemo` rather than `??` inline: for the folder case this is `loadedPhotos`
  // either way, but a caller that inlines its `photos` array gets a new reference every
  // render, and several effects below depend on the list.
  const photos = useMemo(
    () => browsed?.photos ?? suppliedPhotos ?? loadedPhotos,
    [browsed, suppliedPhotos, loadedPhotos],
  );

  const photo = photos[index];

  /**
   * Flips the Culling toggle.
   *
   * Turning it ON culls, but ONLY THE FIRST TIME -- the verdicts are kept when it is
   * turned off, so comparing the culled view against the plain one costs no second
   * decode of the folder. A cancelled run keeps whatever it judged, so turning the
   * toggle on again resumes nothing and re-shows what there is.
   */
  const toggleCull = useCallback(async () => {
    if (onCull === undefined) return;

    if (isCullOn) {
      setIsCullOn(false);
      return;
    }

    if (cullRun.verdicts !== undefined) {
      setIsCullOn(true);
      return;
    }

    if (photos.length === 0) return;

    // Shown as soon as the first chunk lands, rather than waiting for the whole run:
    // a reader who cancels partway still sees what was judged.
    setIsCullOn(true);
    await cullRun.start(photos.map((candidate) => candidate.relativePath));
  }, [cullRun, isCullOn, onCull, photos]);
  const hasPrevious = index > 0;
  const hasNext = index < photos.length - 1;

  // Which day this photograph belongs to, for the "My Journal" link.
  //
  // EXIF FIRST when it has been read, because the camera's own record beats a name.
  // Falling back to `photoJournalDate`'s name-based guess keeps the link working before
  // the details arrive and for a photo whose metadata was stripped — the same
  // precedence `readPhotoDetails` follows, deliberately in step so the link and the
  // details line can never claim two different days for one picture.
  const label =
    browsed !== undefined
      ? browsed.folderPath === ""
        ? "Photo archive"
        : (browsed.folderPath.split("/").pop() ?? browsed.folderPath)
      : (folderLabel ??
        (folderPath === undefined ? "" : (folderPath.split("/").pop() ?? folderPath)));
  const details = photo === undefined ? undefined : detailsByPath[photo.relativePath];
  const journalDate =
    details?.takenAtDate ?? photoJournalDate({ photoName: photo?.name, folderName: label });
  // Built once because the link and the prefetch must ask for the SAME url — a prefetch
  // of a url that differs by a query param warms nothing the click can use.
  const journalHref =
    journalDate === undefined
      ? undefined
      : `/modules/journal/calendar?scope=month&anchor=${journalDate}&date=${journalDate}`;

  // Reads the details for the photo on the stage, once per photo.
  //
  // Guarded on `askedPathsRef`, so arrowing back and forth over the same few pictures
  // makes no further calls — and neither does arrowing away from a photo and back while
  // its read is still in flight.
  //
  // NO `isStale` FLAG, unlike the folder read above, and that is deliberate rather than
  // an omission: every result is written under its OWN path, so a late arrival updates
  // the cache entry it belongs to instead of overwriting the current photo's. Discarding
  // it would be strictly worse — the reader who arrows back would find nothing there and
  // pay for the read again.
  useEffect(() => {
    if (photo === undefined || onPhotoDetails === undefined) return;

    const path = photo.relativePath;
    if (askedPathsRef.current.has(path)) return;
    askedPathsRef.current.add(path);

    setReadingPath(path);

    void onPhotoDetails(path)
      .then((outcome) => {
        // `null` for a failure as well as for a genuine absence: both mean "there is no
        // timestamp to show", the reader can do nothing about either, and caching the
        // failure stops a broken share being re-asked on every arrow key.
        setDetailsByPath((current) => ({ ...current, [path]: outcome.details ?? null }));
      })
      .catch(() => {
        setDetailsByPath((current) => ({ ...current, [path]: null }));
      })
      .finally(() => {
        // Cleared only if this read is still the one on screen, so a result arriving
        // after the reader has moved on cannot wipe the newer photo's spinner.
        setReadingPath((current) => (current === path ? undefined : current));
      });
  }, [photo, onPhotoDetails]);

  // Whether the heart is offered at all, and whether it is filled.
  //
  // Both props required, not either: a predicate with no toggle is a control that
  // cannot act, and a toggle with no predicate is one that cannot say what it did.
  const canFavorite =
    isFavorite !== undefined && onToggleFavorite !== undefined && photo !== undefined;
  const isPhotoFavorite =
    photo !== undefined && isFavorite !== undefined
      ? (favoriteOverrides[photo.relativePath] ?? isFavorite(photo.relativePath))
      : false;

  /**
   * Keeps the photo on the stage, or stops keeping it.
   *
   * DOES NOT PAUSE THE SLIDESHOW, unlike the arrows. Starring during a run is the one
   * case where the reader is saying "this one" *about* what the timer is doing, and
   * stopping the show would make the gesture cost them the thing they were enjoying.
   */
  const toggleFavorite = useCallback(async () => {
    if (photo === undefined || onToggleFavorite === undefined) return;

    const path = photo.relativePath;
    setIsTogglingFavorite(true);
    setFavoriteOverrides((current) => ({ ...current, [path]: !isPhotoFavorite }));
    try {
      await onToggleFavorite(path);
      // DROPPED rather than set to the resolved state. By the time this resolves the
      // caller has updated its own list, so the predicate is authoritative again — and
      // an override left behind would keep asserting this answer forever, outliving a
      // change made on another screen.
      setFavoriteOverrides((current) => {
        if (current[path] === undefined) return current;
        const settled = { ...current };
        delete settled[path];
        return settled;
      });
    } catch {
      // Put it back. Silent on purpose: this header has nowhere to print a message, and
      // a heart that springs back is itself legible as "that didn't take".
      setFavoriteOverrides((current) => {
        const reverted = { ...current };
        delete reverted[path];
        return reverted;
      });
    } finally {
      setIsTogglingFavorite(false);
    }
  }, [photo, onToggleFavorite, isPhotoFavorite]);

  // Whether the `+` menu is offered at all. All three props or none — a list with no
  // way to file into it is a menu that cannot act, and a filer with no list has nothing
  // to show. `albums` being EMPTY is fine and deliberate: the menu then offers only
  // "New album", which is how a first album gets made from the picture that prompted it.
  const canFileIntoAlbum =
    albums !== undefined &&
    albumIdsFor !== undefined &&
    onAddToAlbum !== undefined &&
    photo !== undefined;

  /** Which albums hold the photo on the stage, including this viewer's own additions. */
  const albumIdsForPhoto = useMemo(() => {
    if (photo === undefined || albumIdsFor === undefined) return new Set<number>();
    const known = albumIdsFor(photo.relativePath) ?? [];
    const ids = new Set(known);
    for (const [key, isIn] of Object.entries(albumOverrides)) {
      const [albumId, path] = key.split("|");
      if (path === photo.relativePath && isIn) ids.add(Number(albumId));
    }
    return ids;
  }, [photo, albumIdsFor, albumOverrides]);

  // Open only while the menu's subject is still the photo on the stage. Arrowing on
  // closes it with no effect and no extra render -- see `albumMenuPath` above.
  const isAlbumMenuOpen =
    photo !== undefined && albumMenuPath === photo.relativePath;

  /**
   * Opens or closes the menu for the photo currently on the stage.
   *
   * Toggling is computed against `isAlbumMenuOpen` -- what is actually on screen --
   * rather than against the raw `albumMenuPath`. Those differ whenever the stored path
   * is stale (a photo change, or a close this component did not perform), and comparing
   * against the raw value in that state would toggle the button into doing nothing
   * visible: it would clear a path that was already not showing a menu.
   */
  const toggleAlbumMenu = useCallback(() => {
    if (photo === undefined) return;
    setAlbumMenuPath(isAlbumMenuOpen ? undefined : photo.relativePath);
    // The inline create field and any error belong to one opening of the menu, so both
    // are cleared as it is toggled rather than lingering into the next one.
    setNewAlbumName(undefined);
    setAlbumError(undefined);
  }, [photo, isAlbumMenuOpen]);

  // A click anywhere else closes the menu.
  //
  // THREE THINGS HERE ARE DELIBERATE, and all three were bugs first.
  //
  // `click`, not `mousedown`. A `mousedown` listener fires BEFORE the button's own
  // `click` handler and unmounted the menu underneath the press, so the click landed
  // on nothing and every row in the dropdown appeared dead. The trade `mousedown`
  // bought (the menu closing a few milliseconds sooner when dismissing) is worth
  // nothing next to the menu not working at all.
  //
  // `closest("[data-album-menu]")`, not `ref.contains()`. Equivalent while the menu is
  // one subtree, but it keeps working if any part of it is ever portalled elsewhere,
  // which is exactly the kind of change that would silently reintroduce the fault.
  //
  // A capture-phase listener would also fire too early; this is the bubble phase on
  // purpose, so React's own handler has already run by the time we close.
  useEffect(() => {
    if (!isAlbumMenuOpen) return;
    function onDocumentClick(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target === null) return;

      // A target React has already unmounted is NOT an outside click.
      //
      // Clicking an album row ticks it, which re-renders that row -- so by the time the
      // click bubbles up here the original node can already be detached, and
      // `closest()` on a detached node returns null. That read as "clicked outside" and
      // closed the menu straight after a successful add, which then left `albumMenuPath`
      // pointing at a photo whose menu was shut: the next press of `+` toggled it back
      // to that same path and appeared to do nothing at all.
      if (!target.isConnected) return;

      if (target.closest("[data-album-menu]") == null) setAlbumMenuPath(undefined);
    }
    document.addEventListener("click", onDocumentClick);
    return () => document.removeEventListener("click", onDocumentClick);
  }, [isAlbumMenuOpen]);

  /**
   * Files the photo on the stage into an album.
   *
   * Optimistic, on the same contract as the heart: the tick appears at once, and the
   * override is DROPPED when the promise resolves so `albumIdsFor` becomes authoritative
   * again. Unlike the heart this has somewhere to print a failure, so it does.
   *
   * The menu STAYS OPEN after a successful add. Filing one picture into two albums is
   * ordinary, and closing would make the second one a fresh trip through the button.
   */
  const addToAlbum = useCallback(
    async (albumId: number) => {
      if (photo === undefined || onAddToAlbum === undefined) return;

      const path = photo.relativePath;
      const key = `${albumId}|${path}`;
      setAlbumError(undefined);
      setAlbumBusyId(albumId);
      setAlbumOverrides((current) => ({ ...current, [key]: true }));
      try {
        await onAddToAlbum(albumId, path);
        setAlbumOverrides((current) => {
          if (current[key] === undefined) return current;
          const settled = { ...current };
          delete settled[key];
          return settled;
        });
      } catch {
        setAlbumOverrides((current) => {
          const reverted = { ...current };
          delete reverted[key];
          return reverted;
        });
        setAlbumError("Couldn't add it to that album.");
      } finally {
        setAlbumBusyId(undefined);
      }
    },
    [photo, onAddToAlbum],
  );

  /**
   * Makes a new album from the menu and files the photo into it.
   *
   * INLINE rather than sending the reader to the Albums screen, which is the whole
   * point of the row: someone browsing a folder who wants a new album wants it for the
   * picture in front of them, and navigating away to make one loses both their place
   * in the folder and the photograph that prompted it.
   */
  const createAlbumInline = useCallback(async () => {
    if (photo === undefined || onCreateAlbum === undefined) return;
    const name = (newAlbumName ?? "").trim();
    if (name === "") return;

    setAlbumError(undefined);
    setIsCreatingAlbum(true);
    try {
      const result = await onCreateAlbum(name, photo.relativePath);
      if (!result.ok) {
        // A duplicate name. Reported in the menu, with the field kept so the reader can
        // edit what they typed rather than retype it.
        setAlbumError(result.error);
        return;
      }
      setNewAlbumName(undefined);
    } catch {
      setAlbumError("Couldn't create that album.");
    } finally {
      setIsCreatingAlbum(false);
    }
  }, [photo, onCreateAlbum, newAlbumName]);

  // Warms the journal route on hover/focus, a beat before the click.
  //
  // WHY THIS IS MANUAL rather than `<Link prefetch>`: Next prefetches a link when it
  // scrolls into the viewport, and this one never does that — it is inside a portal that
  // mounts already on screen, so the intersection observer has no crossing to see. The
  // result was a click that started the RSC fetch from cold and took seconds to paint.
  //
  // Hover rather than on mount, because the date changes with every photo: prefetching
  // eagerly would fire a fresh request for each picture someone arrows past. Next
  // dedupes and caches prefetches, so a wobbling cursor costs nothing.
  const prefetchJournal = useCallback(() => {
    if (journalHref !== undefined) router.prefetch(journalHref);
  }, [journalHref, router]);

  // Both manual steps stop the slideshow: taking hold of the arrows means looking at
  // this one properly, and a timer pulling the photo away two seconds later is the
  // opposite of what was asked.
  const goPrevious = useCallback(() => {
    setIsPlaying(false);
    setIndex((current) => (current > 0 ? current - 1 : current));
  }, []);

  const goNext = useCallback(() => {
    setIsPlaying(false);
    setIndex((current) => current + 1);
  }, []);

  const goTo = useCallback((target: number) => {
    setIsPlaying(false);
    setIndex(target);
  }, []);

  // ---- Browse: the folder tree. ----

  /** Opens the panel, expanded to the folder of the photo on the stage. */
  const openBrowse = useCallback(() => {
    setBrowseExpanded(photo === undefined ? [] : ancestorFolders(photo.relativePath, true));
    setIsBrowseOpen(true);
  }, [photo]);

  /**
   * A photo picked in the tree. Its folder becomes the set -- built from the listing the
   * tree already has, so no second read -- and the stage lands on the one clicked.
   *
   * Culling is switched off and its verdicts dropped: they judged the previous set, and
   * dimming thumbnails in a different folder by them would be a claim about photographs
   * nobody measured.
   */
  const pickBrowsedPhoto = useCallback(
    (folder: string, photoNames: string[], photoName: string) => {
      const nextPhotos = photoNames.map((name) => ({
        name,
        relativePath: joinArchivePath(folder, name),
      }));
      setBrowsed({ folderPath: folder, photos: nextPhotos });
      setIndex(Math.max(0, photoNames.indexOf(photoName)));
      setIsPlaying(false);
      setIsCullOn(false);
      cullRun.reset();
      // On a phone the panel covers the stage, so picking a photo has to reveal it.
      if (isCompact) setIsBrowseOpen(false);
    },
    [cullRun, isCompact],
  );

  // ---- Zoom and pan. ----
  //
  // Stored WITH THE PATH it belongs to, so moving to another photo resets to fit with no
  // effect: a zoom whose path is not the photo on the stage simply reads as 1.
  const [zoomState, setZoomState] = useState<{ path: string; zoom: number; pan: PanOffset }>({
    path: "",
    zoom: MIN_ZOOM,
    pan: { x: 0, y: 0 },
  });
  const isZoomForPhoto = photo !== undefined && zoomState.path === photo.relativePath;
  const zoom = isZoomForPhoto ? zoomState.zoom : MIN_ZOOM;
  const pan = isZoomForPhoto ? zoomState.pan : { x: 0, y: 0 };
  const stageImageRef = useRef<HTMLImageElement>(null);

  /** The picture's fitted size on the stage -- layout size, which a transform ignores. */
  const fittedSize = useCallback(() => {
    const image = stageImageRef.current;
    return { width: image?.offsetWidth ?? 0, height: image?.offsetHeight ?? 0 };
  }, []);

  /** Sets the zoom for the photo on the stage, re-clamping the pan to the new overhang. */
  const applyZoom = useCallback(
    (nextZoom: (current: number) => number) => {
      if (photo === undefined) return;
      const path = photo.relativePath;
      setZoomState((current) => {
        const currentZoom = current.path === path ? current.zoom : MIN_ZOOM;
        const currentPan = current.path === path ? current.pan : { x: 0, y: 0 };
        const zoomed = nextZoom(currentZoom);
        return { path, zoom: zoomed, pan: clampPan(currentPan, zoomed, fittedSize()) };
      });
    },
    [photo, fittedSize],
  );

  const zoomIn = useCallback(() => applyZoom((z) => stepZoom(z, "in")), [applyZoom]);
  const zoomOut = useCallback(() => applyZoom((z) => stepZoom(z, "out")), [applyZoom]);
  const zoomReset = useCallback(() => applyZoom(() => MIN_ZOOM), [applyZoom]);

  // Ctrl+wheel (and a trackpad pinch, which browsers report as Ctrl+wheel) zooms the
  // photo instead of the page. A NATIVE listener because React's `onWheel` is passive
  // and cannot `preventDefault` the browser's own page zoom.
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const stage = stageRef.current;
    if (stage === null) return;
    function onWheel(event: WheelEvent) {
      if (!event.ctrlKey) return;
      event.preventDefault();
      applyZoom((z) => wheelZoom(z, event.deltaY));
    }
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [applyZoom]);

  // Drag to pan while zoomed. Pointer events, so a mouse and a finger behave the same.
  // The drag itself is a ref (read only in handlers); `isPanning` is the render-visible
  // half, which turns the transform's easing off so the picture tracks the pointer.
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; from: PanOffset }>(
    undefined,
  );
  const [isPanning, setIsPanning] = useState(false);
  const onPanStart = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (zoom <= MIN_ZOOM) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        from: pan,
      };
      setIsPanning(true);
    },
    [zoom, pan],
  );
  const onPanMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (drag === undefined || drag.pointerId !== event.pointerId || photo === undefined) return;
      const path = photo.relativePath;
      const moved = {
        x: drag.from.x + (event.clientX - drag.startX),
        y: drag.from.y + (event.clientY - drag.startY),
      };
      setZoomState((current) =>
        current.path === path
          ? { ...current, pan: clampPan(moved, current.zoom, fittedSize()) }
          : current,
      );
    },
    [photo, fittedSize],
  );
  const onPanEnd = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = undefined;
    setIsPanning(false);
  }, []);

  // Bound on the document, not a focused element: the viewer is opened by clicking a
  // button elsewhere, so there is no reliable focus target and the arrow keys have to
  // work without the reader clicking the stage first.
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      // Typing in a field is not a viewer shortcut. Without this, naming a new album
      // meant `f` toggled the favourite and an arrow key moved to another photograph
      // -- which also unmounted the field, since the menu belongs to one photo.
      const target = event.target as HTMLElement | null;
      if (
        target !== null &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      // Escape backs out one layer: an open Browse panel first, then the viewer.
      if (event.key === "Escape") {
        if (isBrowseOpen) setIsBrowseOpen(false);
        else onClose();
      } else if (
        // Zoom: `+`/`=` in, `-` out, `0` back to fit. Modifier-free, so Ctrl+`+` stays
        // the browser's own page zoom.
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        (event.key === "+" || event.key === "=" || event.key === "-" || event.key === "0")
      ) {
        if (event.key === "-") zoomOut();
        else if (event.key === "0") zoomReset();
        else zoomIn();
      } else if (event.key === "ArrowLeft") goPrevious();
      else if (event.key === "ArrowRight") {
        // Guarded here rather than inside `goNext`, which the timer also calls.
        if (index < photos.length - 1) goNext();
      } else if (event.key === "f" || event.key === "F") {
        // `F` keeps the photo. Worth a binding because the whole point of the shortcut
        // is starring WITHOUT breaking the browse — reaching for the header button
        // means leaving the arrows, which is the flow this avoids.
        //
        // Modifier-free only: Ctrl/Cmd+F is the browser's find, and swallowing it here
        // would be taking a key that is not ours. Ignored when the caller passed no
        // favourite props, so the key is inert rather than silently doing nothing.
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (!canFavorite || isTogglingFavorite) return;
        void toggleFavorite();
      } else return;
      event.preventDefault();
    }

    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [
    onClose,
    goPrevious,
    goNext,
    index,
    photos.length,
    canFavorite,
    isTogglingFavorite,
    toggleFavorite,
    isBrowseOpen,
    zoomIn,
    zoomOut,
    zoomReset,
  ]);

  // The page behind must not scroll while the viewer is up — on a phone a swipe would
  // otherwise move the page underneath instead of doing nothing.
  // Shared and counted with `Modal`'s lock (see body-scroll-lock.ts).
  useBodyScrollLock();

  // The slideshow timer. One `setTimeout` keyed on the index rather than a repeating
  // interval, so every photo — including one arrived at by hand — gets a full interval,
  // and there is no long-lived schedule to drift out of step with what is on screen.
  //
  // It advances with `setIndex` directly, NOT `goNext`, which pauses on purpose: a timer
  // that paused itself would show exactly two photos.
  useEffect(() => {
    if (!isPlaying || photos.length === 0) return;

    // The last photo ends the run rather than wrapping: leaving it going finishes on a
    // still picture instead of looping all evening.
    if (index >= photos.length - 1) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsPlaying(false);
      return;
    }

    const timer = window.setTimeout(() => setIndex(index + 1), slideshowIntervalMs(options));
    return () => window.clearTimeout(timer);
  }, [isPlaying, index, photos.length, options]);

  // Keeps the current thumbnail in view. Needed because the index also moves on its own
  // during a slideshow, and a strip that stayed put would show the reader a row of
  // thumbnails unrelated to the photo on the stage. `block: "nearest"` so it scrolls the
  // strip and never the page.
  useEffect(() => {
    const active = stripRef.current?.querySelector<HTMLElement>("[data-active='true']");
    active?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [index]);

  // Whether the photograph ON SCREEN is still arriving. Compared by path, so paging to
  // a neighbour while a read is in flight moves the indicator with the reader instead of
  // leaving it on the photo they have left.
  const isStageLoading = photo !== undefined && loadedPath !== photo.relativePath;

  // ---- The strip: which tiles, and which thumbnails may download now. ----
  //
  // ALL DERIVED, NO EFFECT. A thumbnail's `<img>` gets a `src` only when it is done or
  // in `startableThumbs`; a slot without one shows a spinner. So the queue is just
  // "the nearest THUMBNAIL_CONCURRENCY not-yet-done paths", recomputed each render:
  // a thumbnail landing (`markThumbDone`) frees a place and the next one starts.
  //
  // MAIN PHOTO FIRST: while the stage is loading nothing new starts, so the photo the
  // reader is looking at never shares the connection with its own strip.
  const revealedIndices = useMemo(() => {
    if (revealedPaths.size === 0) return NO_INDICES;
    const indices = new Set<number>();
    photos.forEach((candidate, candidateIndex) => {
      if (revealedPaths.has(candidate.relativePath)) indices.add(candidateIndex);
    });
    return indices;
  }, [photos, revealedPaths]);
  const stripTiles = useMemo(
    () => buildStripTiles(photos.length, index, revealedIndices),
    [photos.length, index, revealedIndices],
  );
  const pendingThumbs = useMemo(() => {
    const shown = stripTiles.flatMap((tile) => (tile.kind === "photo" ? [tile.index] : []));
    return nearestFirst(shown, index)
      .map((shownIndex) => photos[shownIndex].relativePath)
      .filter((relativePath) => !doneThumbs.has(relativePath));
  }, [stripTiles, index, photos, doneThumbs]);
  const startableThumbs = useMemo(
    () => new Set(isStageLoading ? [] : pendingThumbs.slice(0, THUMBNAIL_CONCURRENCY)),
    [isStageLoading, pendingThumbs],
  );
  const isStripBusy = pendingThumbs.length > 0;

  /** Opens the batch of a "+n" run nearest the current photo. */
  const revealRun = useCallback(
    (run: { start: number; end: number }) => {
      const opened = revealFromRun(run, index, STRIP_REVEAL_BATCH);
      setRevealedPaths((current) => {
        const next = new Set(current);
        for (const openedIndex of opened) {
          const candidate = photos[openedIndex];
          if (candidate !== undefined) next.add(candidate.relativePath);
        }
        return next;
      });
    },
    [index, photos],
  );

  // Full-size preload of the next and previous photo, so an arrow press is instant.
  //
  // LAST IN LINE: only once the stage has loaded AND the strip has nothing pending, so
  // it never competes with either. Desktop only (see `isCompact`). Not cancelled on
  // cleanup -- it starts only when idle, so it cannot pile up, and a finished download
  // is what the stage then reads from the browser's cache.
  const nextPath = photos[index + 1]?.relativePath;
  const previousPath = photos[index - 1]?.relativePath;
  const shouldPreload = !isCompact && !isStageLoading && !isStripBusy;
  useEffect(() => {
    if (!shouldPreload) return;
    for (const relativePath of [nextPath, previousPath]) {
      if (relativePath === undefined) continue;
      const image = new Image();
      image.decoding = "async";
      image.src = photoUrl(relativePath);
    }
  }, [shouldPreload, nextPath, previousPath, photoUrl]);

  // The EXIF rows for the photo on the stage, off the `details` derived above -- the
  // same cache entry the details line and the journal link already read, so the panel
  // cannot show one photo's tags beside another's date.
  //
  // Derived rather than held in state, so the panel FOLLOWS the reader: arrow to the
  // next picture with it open and it redraws with that photo's tags as soon as they
  // land. `null` in the cache means "asked, and there is nothing there".
  const exifTags = details?.exifTags;
  // Offered only when there is something to show. An `EXIF` button that opened three
  // empty tabs would be a control that cannot act -- the same reasoning the heart and
  // the album `+` follow above.
  const canShowExif = exifTags !== undefined && exifTags.length > 0;
  // `details === undefined` is "not read yet", which is NOT the same as "no metadata" --
  // so the panel must not close itself while a read is in flight. It closes only once
  // this photograph's details have landed and carry no tags.
  const hasNoExif = details !== undefined && !canShowExif;

  // Closes the EXIF panel when the reader arrows onto a photograph that has none.
  //
  // Without this the flag stays set, the dialog silently vanishes for the picture with
  // no metadata, and then REAPPEARS on the next one that has some -- a dialog opening
  // itself, from the reader's point of view. Closing it is the honest behaviour: they
  // asked to see this photograph's EXIF, and this photograph has none.
  // During render, not in an effect: React re-renders immediately on a setState
  // from a component's own render body and never commits the intermediate
  // result, so the dialog is simply never painted open over a photograph with
  // no EXIF. The effect version painted it, then closed it.
  if (isExifOpen && hasNoExif) setIsExifOpen(false);

  // The note for the photo on the stage, and the same self-closing rule as EXIF: arrow
  // onto a picture with no note and the panel closes rather than showing nothing.
  const note = photo?.note ?? "";
  if (isNoteOpen && note === "") setIsNoteOpen(false);

  // Mounted into document.body via a portal, NOT inline where it is used: `fixed
  // inset-0 z-50` is only as good as its stacking context, and rendered inside a card
  // this would come out behind the app's own `z-40` header. The `document` guard covers
  // the server render, where there is no body to portal into.
  if (typeof document === "undefined") return null;

  // The caption the caller wants, falling back to the file name a folder browse has.
  const caption = photo?.caption ?? photo?.name ?? "";
  const subcaption = photo?.subcaption ?? (label === "" ? undefined : label);

  return createPortal(
    <>
      <div
        // `no-print`: a printed page is the page, not a screen overlay. Fully opaque
        // rather than a translucent scrim — this is a photo viewer, and the page showing
        // through behind a picture is a distraction rather than useful context.
        className={`no-print fixed inset-0 z-50 flex flex-col bg-black ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={label === "" ? "Photograph" : `Photos in ${label}`}
      >
        {/* The header carries its own opaque background: the app's `z-40` bar sits exactly
            here, and at anything less than opaque its nav links read straight through.

            `relative z-10` puts it ABOVE the stage below. Both are children of the same
            flex column with no ordering between them, and the stage is `relative` -- so
            it makes a stacking context that, coming later in DOM order, painted over this
            one. The album dropdown overflows the header's box, so it was being clipped
            behind the picture frame. Local ordering inside this portal only; the portal
            itself is the thing at `z-50`. */}
        <div className="relative z-10 flex items-start justify-between gap-3 bg-black px-4 py-3 text-white">
          <div className="min-w-0">
            {subcaption !== undefined && (
              <p className="truncate text-sm text-white/60">{subcaption}</p>
            )}
            <p className="truncate font-mono text-sm">{caption}</p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {/* Keeps the photo on the stage. First of the header controls because it is
                the only one that CHANGES something — the others navigate, count or close.

                Not the app's `Button`: this header is opaque black, where `Button`'s
                `secondary` variant is paper-on-paper with a `--line` shadow and reads as a
                pale slab rather than a control. The `bg-white/10` pill is what keeps the
                header's controls one family.

                Stays visible at every width, unlike the `n / total` counter: a control the
                reader acts with outranks a figure the thumbnail strip already tells them. */}
            {canFavorite && (
              <button
                type="button"
                onClick={() => void toggleFavorite()}
                disabled={isTogglingFavorite}
                // `aria-pressed` rather than a changing label alone: this is one toggle in
                // two states, not two different buttons, and a screen reader should hear
                // the state on the same control.
                aria-pressed={isPhotoFavorite}
                aria-label={isPhotoFavorite ? "Remove from favorites" : "Mark as favorite"}
                title={isPhotoFavorite ? "Remove from favorites (F)" : "Mark as favorite (F)"}
                className={`${PILL_CLASS} disabled:opacity-60`}
              >
                {/* Outline vs solid is what carries the state, which is why both glyphs
                    stay hand-drawn — see ALWAYS_CLASSIC in tree-icons.tsx. No `SlotIcon`:
                    this is a state glyph on a toggle, not a mark for a PLACE.

                    `text-brass` and not the home card's `text-brass-dark`, which against
                    black is too near the background to read. */}
                <TreeIcon
                  name={isPhotoFavorite ? "heart-filled" : "heart"}
                  className={`h-5 w-5 ${isPhotoFavorite ? "text-brass" : ""}`}
                />
              </button>
            )}

            {/* Files this photograph into an album.

                Second in the row, after the heart: both are controls that CHANGE
                something, and they belong together ahead of the ones that navigate.

                `plus` rather than an album glyph, and deliberately no icon slot -- this
                is a row action on a toolbar, not a mark for a PLACE, so it stays
                hand-drawn like the heart beside it (see ALWAYS_CLASSIC in
                tree-icons.tsx).

                The menu is positioned INSIDE the viewer's own portal, which already owns
                `z-50`. It therefore needs no z-index of its own and cannot fight the
                app's shell surfaces or a Modal -- see design.md, "Adding a UI element to
                the shell". */}
            {/* The Culling toggle. A pressed-state pill rather than a one-shot button,
                because "Culling" is a WAY OF LOOKING at the strip that stays on until
                it is turned off -- `aria-pressed` is what tells a screen reader that. */}
            {onCull !== undefined && (
              <button
                type="button"
                onClick={() => void toggleCull()}
                disabled={cullRun.isCulling || photos.length === 0}
                aria-pressed={isCullOn}
                aria-label={isCullOn ? "Stop culling" : "Cull these photographs"}
                title={
                  isCullOn
                    ? cullRun.keeperCount === undefined
                      ? "Culling"
                      : `${cullRun.keeperCount} of ${cullRun.examined} worth keeping — click to show all`
                    : "Dim the photographs not worth keeping"
                }
                className={`${PILL_CLASS} disabled:opacity-60 ${
                  isCullOn ? "bg-white/90 text-black hover:bg-white" : ""
                }`}
              >
                <TreeIcon name="magic" className="h-5 w-5" />
              </button>
            )}

            {canFileIntoAlbum && (

              <div data-album-menu className="relative">
                <button
                  type="button"
                  onClick={toggleAlbumMenu}
                  aria-haspopup="menu"
                  aria-expanded={isAlbumMenuOpen}
                  aria-label="Add to album"
                  title="Add to album"
                  className={PILL_CLASS}
                >
                  <TreeIcon name="plus" className="h-5 w-5" />
                </button>

                {isAlbumMenuOpen && (
                  /* `right-0` so it hangs from the button's right edge and cannot run off
                     the screen on a phone, where this sits near the viewport edge.
                     `max-h` plus scrolling because the album list is unbounded, and
                     `w-64` caps it well inside a 390px screen. */
                  <div
                    role="menu"
                    className="absolute right-0 top-12 z-20 w-64 overflow-hidden rounded-lg border border-white/15 bg-neutral-900 text-white shadow-2xl ring-1 ring-black/50"
                  >
                    <p className="border-b border-white/10 px-3 py-2 text-xs uppercase tracking-wide text-white/50">
                      Add to album
                    </p>

                    {/* Capped against the VIEWPORT, not a fixed 16rem: the menu hangs
                        from a header about 56px down, so on a landscape phone (~390px
                        tall) a fixed cap plus the create row and an error line would run
                        off the bottom of the screen with no way to reach the last album.
                        `50dvh` leaves room for both and shrinks with the window. */}
                    <div className="max-h-[50dvh] overflow-y-auto">
                      {albums.length === 0 ? (
                        <p className="px-3 py-3 text-sm text-white/60">
                          No albums yet &mdash; make the first one below.
                        </p>
                      ) : (
                        albums.map((album) => {
                          const isIn = albumIdsForPhoto.has(album.id);
                          return (
                            <button
                              key={album.id}
                              type="button"
                              role="menuitem"
                              // Already filed: the row stays visible and reads as done
                              // rather than disappearing, so the menu answers "which
                              // albums is this in" as well as offering the ones it is not.
                              disabled={isIn || albumBusyId !== undefined}
                              onClick={() => void addToAlbum(album.id)}
                              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm transition-colors hover:bg-white/10 disabled:cursor-default disabled:hover:bg-transparent"
                            >
                              <span
                                aria-hidden="true"
                                className={`w-4 shrink-0 text-center ${isIn ? "text-brass" : "text-transparent"}`}
                              >
                                &#10003;
                              </span>
                              <span className={`truncate ${isIn ? "text-white/50" : ""}`}>
                                {album.name}
                              </span>
                              {albumBusyId === album.id && (
                                <span className="ml-auto shrink-0 text-xs text-white/50">
                                  &hellip;
                                </span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>

                    {/* The way to a NEW album, without leaving the picture. Only offered
                        when the caller supplied `onCreateAlbum`; a caller that wants a
                        read-only picker simply omits it. */}
                    {onCreateAlbum !== undefined && (
                      <div className="border-t border-white/10">
                        {newAlbumName === undefined ? (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => setNewAlbumName("")}
                            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-brass transition-colors hover:bg-white/10"
                          >
                            <TreeIcon name="plus" className="h-4 w-4 shrink-0" />
                            Create a new album&hellip;
                          </button>
                        ) : (
                          <form
                            onSubmit={(event) => {
                              event.preventDefault();
                              void createAlbumInline();
                            }}
                            className="flex flex-col gap-2 p-3"
                          >
                            <input
                              type="text"
                              value={newAlbumName}
                              onChange={(event) => setNewAlbumName(event.target.value)}
                              // Escape backs out of the field rather than closing the
                              // whole viewer -- the document handler would otherwise read
                              // it as "close the photo", which is two steps too many.
                              onKeyDown={(event) => {
                                if (event.key === "Escape") {
                                  event.stopPropagation();
                                  setNewAlbumName(undefined);
                                  setAlbumError(undefined);
                                }
                              }}
                              autoFocus
                              maxLength={120}
                              placeholder="Album name"
                              aria-label="New album name"
                              className="w-full rounded border border-white/20 bg-black/40 px-2 py-1.5 text-sm text-white placeholder:text-white/40 focus:border-brass focus:outline-none"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setNewAlbumName(undefined);
                                  setAlbumError(undefined);
                                }}
                                className="rounded px-2 py-1 text-xs text-white/60 hover:text-white"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={isCreatingAlbum || newAlbumName.trim() === ""}
                                className="rounded bg-brass px-2 py-1 text-xs font-medium text-black disabled:opacity-50"
                              >
                                {isCreatingAlbum ? "Creating…" : "Create & add"}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    )}

                    {albumError !== undefined && (
                      <p className="border-t border-white/10 px-3 py-2 text-xs text-red-300">
                        {albumError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Everything the photograph's header says about itself.

                A TEXT pill rather than a glyph, and deliberately no icon slot: this opens
                a dialog ABOUT the current photo, so it marks no PLACE in the app -- see
                coding-guide.md, "Icons: use a slot, not a bare glyph name". It borrows the
                "My Journal" link's shape below for exactly that reason; the two are the
                header's text controls and should read as a pair.

                Third in the row, after the controls that CHANGE something (the heart, the
                album `+`) and before the ones that navigate away.

                Hidden entirely when the photograph carries no EXIF -- a scan, a
                screenshot, an editor's re-save. The alternative is a button that opens
                three empty tabs, which is a control that cannot act. */}
            {/* Opens the folder tree beside the stage. A TEXT pill with no icon slot, for
                the same reason as `EXIF` beside it: it opens a panel inside this viewer and
                marks no PLACE in the app. `aria-pressed` because it is a panel that stays
                open until closed, not a one-shot action. */}
            {onBrowseFolder !== undefined && (
              <button
                type="button"
                onClick={() => (isBrowseOpen ? setIsBrowseOpen(false) : openBrowse())}
                aria-pressed={isBrowseOpen}
                title="Browse the photo archive's folders"
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                  isBrowseOpen
                    ? "bg-white/90 text-black hover:bg-white"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                Browse
              </button>
            )}

            {canShowExif && (
              <button
                type="button"
                onClick={() => setIsExifOpen(true)}
                title="Show this photograph's EXIF data"
                className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                EXIF
              </button>
            )}

            {/* Beside EXIF and drawn the same way: a panel inside this viewer, not a
                place, so a plain button and no icon slot. Only when there is a note. */}
            {note !== "" && (
              <button
                type="button"
                onClick={() => setIsNoteOpen(true)}
                title="Show the note about this photograph"
                className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Note
              </button>
            )}

            {/* Opens the journal's calendar on the day this photograph was taken, with
                that day selected — so a picture found by browsing leads to what was
                written about it.

                A plain `<Link>` rather than the app's `Button`, for the reason the heart
                above documents. Same tab on purpose: the destination is somewhere to READ,
                not a glance, and Ctrl/middle-click still gives a second tab. The cost is
                real and known — the viewer holds no URL state, so Back returns to the page
                behind it rather than to this photo.

                Only offered when a date could be established. A link that opened the
                journal on a guessed day would be worse than none. */}
            {journalHref !== undefined && (
              <Link
                href={journalHref}
                // `onMouseEnter` for a cursor, `onFocus` for a keyboard — tabbing to the
                // link is the same declaration of intent as hovering it. `onTouchStart`
                // covers the phone, where there is no hover at all: it fires on
                // finger-down, which buys the tens of milliseconds before the tap
                // completes.
                onMouseEnter={prefetchJournal}
                onFocus={prefetchJournal}
                onTouchStart={prefetchJournal}
                title={`Open the journal for ${journalDate}`}
                className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                My Journal
              </Link>
            )}

            {photos.length > 0 && (
              // Hidden on a phone: with the journal link beside it, the counter is the
              // thing that can go — which photo of how many is a nicety, and the
              // thumbnail strip below says the same thing.
              <span className="text-xs text-white/60 max-lg:hidden">
                {index + 1} / {photos.length}
              </span>
            )}
            {/* Large tap target: this is the primary way out on a phone, where there is no
                Escape key and the stage covers the screen. */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className={`${PILL_CLASS} text-xl leading-none`}
            >
              &times;
            </button>
          </div>
        </div>

        {/* The body: the Browse panel (when open) beside the stage-and-strip column.
            `relative` so on a phone the panel can cover the column instead of squeezing
            it -- 390px cannot hold a tree and a photograph side by side. */}
        <div className="relative flex min-h-0 flex-1">
          {isBrowseOpen && onBrowseFolder !== undefined && (
            <aside
              aria-label="Browse folders"
              className="flex w-72 shrink-0 flex-col border-r border-white/10 bg-neutral-950 text-white max-lg:absolute max-lg:inset-0 max-lg:z-20 max-lg:w-full max-lg:border-r-0"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-3 py-2">
                <p className="text-xs uppercase tracking-wide text-white/50">Photo archive</p>
                <button
                  type="button"
                  onClick={() => setIsBrowseOpen(false)}
                  aria-label="Close the folder tree"
                  className="grid h-8 w-8 place-items-center rounded-full text-lg leading-none text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  &times;
                </button>
              </div>
              <PhotoFolderTree
                onListFolder={onBrowseFolder}
                initialExpanded={browseExpanded}
                selectedPath={photo?.relativePath}
                onSelectPhoto={pickBrowsedPhoto}
                className="min-h-0 flex-1 overflow-y-auto py-1"
              />
            </aside>
          )}

          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* The stage. `min-h-0` is what lets it shrink instead of pushing the strip off the
            bottom — a flex child's default `min-height: auto` would let a tall photo win
            the argument with the thumbnails. `overflow-hidden` keeps a zoomed picture
            inside the stage rather than over the strip. */}
        <div
          ref={stageRef}
          className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-2"
        >
          {isLoading ? (
            <p className="text-sm text-white/60">Reading the folder…</p>
          ) : error !== undefined ? (
            <p className="max-w-md text-center text-sm text-red-300">{error}</p>
          ) : photo === undefined ? (
            <p className="text-sm text-white/60">There are no photographs to show.</p>
          ) : (
            <>
              {/* Keyed on the path so React remounts the image when the photo changes,
                  which is what lets a CSS entry animation run again. Without the key the
                  same element would swap its `src` and no transition would play. */}
              {/* The zoom/pan layer. The transform lives HERE, not on the `<img>`: the
                  slideshow's entry animations run on the image with `fill-mode: both`,
                  which would override an inline transform on the same element. Scaling
                  this full-stage box about its centre scales the centred photo about
                  its own centre. Pointer handlers pan only while zoomed; at fit the
                  layer is inert and a swipe does nothing new. */}
              <div
                className={`absolute inset-0 flex items-center justify-center px-2 ${
                  zoom > MIN_ZOOM ? "cursor-grab touch-none active:cursor-grabbing" : ""
                }`}
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  transition: isPanning ? "none" : "transform 120ms ease-out",
                }}
                onPointerDown={onPanStart}
                onPointerMove={onPanMove}
                onPointerUp={onPanEnd}
                onPointerCancel={onPanEnd}
                onDoubleClick={() => (zoom > MIN_ZOOM ? zoomReset() : zoomIn())}
              >
              {/* eslint-disable-next-line @next/next/no-img-element -- the bytes come from
                  our own session-gated route over a NAS share, not a static asset
                  next/image can optimize. */}
              <img
                ref={stageImageRef}
                draggable={false}
                key={photo.relativePath}
                src={photoUrl(photo.relativePath)}
                alt={caption}
                // Ahead of the strip in the browser's queue; the strip also waits for
                // this to land before it starts (see `startableThumbs`).
                fetchPriority="high"
                // Hidden rather than unmounted while the bytes are in flight: the
                // element has to be mounted for the browser to fetch it at all, and
                // `visibility` keeps it out of sight without cancelling the request.
                // `opacity` would also work, but the entry animation in
                // `effectClass` animates opacity -- overriding it here would fight the
                // fade the photo is supposed to arrive with.
                className={`max-h-full max-w-full object-contain ${effectClass(options.effect)} ${
                  isStageLoading ? "invisible" : ""
                }`}
                // The read is the slow half of opening a photograph, so the indicator
                // ends here rather than when the folder listing returned. `onError`
                // too -- a photo whose bytes fail must not spin forever, and the
                // broken-image glyph is a truer answer than an endless wait.
                onLoad={() => setLoadedPath(photo.relativePath)}
                onError={() => setLoadedPath(photo.relativePath)}
              />
              </div>

              {/* Zoom controls, bottom-right of the stage: out, the level (click to fit),
                  in. Text glyphs, not icon slots -- these are state controls on the
                  stage, not marks for a place. Clear of the right-hand arrow, which sits
                  at mid-height. */}
              <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-full bg-black/60 p-1 text-white ring-1 ring-white/15">
                <button
                  type="button"
                  onClick={zoomOut}
                  disabled={zoom <= MIN_ZOOM}
                  aria-label="Zoom out"
                  title="Zoom out (−)"
                  className="grid h-9 w-9 place-items-center rounded-full text-xl leading-none transition-colors hover:bg-white/15 disabled:opacity-40 disabled:hover:bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  &minus;
                </button>
                <button
                  type="button"
                  onClick={zoomReset}
                  title="Fit to screen (0)"
                  aria-label={`Zoom ${zoomPercentLabel(zoom)} — fit to screen`}
                  className="min-w-12 rounded-full px-1 py-1.5 text-xs tabular-nums transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {zoomPercentLabel(zoom)}
                </button>
                <button
                  type="button"
                  onClick={zoomIn}
                  disabled={zoom >= MAX_ZOOM}
                  aria-label="Zoom in"
                  title="Zoom in (+)"
                  className="grid h-9 w-9 place-items-center rounded-full text-xl leading-none transition-colors hover:bg-white/15 disabled:opacity-40 disabled:hover:bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  +
                </button>
              </div>

              {/* Only while this photograph's bytes are in flight. Absolute, so it
                  neither moves the centred image nor changes the stage's height.

                  A spinner AND a word: on a phone over SMB a cold read can take several
                  seconds, and a bare black stage reads as a broken viewer rather than a
                  slow one. */}
              {isStageLoading && (
                <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3">
                  <span
                    className="h-8 w-8 animate-spin rounded-full border-2 border-white/25 border-t-white/80"
                    aria-hidden="true"
                  />
                  <span className="text-sm text-white/60" aria-live="polite">
                    Loading the photograph…
                  </span>
                </span>
              )}

              {hasPrevious && <NavButton side="left" label="Previous photo" onClick={goPrevious} />}
              {hasNext && <NavButton side="right" label="Next photo" onClick={goNext} />}
            </>
          )}
        </div>

        {/* The lower half: details, thumbnails, then the slideshow panel. All `shrink-0` so
            the stage above is the part that gives way on a short screen. */}
        <div className="shrink-0 bg-black px-4 pb-4 pt-3">
          {photo !== undefined && onPhotoDetails !== undefined && (
            <PhotoDetailsLine
              relativePath={photo.relativePath}
              details={detailsByPath[photo.relativePath]}
              // Compared by PATH, so the spinner belongs to this photo. A bare boolean
              // would show "Reading…" over a cached photo whenever a neighbour's read
              // happened to be in flight.
              isReading={readingPath === photo.relativePath}
            />
          )}

          {cullRun.error !== undefined && (
            <p role="alert" className="mb-2 text-sm text-red-300">
              {cullRun.error}
            </p>
          )}

          {isCullOn && cullRun.wasCancelled && (
            <p className="mb-2 text-sm text-white/70">
              Stopped after {cullRun.examined} of {cullRun.progressTotal} photographs. The
              rest are shown undimmed because they were never judged.
            </p>
          )}

          {photos.length > 1 && (
            <div

              ref={stripRef}
              // A single scrolling row, not a wrapping grid: the strip's job is "where am I
              // in this set", which a line preserves and a block of rows loses.
              className="mb-3 flex gap-2 overflow-x-auto pb-2"
              aria-busy={isStripBusy}
            >
              {/* For screen readers: the per-slot spinners below are the visible signal. */}
              <span className="sr-only" aria-live="polite">
                {isStripBusy ? "Loading thumbnails…" : ""}
              </span>
              {stripTiles.map((tile) => {
                if (tile.kind === "more") {
                  const isBefore = tile.end < index;
                  const opens = Math.min(tile.count, STRIP_REVEAL_BATCH);
                  const moreLabel = `Show ${opens} more of ${tile.count.toLocaleString()} ${
                    isBefore ? "earlier" : "later"
                  } photos`;
                  return (
                    <button
                      key={`more-${tile.start}`}
                      type="button"
                      onClick={() => revealRun(tile)}
                      title={moreLabel}
                      aria-label={moreLabel}
                      className="grid h-16 w-16 shrink-0 place-items-center rounded-md border-2 border-white/20 bg-white/10 text-sm font-medium text-white transition-colors hover:border-white/50 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white max-lg:h-12 max-lg:w-12 max-lg:text-xs"
                    >
                      +{tile.count.toLocaleString()}
                    </button>
                  );
                }

                const candidateIndex = tile.index;
                const candidate = photos[candidateIndex];
                const isActive = candidateIndex === index;
                const isThumbDone = doneThumbs.has(candidate.relativePath);
                // Done, or one of the few allowed to download right now. Anything else
                // waits with a spinner -- see `startableThumbs`.
                const hasImage = isThumbDone || startableThumbs.has(candidate.relativePath);
                const verdict = isCullOn ? cullRun.verdicts?.[candidate.relativePath] : undefined;
                const isSetAside = verdict !== undefined && !verdict.isKeeper;
                const thumbLabel =
                  verdict === undefined
                    ? (candidate.caption ?? candidate.name)
                    : `${candidate.caption ?? candidate.name} — ${verdict.score.toFixed(2)} ${verdict.reason}` +
                      (verdict.isKeeper ? "" : ` · set aside: ${verdict.rejectReason}`);

                return (
                  <button
                    key={candidate.relativePath}
                    type="button"
                    data-active={isActive}
                    onClick={() => goTo(candidateIndex)}
                    title={thumbLabel}
                    aria-label={thumbLabel}
                    aria-current={isActive}
                    className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-md border-2 bg-white/10 transition-all max-lg:h-12 max-lg:w-12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      isActive ? "border-white" : "border-white/20 hover:border-white/50"
                    } ${
                      // Dimmed, never removed: the arrows and the counter still walk the
                      // whole set, so the ACTIVE thumbnail stays legible even when it was
                      // set aside — otherwise the photo on the stage would have no
                      // visible marker in the strip.
                      isSetAside && !isActive ? "opacity-30 grayscale" : ""
                    }`}
                  >
                    {hasImage && (
                      // eslint-disable-next-line @next/next/no-img-element -- as above.
                      <img
                        src={thumbUrl(candidate.relativePath)}
                        alt=""
                        // Decoded off the main thread. Cheap now that these are real
                        // thumbnails, but a caller without `thumbUrl` still falls back
                        // to full-size originals here.
                        decoding="async"
                        // Behind the main photo in the browser's own queue too.
                        fetchPriority="low"
                        // Intrinsic size, so a slot reserves its box before the bytes
                        // land. Without it each arriving image relayouts the row, which
                        // is both jank and a moving target for a finger already on its
                        // way down.
                        width={64}
                        height={64}
                        className="h-full w-full object-cover"
                        onLoad={() => markThumbDone(candidate.relativePath)}
                        // A failed thumbnail must not hold a download place forever.
                        onError={() => markThumbDone(candidate.relativePath)}
                      />
                    )}
                    {/* The busy signal: queued or downloading. Absolute, so the slot's
                        size never changes when the image replaces it. */}
                    {!isThumbDone && (
                      <span
                        className="pointer-events-none absolute inset-0 grid place-items-center"
                        aria-hidden="true"
                      >
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/25 border-t-white/80" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {photos.length > 1 && (
            // Collapsed by default: the pictures are the point, and a settings panel
            // sitting open under every photo would be the loudest thing on a phone.
            //
            // Only for a real set. A single photo has nothing to play, and offering a
            // slide show with a permanently disabled button would be a control that
            // exists to say no.
            <CollapsibleCard title="Slide show">
              <div className="flex flex-wrap items-end gap-4">
                <label className="text-sm">
                  <span className="mb-1 block text-muted">Seconds per photo</span>
                  <select
                    value={options.intervalSeconds}
                    onChange={(event) =>
                      setOptions((current) => ({
                        ...current,
                        intervalSeconds: Number(event.target.value),
                      }))
                    }
                    className={SELECT_CLASS}
                  >
                    {SLIDESHOW_INTERVAL_CHOICES.map((seconds) => (
                      <option key={seconds} value={seconds}>
                        {seconds}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-sm">
                  <span className="mb-1 block text-muted">Transition</span>
                  <select
                    value={options.effect}
                    onChange={(event) =>
                      setOptions((current) => ({
                        ...current,
                        effect: event.target.value as SlideshowEffect,
                      }))
                    }
                    className={SELECT_CLASS}
                  >
                    {SLIDESHOW_EFFECT_CHOICES.map((choice) => (
                      <option key={choice.value} value={choice.value}>
                        {choice.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* One button that starts and stops, rather than two: what it does next is
                    the only thing a reader needs from it, and a disabled Stop beside an
                    active Start is two controls saying one thing. */}
                <button
                  type="button"
                  onClick={() => {
                    // Starting on the last photo would stop immediately, so it restarts
                    // from the top instead — the reader plainly meant "play the set".
                    if (!isPlaying && index >= photos.length - 1) setIndex(0);
                    setIsPlaying(!isPlaying);
                  }}
                  className="rounded-md bg-brass px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-brass-dark disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
                >
                  {isPlaying ? "Stop slide show" : "Start slide show"}
                </button>
              </div>
            </CollapsibleCard>
          )}
        </div>
          </div>
        </div>
      </div>

      {/* The EXIF panel, a SIBLING of the stage rather than a child of it.

          Inside this portal on purpose: the viewer's root is `fixed inset-0 z-50`, so a
          `Modal` rendered as its descendant would be trapped in a stacking context whose
          own children (the header, the thumbnail strip) could paint over it. As a sibling
          here it sits above the stage and still inside the one portal, which is what keeps
          it clear of the app's shell surfaces -- see design.md, "Adding a UI element to
          the shell".

          Guarded on `exifTags` as well as the flag: the reader can arrow to a photograph
          with no metadata while the panel is open, and an open dialog with nothing in it
          would be worse than one that closes itself. */}
      {isExifOpen && exifTags !== undefined && exifTags.length > 0 && (
        <PhotoExifDialog
          tags={exifTags}
          gps={details?.gps}
          photoLabel={caption}
          onClose={() => setIsExifOpen(false)}
        />
      )}

      {/* The Note panel: a sibling of the stage inside the portal, for the same
          stacking reason as the EXIF panel above. */}
      {isNoteOpen && note !== "" && (
        <Modal title="Note" description={caption} onClose={() => setIsNoteOpen(false)}>
          <p className="whitespace-pre-wrap text-sm text-ink">{note}</p>
        </Modal>
      )}

      {/* Inside the portal, as a sibling of the stage. `BusyOverlay` is z-[60] where the
          stage is z-50, so the photograph dims along with everything else rather than
          staying the brightest thing behind the message.

          Says plainly that nothing is removed: a blacked-out viewer during an operation
          called "culling" otherwise invites exactly that worry. */}
      <BusyOverlay
        isBusy={cullRun.isCulling}
        progress={{ value: cullRun.progressDone, max: cullRun.progressTotal }}
        onCancel={cullRun.cancel}
        message={`Culled ${cullRun.progressDone} of ${cullRun.progressTotal} photographs…`}
        detail="Every photograph is opened and measured. Nothing is moved or deleted."
      />
    </>,
    document.body,
  );
}

/**
 * The path and capture timestamp of the photo on the stage.
 *
 * Its own component so the fetch state has one place to be rendered, and so the three
 * cases a reader can actually distinguish are visible together: still reading, a
 * timestamp with a source, and nothing available.
 *
 * THE SOURCE IS SHOWN, not just the date. "The camera recorded 14:35:01" and "the file
 * is called IMG_20190609" are different claims, and presenting an inferred date in the
 * same words as an EXIF one would dress a guess up as a fact.
 */
function PhotoDetailsLine({
  relativePath,
  details,
  isReading,
}: {
  relativePath: string;
  details: ViewerPhotoDetails["details"] | null | undefined;
  isReading: boolean;
}) {
  return (
    <dl className="mb-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
      <dt className="text-white/40">Path</dt>
      {/* `break-all`, not `truncate`: a path is the one thing here worth reading in
          full, and an archive path is long enough that the interesting end is what a
          truncation would cut. The RELATIVE path, not an absolute one — the archive root
          is server-side configuration, and putting the NAS host in the DOM would leak
          infrastructure for no reader benefit. */}
      <dd className="break-all font-mono text-white/70">{relativePath}</dd>

      <dt className="text-white/40">Taken</dt>
      <dd className="font-mono text-white/70">
        {isReading ? (
          <span className="text-white/40">Reading…</span>
        ) : details?.takenAtDate === undefined ? (
          // The honest answer, and the one asked for. There is nothing to retry: the
          // file carries no timestamp and its name establishes no date.
          <span className="text-white/40">Not available</span>
        ) : (
          <>
            {details.takenAtDate}
            {details.takenAtTime !== undefined && ` ${details.takenAtTime}`}
            {/* No timezone is printed because none was recorded. EXIF is local
                wall-clock time at the shutter, so there is nothing to convert and
                nothing to label. */}
            <span className="ml-2 text-white/40">{sourceLabel(details.takenAtSource)}</span>
          </>
        )}
      </dd>
    </dl>
  );
}

/**
 * How a date was established, in words a reader can weigh.
 *
 * Spelled out rather than shown as a badge or an icon: the distinction only matters when
 * someone is actually reading the date, and at that moment three words are clearer than
 * a glyph they would have to learn.
 */
function sourceLabel(source: NonNullable<ViewerPhotoDetails["details"]>["takenAtSource"]): string {
  switch (source) {
    case "exif":
      return "from the camera";
    case "file-name":
      return "from the file name";
    case "folder":
      return "from the folder name";
    default:
      return "";
  }
}

/**
 * The entry animation for the chosen effect.
 *
 * A class on a remounted `<img>` rather than two stacked images cross-fading: the
 * pictures here are multi-megabyte NAS reads, and holding the outgoing one mounted to
 * fade it out would double what is in flight. So "cross-fade" is honestly a fade-in over
 * black, which at these sizes is what a reader sees anyway.
 */
function effectClass(effect: SlideshowEffect): string {
  switch (effect) {
    case "fade":
      return "animate-photo-fade";
    case "slide":
      return "animate-photo-slide";
    default:
      return "";
  }
}

/**
 * One of the two edge arrows. Absolutely positioned over the stage and sized for a thumb
 * — a small arrow at a screen edge is the control people miss on a phone.
 */
function NavButton({
  side,
  label,
  onClick,
}: {
  side: "left" | "right";
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`absolute top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-2xl leading-none text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
        side === "left" ? "left-2" : "right-2"
      }`}
    >
      {side === "left" ? "‹" : "›"}
    </button>
  );
}
