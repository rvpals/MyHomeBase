"use client";

// The Clips home screen: the count, the shared controls, and the clips themselves
// under four tabs — the most recent few, everything, the drawings and the checklists.
//
// This is the module's one working screen. It absorbed the old "All Clips" section,
// which is why the writing, filtering and editing machinery lives here rather than
// one route further in.
//
// Filters travel as search params, parsed in the route — so a filtered board
// survives a refresh and can be bookmarked, per `modules.md` step 8. This component
// only navigates; it does not hold them as client state. `?tab=` rides along for the
// same reason, the way Journal's Entries screen already does it.
//
// The List/Board choice is NOT a search param. It is a per-device preference about
// how to look at the same rows, not part of what is being looked at — so it is
// remembered in `localStorage`, the way the Location Manager's two switches are, and
// a shared link shows the recipient their own preferred shape.

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useStoredValue, writeStoredValue } from "@/components/use-stored-value";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { Tabs } from "@/components/tabs";
import { ViewModeSwitch, type ViewModeOption } from "@/components/view-mode-switch";
import {
  isChecklistClip,
  isDrawingClip,
  type ClipCardColor,
  type ClipImage,
  type ClipItem,
  type ClipSummary,
  type ClipTaxonomyItem,
} from "@/lib/clips";
import { ClipsBoardView } from "./clips-board-view";
import { ClipsCard } from "./clips-card";
import { TintPicker } from "@/components/tint-picker";
import { TreeIcon, type TreeIconName } from "@/components/tree-icons";
import { ClipsEditor, type ClipsEditorMode } from "./clips-editor";
import { clipsSectionHref } from "./clips-sections";
import { ClipsViewer } from "./clips-viewer";
import {
  deleteClipAction,
  getClipAction,
  setClipColorAction,
  setClipPinnedAction,
  toggleClipItemAction,
} from "./clips-actions";

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

/** Where the List/Board choice is remembered, per device. */
const VIEW_MODE_KEY = "myhomebase:clips-view";

type ClipsViewMode = "board" | "list";

const VIEW_MODE_OPTIONS: readonly ViewModeOption<ClipsViewMode>[] = [
  { key: "board", label: "Board", hint: "Cards in balanced columns" },
  { key: "list", label: "List", hint: "One card per row" },
];

/**
 * How many clips the Most Recent tab shows.
 *
 * A glance, not a list — six is what the screen showed before the merge, and the
 * number that fills a row or two of cards without becoming the other tab.
 */
const RECENT_COUNT = 6;

/** The four tabs, as they appear in `?tab=`. */
const RECENT_TAB = "recent";
const ALL_TAB = "all";
const DRAWING_TAB = "drawing";
const CHECKLIST_TAB = "checklist";
const TAB_KEYS: readonly string[] = [RECENT_TAB, ALL_TAB, DRAWING_TAB, CHECKLIST_TAB];

export interface ClipsMainViewProps {
  clips: ClipSummary[];
  categories: ClipTaxonomyItem[];
  tags: ClipTaxonomyItem[];
  search: string;
  category: string;
  tag: string;
  /** From `?tab=`. Anything unrecognised opens on Most Recent, the first tab. */
  initialTab?: string;
}

export function ClipsMainView({
  clips,
  categories,
  tags,
  search,
  category,
  tag,
  initialTab,
}: ClipsMainViewProps) {
  const router = useRouter();
  const params = useSearchParams();
  // `false` when the composer is closed, else the part of the editor it opened on.
  const [writing, setWriting] = useState<ClipsEditorMode | false>(false);
  const [editing, setEditing] = useState<number | undefined>(undefined);
  const [viewing, setViewing] = useState<number | undefined>(undefined);
  const [searchText, setSearchText] = useState(search);
  // The hero's search (2026-12-26) changes `?search=` while this view stays mounted,
  // so the box follows the URL whenever the URL's term changes under it.
  const [syncedSearch, setSyncedSearch] = useState(search);
  if (search !== syncedSearch) {
    setSyncedSearch(search);
    setSearchText(search);
  }
  // `?new=1` is the hero's "+ New clip": open the composer on a plain note, as "Take a
  // note…" does. Adjusted during render so it is open on the first paint, and again
  // when the link is followed while this tab is already showing.
  const wantsNew = params.get("new") === "1";
  const [handledNew, setHandledNew] = useState(false);
  if (wantsNew && !handledNew) {
    setHandledNew(true);
    setEditing(undefined);
    setWriting("text");
  } else if (!wantsNew && handledNew) {
    setHandledNew(false);
  }
  // Then drop the param: the tab remembers its full URL, and a `?new=1` left behind
  // would reopen the composer every time the reader came back. Filters survive.
  useEffect(() => {
    if (!wantsNew) return;
    const next = new URLSearchParams(params.toString());
    next.delete("new");
    const query = next.toString();
    router.replace(`${clipsSectionHref("main")}${query ? `?${query}` : ""}`, { scroll: false });
  }, [wantsNew, params, router]);
  const [recolouring, setRecolouring] = useState<number | undefined>(undefined);

  // Board is the default; the device's stored choice replaces it once known (the
  // server has no storage, so the first render always says "board").
  const storedViewMode = useStoredValue(VIEW_MODE_KEY);
  const viewMode: ClipsViewMode = storedViewMode === "list" ? "list" : "board";

  function chooseViewMode(mode: ClipsViewMode) {
    writeStoredValue(VIEW_MODE_KEY, mode);
  }

  /** Rewrites one search param, dropping it when it is cleared. */
  function navigate(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value === "") next.delete(key);
    else next.set(key, value);
    router.push(`?${next.toString()}`);
  }

  async function handleDelete(id: number) {
    // Recoverable since migration 0161: this moves the clip to Recycled Clips
    // rather than destroying it. The confirmation stays — a clip vanishing from
    // the board without a word is still a surprise — but it no longer claims the
    // delete is final, because it isn't.
    if (!confirm("Delete this clip? You can restore it from Recycled Clips.")) return;
    await deleteClipAction(id);
    router.refresh();
  }

  async function handleTogglePin(id: number, isPinned: boolean) {
    await setClipPinnedAction(id, isPinned);
    // Refreshed rather than updated in place: pinning changes the clip's *position*
    // (the band it sits in, and the order within it), which is the server's answer
    // to give. A local flip would redraw the pin and leave the card where it was.
    router.refresh();
  }

  async function handleRecolour(id: number, color: string) {
    setRecolouring(undefined);
    await setClipColorAction(id, color);
    router.refresh();
  }

  async function handleToggleItem(itemId: number, isDone: boolean) {
    // No refresh: the card has already shown the tick optimistically, and the action
    // deliberately does not revalidate — see `toggleClipItemAction`.
    await toggleClipItemAction(itemId, isDone);
  }

  const recolouringClip =
    recolouring === undefined ? undefined : clips.find((clip) => clip.id === recolouring);

  // The filter box and the taxonomy chips sit ABOVE the tabs and narrow both of
  // them, so "most recent" under an active filter means the newest few *matches*.
  // That is said out loud in the tab rather than left to be discovered — see the
  // note rendered inside it.
  const isFiltered = search !== "" || category !== "" || tag !== "";
  const recent = clips.slice(0, RECENT_COUNT);
  const drawings = clips.filter(isDrawingClip);
  const checklists = clips.filter(isChecklistClip);

  /** Draws one clip, wired for editing in place. Shared by both tabs' boards. */
  function clipHandlers() {
    return {
      onOpen: setViewing,
      onEdit: setEditing,
      onDelete: (id: number) => void handleDelete(id),
      onTogglePin: (id: number, isPinned: boolean) => void handleTogglePin(id, isPinned),
      onToggleItem: (itemId: number, isDone: boolean) => void handleToggleItem(itemId, isDone),
      onRecolour: setRecolouring,
    };
  }

  /** A kind tab: its matches, or a line saying there are none. */
  function renderKind(rows: ClipSummary[], noun: string) {
    if (rows.length === 0) {
      return (
        <p className="text-sm text-muted">
          {isFiltered ? `No ${noun} match those filters.` : `No ${noun} yet.`}
        </p>
      );
    }
    return renderClips(rows);
  }

  function renderClips(rows: ClipSummary[]) {
    return viewMode === "board" ? (
      <ClipsBoardView clips={rows} {...clipHandlers()} />
    ) : (
      <ClipsListView clips={rows} {...clipHandlers()} />
    );
  }

  return (
    <div className="space-y-4">
      {/* The "Clips kept N" box went 2026-12-26: the hero's line says it for the whole
          module, and the box counted the filtered list, so a search read "Clips kept 3". */}
      {/* Open by default: locating a clip quickly is what this screen is for, and a
          search box one click away is a search box most readers never find. */}
      <CollapsibleCard title="Filtering" defaultOpen>
        <div className="space-y-3">
          <div>
            <label htmlFor="clip-search" className="mb-1 block text-sm font-medium text-ink">
              Search
            </label>
            <div className="flex gap-2">
              <input
                id="clip-search"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") navigate("search", searchText);
                }}
                placeholder="Title or body text"
                className={INPUT_CLASS}
              />
              <Button variant="secondary" onClick={() => navigate("search", searchText)}>
                Search
              </Button>
            </div>
            {/* Said plainly rather than left to be discovered: a sealed clip's title
                and body are ciphertext, so no text search can reach inside them. */}
            <p className="mt-1 text-xs text-muted">
              Encrypted clips are not searched by text — find them by category or tag.
            </p>
          </div>

          <TaxonomyFilter
            label="Category"
            items={categories}
            selected={category}
            onSelect={(name) => navigate("category", name)}
          />
          <TaxonomyFilter
            label="Tag"
            items={tags}
            selected={tag}
            onSelect={(name) => navigate("tag", name)}
          />
        </div>
      </CollapsibleCard>

      {!writing && editing === undefined && <QuickComposeBar onCompose={setWriting} />}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <ViewModeSwitch
          options={VIEW_MODE_OPTIONS}
          value={viewMode}
          onChange={chooseViewMode}
          label="View"
        />
      </div>

      {writing && (
        <CollapsibleCard
          title={
            writing === "checklist" ? "New list" : writing === "drawing" ? "New drawing" : "New clip"
          }
        >
          <ClipsEditor
            initialMode={writing}
            categoryOptions={categories.map((item) => item.name)}
            tagOptions={tags.map((item) => item.name)}
            onSaved={() => {
              setWriting(false);
              router.refresh();
            }}
            onCancel={() => setWriting(false)}
          />
        </CollapsibleCard>
      )}

      {recolouringClip && (
        <CollapsibleCard title={`Colour — ${recolouringClip.title || "(untitled)"}`} defaultOpen>
          <TintPicker
            ariaLabel="Card colour"
            value={recolouringClip.color}
            onChange={(color) => void handleRecolour(recolouringClip.id, color)}
          />
        </CollapsibleCard>
      )}

      {/* Uncontrolled: `?tab=` seeds which one opens, but clicking a tab does not
          push a new URL. Pushing would put a history entry between the reader and
          the back button for what is a way of looking at one screen, not a
          different screen — the same reasoning the List/Board switch follows. */}
      <Tabs
        defaultActiveKey={
          initialTab !== undefined && TAB_KEYS.includes(initialTab) ? initialTab : RECENT_TAB
        }
        items={[
          {
            key: RECENT_TAB,
            label: "Most Recent",
            content:
              clips.length === 0 ? (
                <p className="text-sm text-muted">
                  {isFiltered
                    ? "No clips match those filters."
                    : "Nothing yet. Write a clip to start."}
                </p>
              ) : (
                <div className="space-y-3">
                  {isFiltered && (
                    // The filters above narrow this tab too, so "most recent" is
                    // really "most recent match". Saying so costs one line and
                    // stops the tab quietly meaning something else.
                    <p className="text-xs text-muted">
                      The newest {RECENT_COUNT} of the {clips.length} matching the filters above.
                    </p>
                  )}
                  {renderClips(recent)}
                </div>
              ),
          },
          {
            key: ALL_TAB,
            label: "All clips",
            content: renderClips(clips),
          },
          {
            key: DRAWING_TAB,
            label: "Drawing",
            content: renderKind(drawings, "drawings"),
          },
          {
            key: CHECKLIST_TAB,
            label: "Checklist",
            content: renderKind(checklists, "checklists"),
          },
        ]}
      />

      {viewing !== undefined && (
        <ClipsViewer clipId={viewing} onClose={() => setViewing(undefined)} />
      )}

      {editing !== undefined && (
        <CollapsibleCard title="Edit clip">
          <ClipsEditorLoader
            clipId={editing}
            categories={categories.map((item) => item.name)}
            tags={tags.map((item) => item.name)}
            onDone={() => {
              setEditing(undefined);
              router.refresh();
            }}
          />
        </CollapsibleCard>
      )}
    </div>
  );
}

/**
 * The list shape: the same cards, one per row, with a pinned band.
 *
 * It draws `ClipsCard` rather than its own markup so the two views cannot drift into
 * different chips or a different pin — they are two *layouts* of one card, which is
 * exactly what `ViewModeSwitch` is for.
 *
 * One column on a phone, two on a wide screen. `max-lg:` is not needed because the
 * single column IS the base and `lg:` adds the second — the direction design.md asks
 * for, so a wide screen cannot regress.
 */
function ClipsListView({
  clips,
  onOpen,
  onEdit,
  onDelete,
  onTogglePin,
  onToggleItem,
  onRecolour,
}: {
  clips: ClipSummary[];
  onOpen: (id: number) => void;
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  onTogglePin: (id: number, isPinned: boolean) => void;
  onToggleItem: (itemId: number, isDone: boolean) => void;
  onRecolour: (id: number) => void;
}) {
  if (clips.length === 0) return <p className="text-sm text-muted">No clips yet.</p>;

  const pinned = clips.filter((clip) => clip.isPinned);
  const rest = clips.filter((clip) => !clip.isPinned);

  function grid(rows: ClipSummary[]) {
    return (
      <ul className="grid gap-3 lg:grid-cols-2">
        {rows.map((clip) => (
          <li key={clip.id}>
            <ClipsCard
              clip={clip}
              onOpen={onOpen}
              onEdit={clip.isEncrypted ? undefined : onEdit}
              onDelete={onDelete}
              onTogglePin={onTogglePin}
              onToggleItem={onToggleItem}
              onRecolour={onRecolour}
            />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="space-y-6">
      {pinned.length > 0 && (
        <section>
          <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Pinned</h2>
          {grid(pinned)}
        </section>
      )}
      {rest.length > 0 && (
        <section>
          {pinned.length > 0 && (
            <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Others</h2>
          )}
          {grid(rest)}
        </section>
      )}
    </div>
  );
}

/** A row of chips over one taxonomy, with the chosen one highlighted. */
function TaxonomyFilter({
  label,
  items,
  selected,
  onSelect,
}: {
  label: string;
  items: ClipTaxonomyItem[];
  selected: string;
  onSelect: (name: string) => void;
}) {
  if (items.length === 0) return null;

  return (
    <div>
      <p className="mb-1 text-sm font-medium text-ink">{label}</p>
      <div className="flex flex-wrap gap-1">
        {items.map((item) => (
          <button
            key={item.name}
            type="button"
            // Clicking the chosen chip clears it — the only way back to "all"
            // without a separate Clear button.
            onClick={() => onSelect(selected === item.name ? "" : item.name)}
            className={`rounded-full border px-2.5 py-1 text-xs ${
              selected === item.name
                ? "border-brass bg-brass/10 text-ink"
                : "border-line text-muted hover:text-ink"
            }`}
          >
            {item.name}
            <span className="ml-1 opacity-60">{item.usageCount}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Fetches one clip's full record, then hands it to the editor.
 *
 * The list carries summaries — deliberate projections with no body — so an editor
 * must fetch the full record rather than being handed a row. Editing from a summary
 * would save a clip whose body had been truncated to its excerpt.
 */
function ClipsEditorLoader({
  clipId,
  categories,
  tags,
  onDone,
}: {
  clipId: number;
  categories: string[];
  tags: string[];
  onDone: () => void;
}) {
  const [loaded, setLoaded] = useState<
    {
      title: string;
      contentHtml: string;
      categories: string[];
      tags: string[];
      color: ClipCardColor | "";
      items: ClipItem[];
      drawings: ClipImage[];
    } | undefined
  >(undefined);
  const [error, setError] = useState("");

  // In an effect, not during render: a fetch in the render body runs again on every
  // re-render — including the ones its own setState causes — which is an endless
  // request loop. `cancelled` guards the late response when the reader closes the
  // editor mid-flight, so a setState never lands on an unmounted component.
  useEffect(() => {
    let cancelled = false;

    void getClipAction(clipId).then((result) => {
      if (cancelled) return;
      if (result.ok && result.clip) {
        setLoaded({
          title: result.clip.title,
          contentHtml: result.clip.contentHtml,
          categories: result.clip.categories,
          tags: result.clip.tags,
          color: result.clip.color,
          items: result.items ?? [],
          drawings: result.drawings ?? [],
        });
      } else {
        setError(result.error ?? "Could not load that clip.");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [clipId]);

  if (error) return <p className="text-sm text-danger">{error}</p>;
  if (!loaded) return <p className="text-sm text-muted">Loading…</p>;

  return (
    <ClipsEditor
      clipId={clipId}
      initialTitle={loaded.title}
      initialContentHtml={loaded.contentHtml}
      initialCategories={loaded.categories}
      initialTags={loaded.tags}
      initialColor={loaded.color}
      initialItems={loaded.items}
      initialDrawings={loaded.drawings}
      categoryOptions={categories}
      tagOptions={tags}
      onSaved={onDone}
      onCancel={onDone}
    />
  );
}

/** The bar's two shortcut targets, after the text field itself. */
const COMPOSE_SHORTCUTS: { mode: ClipsEditorMode; icon: TreeIconName; label: string }[] = [
  { mode: "checklist", icon: "list", label: "New list" },
  { mode: "drawing", icon: "pencil", label: "New drawing" },
];

/**
 * The "Take a note…" bar that opens the composer — the text opens a plain clip, the
 * icons open it on a checklist or on the drawing pad.
 *
 * Route-local, not in `src/components/`: it has one caller, and its targets are
 * Clips' editor modes. Promote it if a second module wants the same bar.
 *
 * The icons are bare glyphs rather than slots: they are actions, not places, which
 * `coding-guide.md` keeps off the slot registry. Narrow, it is the same bar at full
 * width — the targets are 40px so a thumb hits them.
 */
function QuickComposeBar({ onCompose }: { onCompose: (mode: ClipsEditorMode) => void }) {
  return (
    <div className="flex items-center gap-1 rounded-xl border border-line bg-paper-raised py-1 pl-4 pr-1 shadow-sm">
      <button
        type="button"
        onClick={() => onCompose("text")}
        className="min-w-0 flex-1 py-2 text-left text-sm text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
      >
        Take a note…
      </button>
      {COMPOSE_SHORTCUTS.map((shortcut) => (
        <button
          key={shortcut.mode}
          type="button"
          onClick={() => onCompose(shortcut.mode)}
          aria-label={shortcut.label}
          title={shortcut.label}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted hover:bg-paper hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
        >
          <TreeIcon name={shortcut.icon} className="h-5 w-5" />
        </button>
      ))}
    </div>
  );
}
