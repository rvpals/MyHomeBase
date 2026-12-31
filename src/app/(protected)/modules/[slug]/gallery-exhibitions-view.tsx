"use client";

// The Exhibitions section: the list of exhibitions, one exhibition's editor (rooms,
// pictures, notes, pins), and its 3D walk-through.
//
// ONE component for all three, like the Albums section next door: opening an
// exhibition is a change of depth, not of place, so the open exhibition is local
// state, not a route. Every rule (sizes, pins, swaps, limits) lives in
// `@/lib/exhibitions`; this file shows what the use-cases return and calls the
// actions in `gallery-exhibition-actions.ts`.
//
// A one-off island, like `gallery-albums-view.tsx`: nothing else shows exhibitions.
//
// Narrow behaviour: the list is `.card-grid`, so its columns follow the space. The
// editor's two columns (rooms | the open room) become one with `max-lg:` variants, and
// each picture row wraps its controls under the thumbnail. The walk-through is the same
// component on a phone (drag to look, tap to walk); see `gallery-exhibition-walk.tsx`.

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/button";
import { Modal } from "@/components/modal";
import { PhotoViewer, type ViewerPhoto } from "@/components/photo-viewer";
import { TextureTileGrid } from "@/components/texture-tile-grid";
import type { DashboardTextureItem } from "@/lib/dashboard-texture";
import { notifyError, notifySuccess } from "@/components/toast-notify";
import type { AlbumSummary } from "@/lib/albums";
import type {
  CarpetColor,
  CarpetPattern,
  ExhibitionSummary,
  FrameStyleName,
  RoomLayout,
  RoomPicture,
  RoomSettings,
  RoomSize,
  RoomWithPictures,
  Wall,
  WallTexture,
} from "@/lib/exhibitions";
// The option lists, from the file that imports nothing (the module's index also
// carries the server-only use-cases).
import {
  CARPET_COLORS,
  CARPET_PATTERNS,
  FRAME_STYLE_NAMES,
  ROOM_SIZES,
  WALL_TEXTURES,
} from "@/lib/exhibitions/types";
import { listArchiveFolderAction, readPhotoDetailsAction } from "../../photos-viewer-actions";
import {
  addAlbumToRoomAction,
  addFolderToRoomAction,
  addRoomAction,
  applyDefaultsToAllRoomsAction,
  createExhibitionAction,
  deleteExhibitionAction,
  deleteRoomAction,
  getExhibitionPlanAction,
  listAlbumsForExhibitionAction,
  listExhibitionsAction,
  pinPictureAction,
  removePicturesFromRoomAction,
  renameRoomAction,
  reorderRoomPicturesAction,
  reorderRoomsAction,
  setPictureFrameAction,
  setPictureNoteAction,
  unpinPictureAction,
  updateExhibitionAction,
  updateExhibitionDefaultsAction,
  updateRoomSettingsAction,
  type ExhibitionPlan,
} from "./gallery-exhibition-actions";

// Fetched only when "Walk through" is pressed, so three.js never loads for the list.
const ExhibitionWalk = dynamic(
  () => import("./gallery-exhibition-walk").then((module) => module.ExhibitionWalk),
  {
    ssr: false,
    loading: () => <p className="py-12 text-center text-sm text-muted">Opening the exhibition…</p>,
  },
);

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

/** The URL for one photo's bytes. Module-level, so it is a stable reference. */
function photoUrl(relativePath: string): string {
  return `/api/journal/photos?path=${encodeURIComponent(relativePath)}`;
}

/** The viewer strip's thumbnail. */
function stripThumbUrl(relativePath: string): string {
  return `/api/journal/photos/thumb?path=${encodeURIComponent(relativePath)}`;
}

/** The 480px card thumbnail: what hangs on the walls. Stable, so the scene isn't rebuilt. */
function wallThumbUrl(relativePath: string): string {
  return `/api/journal/photos/thumb?path=${encodeURIComponent(relativePath)}&size=card`;
}

function fileNameOf(relativePath: string): string {
  return relativePath.split("/").pop() ?? relativePath;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** Walls as a visitor sees them walking in, which is how the editor names them. */
const WALL_LABELS: Record<Wall, string> = {
  w: "Left wall",
  n: "Far wall",
  e: "Right wall",
  s: "Entrance wall",
};
const WALL_ORDER: Wall[] = ["w", "n", "e", "s"];

const FRAME_LABELS: Record<FrameStyleName, string> = {
  gilt: "Gilt, with a raised bead",
  walnut: "Walnut, gold fillet",
  black: "Slim black",
  oak: "Natural oak",
  silver: "Antique silver",
  white: "White gallery",
  ebony: "Ebony, gold lip",
  barnwood: "Rustic barnwood",
  float: "Float mount",
  aluminium: "Brushed aluminium",
  lacquer: "Red lacquer",
  ornate: "Ornate gold, double mat",
};

const SIZE_LABELS: Record<RoomSize, string> = {
  auto: "Fit the pictures",
  small: "Small (10 m)",
  medium: "Medium (14 m)",
  large: "Large (20 m)",
  huge: "Huge (28 m)",
};

const CARPET_PATTERN_LABELS: Record<CarpetPattern, string> = {
  plain: "Plain",
  stripes: "Stripes",
  diamond: "Diamond",
  bordered: "Bordered",
  medallion: "Persian medallion",
  herringbone: "Herringbone weave",
};

const CARPET_COLOR_LABELS: Record<CarpetColor, string> = {
  burgundy: "Burgundy",
  navy: "Navy",
  sage: "Sage",
  charcoal: "Charcoal",
  sand: "Sand",
};

const WALL_TEXTURE_LABELS: Record<WallTexture, string> = {
  plaster: "Plaster",
  damask: "Damask wallpaper",
  stripes: "Striped wallpaper",
  panelling: "Wood panelling",
  brick: "Brick",
  concrete: "Concrete",
  linen: "Linen",
};

const SELECT_CLASS = "rounded-md border border-line bg-paper px-2 py-1 text-sm text-ink";

/** Swaps an item with its neighbour, for the up/down arrows. */
function moved<T>(items: T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Shows a failed result as a toast; returns whether it succeeded. */
function reportResult(what: string, result: { ok: boolean; error?: string }): boolean {
  if (!result.ok) notifyError(what, result.error);
  return result.ok;
}

// ---------------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------------

export function ExhibitionsView({ initialExhibitions }: { initialExhibitions: ExhibitionSummary[] }) {
  const [exhibitions, setExhibitions] = useState(initialExhibitions);
  const [openId, setOpenId] = useState<number | undefined>(undefined);
  const [isCreating, setIsCreating] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const refresh = useCallback(async () => setExhibitions(await listExhibitionsAction()), []);

  if (openId !== undefined) {
    return (
      <ExhibitionEditor
        exhibitionId={openId}
        onBack={() => {
          setOpenId(undefined);
          void refresh();
        }}
      />
    );
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-muted">{plural(exhibitions.length, "exhibition")}</p>
        <Button onClick={() => setIsCreating(true)}>New exhibition</Button>
      </div>

      {exhibitions.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line p-8 text-center text-sm text-muted">
          No exhibitions yet. Press <strong className="text-ink">New exhibition</strong>, then hang
          photos from an album or a folder.
        </p>
      ) : (
        <div className="card-grid">
          {exhibitions.map((exhibition) => (
            <button
              key={exhibition.id}
              type="button"
              onClick={() => setOpenId(exhibition.id)}
              className="overflow-hidden rounded-lg border border-line bg-paper-raised text-left transition-colors hover:border-brass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
            >
              <div className="aspect-[4/3] bg-line/40">
                {exhibition.coverPath !== undefined && (
                  // eslint-disable-next-line @next/next/no-img-element -- an authenticated API route, not a static asset
                  <img
                    src={wallThumbUrl(exhibition.coverPath)}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="p-3">
                <p className="font-display text-base text-ink">{exhibition.name}</p>
                <p className="text-xs text-muted">
                  {plural(exhibition.roomCount, "room")} · {plural(exhibition.pictureCount, "picture")}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {isCreating && (
        <Modal title="New exhibition" onClose={() => setIsCreating(false)} isBusy={isBusy}>
          <NameForm
            initialName=""
            initialDescription=""
            submitLabel="Create"
            isBusy={isBusy}
            onCancel={() => setIsCreating(false)}
            onSubmit={async (name, description) => {
              setIsBusy(true);
              const result = await createExhibitionAction(name, description);
              setIsBusy(false);
              if (!reportResult("create the exhibition", result) || !result.ok) return;
              setIsCreating(false);
              await refresh();
              setOpenId(result.value.id);
            }}
          />
        </Modal>
      )}
    </div>
  );
}

/** Name + description, shared by "New exhibition" and "Rename". */
function NameForm({
  initialName,
  initialDescription,
  submitLabel,
  isBusy,
  onSubmit,
  onCancel,
}: {
  initialName: string;
  initialDescription: string;
  submitLabel: string;
  isBusy: boolean;
  onSubmit: (name: string, description: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(name, description);
      }}
    >
      <div>
        <label htmlFor="exhibition-name" className="mb-1 block text-sm font-medium text-ink">
          Name
        </label>
        <input
          id="exhibition-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={120}
          required
          autoFocus
          placeholder="Croatia 2019"
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label htmlFor="exhibition-description" className="mb-1 block text-sm font-medium text-ink">
          Description <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea
          id="exhibition-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={2000}
          rows={3}
          className={INPUT_CLASS}
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={isBusy}>
          Cancel
        </Button>
        <Button type="submit" disabled={isBusy || name.trim() === ""}>
          {isBusy ? "Working…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------------
// One exhibition
// ---------------------------------------------------------------------------------

function ExhibitionEditor({ exhibitionId, onBack }: { exhibitionId: number; onBack: () => void }) {
  const [plan, setPlan] = useState<ExhibitionPlan | undefined | null>(null); // null = loading
  const [selectedRoomId, setSelectedRoomId] = useState<number | undefined>(undefined);
  const [isBusy, setIsBusy] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [isEditingDefaults, setIsEditingDefaults] = useState(false);
  const [isWalking, setIsWalking] = useState(false);
  const [viewing, setViewing] = useState<{ roomIndex: number; placementIndex: number } | undefined>();

  const reload = useCallback(async () => {
    setPlan(await getExhibitionPlanAction(exhibitionId));
  }, [exhibitionId]);

  useEffect(() => {
    let isCurrent = true;
    void getExhibitionPlanAction(exhibitionId).then((loaded) => {
      if (isCurrent) setPlan(loaded);
    });
    return () => {
      isCurrent = false;
    };
  }, [exhibitionId]);

  /** Runs a write, reports a failure, and re-reads the plan either way. */
  const run = useCallback(
    async <T,>(what: string, write: () => Promise<{ ok: true; value: T } | { ok: false; error: string }>) => {
      setIsBusy(true);
      try {
        const result = await write();
        reportResult(what, result);
        return result;
      } finally {
        await reload();
        setIsBusy(false);
      }
    },
    [reload],
  );

  if (plan === null) return <p className="py-8 text-center text-sm text-muted">Loading…</p>;
  if (plan === undefined) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted">That exhibition no longer exists.</p>
        <Button variant="secondary" onClick={onBack}>
          ← All exhibitions
        </Button>
      </div>
    );
  }

  const { exhibition, layout } = plan;
  const rooms = exhibition.rooms;
  const selectedIndex = Math.max(
    0,
    rooms.findIndex((room) => room.id === selectedRoomId),
  );
  const selectedRoom = rooms[selectedIndex];
  const totalPictures = rooms.reduce((sum, room) => sum + room.pictures.length, 0);

  // The photos of the room being viewed, in the order they hang.
  const viewerRoom = viewing === undefined ? undefined : layout.rooms[viewing.roomIndex];
  const viewerPhotos: ViewerPhoto[] =
    viewerRoom?.layout.placements.map((placement) => ({
      name: fileNameOf(placement.relativePath),
      relativePath: placement.relativePath,
      subcaption: viewerRoom.name,
      note: placement.note,
    })) ?? [];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={onBack}>
          ← All exhibitions
        </Button>
        <div className="mr-auto min-w-0">
          <p className="truncate font-display text-xl text-ink">{exhibition.name}</p>
          {exhibition.description !== "" && (
            <p className="truncate text-sm text-muted">{exhibition.description}</p>
          )}
        </div>
        {!isWalking && (
          <>
            <Button onClick={() => setIsWalking(true)} disabled={totalPictures === 0}>
              Walk through
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setIsRenaming(true)} disabled={isBusy}>
              Rename
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setIsEditingDefaults(true)} disabled={isBusy}>
              Settings…
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={isBusy}
              onClick={async () => {
                if (
                  !window.confirm(
                    `Delete the exhibition “${exhibition.name}”? Its rooms, notes and pins go with it. Your photos are not touched.`,
                  )
                ) {
                  return;
                }
                const result = await deleteExhibitionAction(exhibition.id);
                if (reportResult("delete the exhibition", result)) {
                  notifySuccess("Exhibition deleted");
                  onBack();
                }
              }}
            >
              Delete
            </Button>
          </>
        )}
      </div>

      {isWalking ? (
        <ExhibitionWalk
          layout={layout}
          thumbUrl={wallThumbUrl}
          isPaused={viewing !== undefined}
          onExit={() => setIsWalking(false)}
          onOpenPicture={(roomIndex, placementIndex) => setViewing({ roomIndex, placementIndex })}
        />
      ) : (
        <div className="grid grid-cols-[16rem_1fr] gap-6 max-lg:grid-cols-1">
          <RoomList
            rooms={rooms}
            selectedIndex={selectedIndex}
            isBusy={isBusy}
            onSelect={setSelectedRoomId}
            onMove={(index, delta) =>
              void run("reorder the rooms", () =>
                reorderRoomsAction(
                  exhibition.id,
                  moved(rooms, index, delta).map((room) => room.id),
                ),
              )
            }
            onAdd={async (name) => {
              const result = await run("add the room", () => addRoomAction(exhibition.id, name));
              if (result.ok) setSelectedRoomId(result.value.id);
              return result.ok;
            }}
          />
          {selectedRoom !== undefined ? (
            <RoomPanel
              key={selectedRoom.id}
              room={selectedRoom}
              roomLayout={layout.rooms[selectedIndex].layout}
              carpetPictures={plan.carpetPictures}
              wallPictures={plan.wallPictures}
              isBusy={isBusy}
              run={run}
              onDeleted={() => setSelectedRoomId(undefined)}
            />
          ) : (
            <p className="text-sm text-muted">This exhibition has no rooms. Add one to start hanging photos.</p>
          )}
        </div>
      )}

      {isRenaming && (
        <Modal title="Rename exhibition" onClose={() => setIsRenaming(false)} isBusy={isBusy}>
          <NameForm
            initialName={exhibition.name}
            initialDescription={exhibition.description}
            submitLabel="Save"
            isBusy={isBusy}
            onCancel={() => setIsRenaming(false)}
            onSubmit={async (name, description) => {
              const result = await run("rename the exhibition", () =>
                updateExhibitionAction(exhibition.id, name, description),
              );
              if (result.ok) setIsRenaming(false);
            }}
          />
        </Modal>
      )}

      {isEditingDefaults && (
        <Modal
          title="Exhibition settings"
          description="New rooms start with these. Existing rooms keep their own until you apply these to them."
          onClose={() => setIsEditingDefaults(false)}
          isBusy={isBusy}
        >
          <RoomSettingsForm
            initial={exhibition.defaults}
            carpetPictures={plan.carpetPictures}
            wallPictures={plan.wallPictures}
            submitLabel="Save defaults"
            isBusy={isBusy}
            onCancel={() => setIsEditingDefaults(false)}
            onSubmit={async (settings) => {
              const result = await run("save the exhibition settings", () =>
                updateExhibitionDefaultsAction(exhibition.id, settings),
              );
              if (result.ok) {
                notifySuccess("Exhibition settings saved");
                setIsEditingDefaults(false);
              }
            }}
            extraAction={{
              label: `Save and apply to every room (${rooms.length})`,
              onClick: async (settings) => {
                if (!window.confirm("Dress every room in this exhibition with these settings? Each room's own settings are replaced.")) {
                  return;
                }
                const saved = await run("save the exhibition settings", () =>
                  updateExhibitionDefaultsAction(exhibition.id, settings),
                );
                if (!saved.ok) return;
                const applied = await run("apply the settings to every room", () =>
                  applyDefaultsToAllRoomsAction(exhibition.id),
                );
                if (applied.ok) {
                  notifySuccess(`Settings applied to ${plural(applied.value.rooms, "room")}`);
                  setIsEditingDefaults(false);
                }
              },
            }}
          />
        </Modal>
      )}

      {viewing !== undefined && viewerPhotos.length > 0 && (
        <PhotoViewer
          key={`${viewing.roomIndex}-${viewing.placementIndex}`}
          photos={viewerPhotos}
          initialIndex={viewing.placementIndex}
          photoUrl={photoUrl}
          thumbUrl={stripThumbUrl}
          onPhotoDetails={readPhotoDetailsAction}
          onClose={() => setViewing(undefined)}
        />
      )}
    </div>
  );
}

type RunWrite = <T>(
  what: string,
  write: () => Promise<{ ok: true; value: T } | { ok: false; error: string }>,
) => Promise<{ ok: true; value: T } | { ok: false; error: string }>;

function RoomList({
  rooms,
  selectedIndex,
  isBusy,
  onSelect,
  onMove,
  onAdd,
}: {
  rooms: RoomWithPictures[];
  selectedIndex: number;
  isBusy: boolean;
  onSelect: (roomId: number) => void;
  onMove: (index: number, delta: -1 | 1) => void;
  onAdd: (name: string) => Promise<boolean>;
}) {
  const [newName, setNewName] = useState("");
  return (
    <div className="space-y-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">
        Rooms, in walking order
      </p>
      <ol className="space-y-1">
        {rooms.map((room, index) => (
          <li key={room.id} className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSelect(room.id)}
              aria-current={index === selectedIndex}
              className={`min-w-0 flex-1 rounded-md border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass ${
                index === selectedIndex
                  ? "border-brass bg-brass-soft text-ink"
                  : "border-line bg-paper-raised text-ink hover:border-brass"
              }`}
            >
              <span className="block truncate">{room.name}</span>
              <span className="text-xs text-muted">{plural(room.pictures.length, "picture")}</span>
            </button>
            <div className="flex flex-col">
              <button
                type="button"
                aria-label={`Move ${room.name} earlier`}
                disabled={isBusy || index === 0}
                onClick={() => onMove(index, -1)}
                className="rounded px-1.5 text-muted hover:text-ink disabled:opacity-30"
              >
                ▲
              </button>
              <button
                type="button"
                aria-label={`Move ${room.name} later`}
                disabled={isBusy || index === rooms.length - 1}
                onClick={() => onMove(index, 1)}
                className="rounded px-1.5 text-muted hover:text-ink disabled:opacity-30"
              >
                ▼
              </button>
            </div>
          </li>
        ))}
      </ol>
      <form
        className="flex gap-2"
        onSubmit={async (event) => {
          event.preventDefault();
          if (await onAdd(newName)) setNewName("");
        }}
      >
        <input
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          maxLength={80}
          placeholder={`Room ${rooms.length + 1}`}
          aria-label="New room name"
          className={INPUT_CLASS}
        />
        <Button type="submit" size="sm" disabled={isBusy || newName.trim() === ""}>
          Add room
        </Button>
      </form>
    </div>
  );
}

function RoomPanel({
  room,
  roomLayout,
  carpetPictures,
  wallPictures,
  isBusy,
  run,
  onDeleted,
}: {
  room: RoomWithPictures;
  roomLayout: RoomLayout;
  carpetPictures: readonly DashboardTextureItem[];
  wallPictures: readonly DashboardTextureItem[];
  isBusy: boolean;
  run: RunWrite;
  onDeleted: () => void;
}) {
  const [name, setName] = useState(room.name);
  const [isPickingAlbum, setIsPickingAlbum] = useState(false);
  const [isPickingFolder, setIsPickingFolder] = useState(false);
  const [isDressing, setIsDressing] = useState(false);

  const placementById = useMemo(
    () => new Map(roomLayout.placements.map((placement) => [placement.pictureId, placement])),
    [roomLayout],
  );
  const ignoredPins = useMemo(() => new Set(roomLayout.ignoredPinIds), [roomLayout]);
  const pictureIds = room.pictures.map((picture) => picture.id);

  const reportAdded = (result: { ok: boolean; value?: { added: number; alreadyPresent: number } }) => {
    if (result.ok && result.value !== undefined) {
      const { added, alreadyPresent } = result.value;
      notifySuccess(
        alreadyPresent > 0
          ? `Hung ${plural(added, "picture")}; ${alreadyPresent} already hung here`
          : `Hung ${plural(added, "picture")}`,
      );
    }
  };

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <form
          className="flex min-w-0 flex-1 gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void run("rename the room", () => renameRoomAction(room.id, name));
          }}
        >
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            aria-label="Room name"
            className={`${INPUT_CLASS} font-display`}
          />
          <Button type="submit" size="sm" variant="secondary" disabled={isBusy || name.trim() === "" || name === room.name}>
            Rename
          </Button>
        </form>
        <Button
          size="sm"
          variant="danger"
          disabled={isBusy}
          onClick={async () => {
            if (!window.confirm(`Delete the room “${room.name}” and take down its pictures? Your photos are not touched.`)) {
              return;
            }
            const result = await run("delete the room", () => deleteRoomAction(room.id));
            if (result.ok) onDeleted();
          }}
        >
          Delete room
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => setIsPickingAlbum(true)} disabled={isBusy}>
          Add from an album…
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setIsPickingFolder(true)} disabled={isBusy}>
          Add a folder…
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setIsDressing(true)} disabled={isBusy}>
          Room settings…
        </Button>
        <p className="text-xs text-muted">
          {plural(room.pictures.length, "picture")} · {roomLayout.size} m square · each wall has{" "}
          {roomLayout.slotsPerWall} positions
        </p>
      </div>
      {roomLayout.outgrewPreset && (
        <p className="text-xs text-brass-dark">
          This room is bigger than {SIZE_LABELS[room.settings.size]} so all {room.pictures.length} pictures fit.
        </p>
      )}

      {room.pictures.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line p-6 text-center text-sm text-muted">
          No pictures in this room yet.
        </p>
      ) : (
        <ol className="divide-y divide-line rounded-lg border border-line bg-paper-raised">
          {room.pictures.map((picture, index) => (
            <PictureRow
              key={picture.id}
              picture={picture}
              index={index}
              count={room.pictures.length}
              roomLayout={roomLayout}
              placement={placementById.get(picture.id)}
              isPinIgnored={ignoredPins.has(picture.id)}
              isBusy={isBusy}
              run={run}
              onMove={(delta) =>
                void run("reorder the pictures", () =>
                  reorderRoomPicturesAction(room.id, moved(pictureIds, index, delta)),
                )
              }
              onRemove={() =>
                void run("take the picture down", () => removePicturesFromRoomAction(room.id, [picture.id]))
              }
            />
          ))}
        </ol>
      )}

      {isDressing && (
        <Modal title="Room settings" description={room.name} onClose={() => setIsDressing(false)} isBusy={isBusy}>
          <RoomSettingsForm
            initial={room.settings}
            carpetPictures={carpetPictures}
            wallPictures={wallPictures}
            submitLabel="Save"
            isBusy={isBusy}
            onCancel={() => setIsDressing(false)}
            onSubmit={async (settings) => {
              const result = await run("save the room settings", () => updateRoomSettingsAction(room.id, settings));
              if (result.ok) setIsDressing(false);
            }}
          />
        </Modal>
      )}
      {isPickingAlbum && (
        <AlbumPicker
          onClose={() => setIsPickingAlbum(false)}
          onPick={async (albumId) => {
            const result = await run("add the album", () => addAlbumToRoomAction(room.id, albumId));
            reportAdded(result);
            if (result.ok) setIsPickingAlbum(false);
          }}
        />
      )}
      {isPickingFolder && (
        <FolderPicker
          isBusy={isBusy}
          onClose={() => setIsPickingFolder(false)}
          onPick={async (folder) => {
            const result = await run("add the folder", () => addFolderToRoomAction(room.id, folder));
            reportAdded(result);
            if (result.ok) setIsPickingFolder(false);
          }}
        />
      )}
    </div>
  );
}

function PictureRow({
  picture,
  index,
  count,
  roomLayout,
  placement,
  isPinIgnored,
  isBusy,
  run,
  onMove,
  onRemove,
}: {
  picture: RoomPicture;
  index: number;
  count: number;
  roomLayout: RoomLayout;
  placement: { wall: Wall; slot: number; frameStyle: FrameStyleName } | undefined;
  isPinIgnored: boolean;
  isBusy: boolean;
  run: RunWrite;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const [note, setNote] = useState(picture.note);

  // Every position a picture can hang in on each wall: the occupied ones plus the free
  // ones. Doorway positions are in neither list, so they are never offered.
  const positionsByWall = useMemo(() => {
    const map = new Map<Wall, number[]>();
    for (const slot of [...roomLayout.placements, ...roomLayout.freeSlots]) {
      map.set(slot.wall, [...(map.get(slot.wall) ?? []), slot.slot]);
    }
    for (const list of map.values()) list.sort((a, b) => a - b);
    return map;
  }, [roomLayout]);

  const pinnedHere = (wall: Wall, slot: number) =>
    roomLayout.placements.find((other) => other.pinned && other.wall === wall && other.slot === slot);

  const pinTo = (wall: Wall, slot: number) =>
    void run("pin the picture", () => pinPictureAction(picture.id, wall, slot));

  const onWallChange = (value: string) => {
    if (value === "") {
      void run("unpin the picture", () => unpinPictureAction(picture.id));
      return;
    }
    const wall = value as Wall;
    // The first free position on that wall, else the first one (which swaps).
    const free = roomLayout.freeSlots.find((slot) => slot.wall === wall);
    const first = positionsByWall.get(wall)?.[0];
    const slot = free?.slot ?? first;
    if (slot !== undefined) pinTo(wall, slot);
  };

  const isPinned = picture.pinWall !== "";
  const wallPositions = isPinned ? positionsByWall.get(picture.pinWall as Wall) ?? [] : [];

  return (
    <li className="flex gap-3 p-3 max-lg:flex-col">
      <div className="flex shrink-0 items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- an authenticated API route */}
        <img
          src={stripThumbUrl(picture.relativePath)}
          alt=""
          loading="lazy"
          className="h-20 w-20 rounded object-cover"
        />
        <div className="flex flex-col">
          <button
            type="button"
            aria-label="Hang earlier"
            disabled={isBusy || index === 0}
            onClick={() => onMove(-1)}
            className="rounded px-1.5 text-muted hover:text-ink disabled:opacity-30"
          >
            ▲
          </button>
          <button
            type="button"
            aria-label="Hang later"
            disabled={isBusy || index === count - 1}
            onClick={() => onMove(1)}
            className="rounded px-1.5 text-muted hover:text-ink disabled:opacity-30"
          >
            ▼
          </button>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-mono text-sm text-ink">{fileNameOf(picture.relativePath)}</p>
            <p className="truncate text-xs text-muted">
              {placement !== undefined &&
                `${WALL_LABELS[placement.wall]}, position ${placement.slot + 1}${isPinned && !isPinIgnored ? " · pinned" : ""}`}
            </p>
            {isPinIgnored && (
              <p className="text-xs text-brass-dark">
                Its pin can&apos;t be kept in this room as it is now, so it hangs elsewhere. The pin
                comes back if there is room for it again.
              </p>
            )}
          </div>
          <Button size="sm" variant="secondary" disabled={isBusy} onClick={onRemove}>
            Take down
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs text-muted" htmlFor={`pin-wall-${picture.id}`}>
            Pin
          </label>
          <select
            id={`pin-wall-${picture.id}`}
            value={picture.pinWall}
            disabled={isBusy}
            onChange={(event) => onWallChange(event.target.value)}
            className="rounded-md border border-line bg-paper px-2 py-1 text-sm text-ink"
          >
            <option value="">Auto</option>
            {WALL_ORDER.map((wall) => (
              <option key={wall} value={wall}>
                {WALL_LABELS[wall]}
              </option>
            ))}
          </select>
          {isPinned && (
            <select
              aria-label="Position on the wall, from the left"
              value={picture.pinSlot}
              disabled={isBusy}
              onChange={(event) => pinTo(picture.pinWall as Wall, Number(event.target.value))}
              className="rounded-md border border-line bg-paper px-2 py-1 text-sm text-ink"
            >
              {!wallPositions.includes(picture.pinSlot) && (
                <option value={picture.pinSlot}>Position {picture.pinSlot + 1} (not available)</option>
              )}
              {wallPositions.map((slot) => {
                const other = pinnedHere(picture.pinWall as Wall, slot);
                const swaps = other !== undefined && other.pictureId !== picture.id;
                return (
                  <option key={slot} value={slot}>
                    Position {slot + 1}
                    {swaps ? ` (swaps with ${fileNameOf(other.relativePath)})` : ""}
                  </option>
                );
              })}
            </select>
          )}

          <label className="ml-2 text-xs text-muted" htmlFor={`frame-${picture.id}`}>
            Frame
          </label>
          <select
            id={`frame-${picture.id}`}
            value={picture.frameStyle}
            disabled={isBusy}
            onChange={(event) =>
              void run("change the frame", () => setPictureFrameAction(picture.id, event.target.value))
            }
            className={SELECT_CLASS}
          >
            {/* The mix's pick is named, so "Auto" isn't a mystery. */}
            <option value="">
              Auto{picture.frameStyle === "" && placement !== undefined ? ` (${FRAME_LABELS[placement.frameStyle]})` : ""}
            </option>
            {FRAME_STYLE_NAMES.map((name) => (
              <option key={name} value={name}>
                {FRAME_LABELS[name]}
              </option>
            ))}
          </select>
        </div>

        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          onBlur={() => {
            if (note.trim() !== picture.note) {
              void run("save the note", () => setPictureNoteAction(picture.id, note));
            }
          }}
          maxLength={2000}
          rows={2}
          placeholder="A note about this picture, shown when it's opened in the walk-through"
          aria-label="Curation note"
          className={INPUT_CLASS}
        />
      </div>
    </li>
  );
}

function AlbumPicker({ onPick, onClose }: { onPick: (albumId: number) => void; onClose: () => void }) {
  const [albums, setAlbums] = useState<AlbumSummary[] | undefined>(undefined);
  useEffect(() => {
    let isCurrent = true;
    void listAlbumsForExhibitionAction().then((loaded) => {
      if (isCurrent) setAlbums(loaded);
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  return (
    <Modal title="Add from an album" description="Every photo in the album is hung, in the album's order." onClose={onClose}>
      {albums === undefined ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : albums.length === 0 ? (
        <p className="text-sm text-muted">There are no albums yet.</p>
      ) : (
        <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
          {albums.map((album) => (
            <li key={album.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm text-ink">{album.name}</p>
                <p className="text-xs text-muted">{plural(album.photoCount, "photo")}</p>
              </div>
              <Button size="sm" disabled={album.photoCount === 0} onClick={() => onPick(album.id)}>
                Add
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function FolderPicker({
  isBusy,
  onPick,
  onClose,
}: {
  isBusy: boolean;
  onPick: (folder: string) => void;
  onClose: () => void;
}) {
  const [folder, setFolder] = useState("");
  const [listing, setListing] = useState<{ folders: string[]; photos: string[]; error?: string } | undefined>();

  useEffect(() => {
    let isCurrent = true;
    void listArchiveFolderAction(folder).then((result) => {
      if (!isCurrent) return;
      setListing(
        result.ok
          ? { folders: result.folders ?? [], photos: result.photos ?? [] }
          : { folders: [], photos: [], error: result.error },
      );
    });
    return () => {
      isCurrent = false;
    };
  }, [folder]);

  const segments = folder === "" ? [] : folder.split("/");

  return (
    <Modal
      title="Add a folder"
      description="Hangs the photos in the folder you pick (not its subfolders)."
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={isBusy || folder === "" || listing === undefined || listing.photos.length === 0}
            onClick={() => onPick(folder)}
          >
            {listing !== undefined && listing.photos.length > 0
              ? `Hang ${plural(listing.photos.length, "photo")}`
              : "Hang photos"}
          </Button>
        </div>
      }
    >
      <nav className="mb-3 flex flex-wrap items-center gap-1 text-sm" aria-label="Folder path">
        <button type="button" className="text-brass-dark hover:underline" onClick={() => setFolder("")}>
          Archive
        </button>
        {segments.map((segment, index) => (
          <span key={index} className="flex items-center gap-1">
            <span className="text-muted">/</span>
            <button
              type="button"
              className="text-brass-dark hover:underline"
              onClick={() => setFolder(segments.slice(0, index + 1).join("/"))}
            >
              {segment}
            </button>
          </span>
        ))}
      </nav>
      {listing === undefined ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : listing.error !== undefined ? (
        <p className="text-sm text-red-500">{listing.error}</p>
      ) : (
        <>
          <p className="mb-2 text-xs text-muted">{plural(listing.photos.length, "photo")} in this folder</p>          <ul className="max-h-[50vh] divide-y divide-line overflow-y-auto">
            {listing.folders.map((name) => (
              <li key={name}>
                <button
                  type="button"
                  className="w-full py-2 text-left text-sm text-ink hover:text-brass-dark"
                  onClick={() => setFolder(folder === "" ? name : `${folder}/${name}`)}
                >
                  {name}/
                </button>
              </li>
            ))}
            {listing.folders.length === 0 && <li className="py-2 text-sm text-muted">No subfolders.</li>}
          </ul>
        </>
      )}
    </Modal>
  );
}

/**
 * How a room is dressed: floor, size, wall, furniture and plants. Shared by Room
 * settings (one room) and Exhibition settings (the defaults new rooms copy), which
 * passes `extraAction` for "apply to every room". Sends the whole form on save.
 */
function RoomSettingsForm({
  initial,
  carpetPictures,
  wallPictures,
  submitLabel,
  isBusy,
  onSubmit,
  onCancel,
  extraAction,
}: {
  initial: RoomSettings;
  /** The texture library's `carpet` and `wall` pictures (Admin → App Texture). */
  carpetPictures: readonly DashboardTextureItem[];
  wallPictures: readonly DashboardTextureItem[];
  submitLabel: string;
  isBusy: boolean;
  onSubmit: (settings: RoomSettings) => void;
  onCancel: () => void;
  extraAction?: { label: string; onClick: (settings: RoomSettings) => void };
}) {
  const [settings, setSettings] = useState(initial);
  // The colour picker always needs a value; "use the theme's" is a separate choice.
  const [useThemeColor, setUseThemeColor] = useState(initial.wallColor === "");
  const [pickedColor, setPickedColor] = useState(initial.wallColor === "" ? "#e9e4d8" : initial.wallColor);
  const set = <K extends keyof RoomSettings>(key: K, value: RoomSettings[K]) =>
    setSettings((current) => ({ ...current, [key]: value }));
  // A picture deleted from the library since it was chosen shows as None, and is
  // cleared on save rather than refused, as Library View's settings do.
  const inLibrary = (pictures: readonly DashboardTextureItem[], id: number | null) =>
    id !== null && pictures.some((picture) => picture.id === id) ? id : null;
  const carpetPictureId = inLibrary(carpetPictures, settings.carpetTextureId);
  const wallPictureId = inLibrary(wallPictures, settings.wallTextureId);
  const result = (): RoomSettings => ({
    ...settings,
    wallColor: useThemeColor ? "" : pickedColor,
    carpetTextureId: carpetPictureId,
    wallTextureId: wallPictureId,
  });
  const noPictures = (what: string) => (
    <p className="text-xs text-muted">
      No {what} pictures yet. An admin adds them under Administration → Configuration → App Texture, as {what}{" "}
      pictures.
    </p>
  );

  const field = "flex flex-col gap-1";
  const label = "text-sm font-medium text-ink";
  const choice = "flex items-center gap-2 text-sm text-ink";

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(result());
      }}
    >
      <fieldset className="space-y-2">
        <legend className={label}>Flooring</legend>
        <div className="flex flex-wrap gap-4">
          <label className={choice}>
            <input type="radio" checked={settings.floor === "wood"} onChange={() => set("floor", "wood")} />
            Wooden floor
          </label>
          <label className={choice}>
            <input type="radio" checked={settings.floor === "carpet"} onChange={() => set("floor", "carpet")} />
            Carpet
          </label>
        </div>
        {settings.floor === "carpet" && (
          <div className="flex flex-wrap gap-3">
            <label className={field}>
              <span className="text-xs text-muted">Pattern</span>
              <select
                value={settings.carpetPattern}
                onChange={(event) => set("carpetPattern", event.target.value as CarpetPattern)}
                className={SELECT_CLASS}
              >
                {CARPET_PATTERNS.map((pattern) => (
                  <option key={pattern} value={pattern}>
                    {CARPET_PATTERN_LABELS[pattern]}
                  </option>
                ))}
              </select>
            </label>
            <label className={field}>
              <span className="text-xs text-muted">Colour</span>
              <select
                value={settings.carpetColor}
                onChange={(event) => set("carpetColor", event.target.value as CarpetColor)}
                className={SELECT_CLASS}
              >
                {CARPET_COLORS.map((color) => (
                  <option key={color} value={color}>
                    {CARPET_COLOR_LABELS[color]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        {settings.floor === "carpet" && (
          <div>
            <p className="text-xs text-muted">
              Or a carpet picture from the texture library, which replaces the pattern. None keeps the pattern.
            </p>
            {carpetPictures.length === 0 ? (
              noPictures("carpet")
            ) : (
              <TextureTileGrid
                textures={carpetPictures}
                selectedId={carpetPictureId ?? undefined}
                onSelect={(id) => set("carpetTextureId", id ?? null)}
                noneTitle="Use the pattern"
                disabled={isBusy}
                className="mt-2"
              />
            )}
          </div>
        )}
      </fieldset>

      <label className={field}>
        <span className={label}>Room size</span>
        <select
          value={settings.size}
          onChange={(event) => set("size", event.target.value as RoomSize)}
          className={`${SELECT_CLASS} self-start`}
        >
          {ROOM_SIZES.map((size) => (
            <option key={size} value={size}>
              {SIZE_LABELS[size]}
            </option>
          ))}
        </select>
        <span className="text-xs text-muted">A room grows past its size when it holds more pictures than fit.</span>
      </label>

      <fieldset className="space-y-2">
        <legend className={label}>Walls</legend>
        <div className="flex flex-wrap gap-4">
          <label className={choice}>
            <input type="radio" checked={settings.wallMode === "color"} onChange={() => set("wallMode", "color")} />
            Colour
          </label>
          <label className={choice}>
            <input type="radio" checked={settings.wallMode === "texture"} onChange={() => set("wallMode", "texture")} />
            Texture
          </label>
        </div>
        {settings.wallMode === "texture" && (
          <label className={field}>
            <span className="text-xs text-muted">Texture</span>
            <select
              value={settings.wallTexture}
              onChange={(event) => set("wallTexture", event.target.value as WallTexture)}
              className={`${SELECT_CLASS} self-start`}
            >
              {WALL_TEXTURES.map((texture) => (
                <option key={texture} value={texture}>
                  {WALL_TEXTURE_LABELS[texture]}
                </option>
              ))}
            </select>
          </label>
        )}
        {settings.wallMode === "texture" && (
          <div>
            <p className="text-xs text-muted">
              Or a wall picture from the texture library, which replaces the texture and shows exactly as
              uploaded (the colour doesn&apos;t tint it). None keeps the texture.
            </p>
            {wallPictures.length === 0 ? (
              noPictures("wall")
            ) : (
              <TextureTileGrid
                textures={wallPictures}
                selectedId={wallPictureId ?? undefined}
                onSelect={(id) => set("wallTextureId", id ?? null)}
                noneTitle="Use the texture"
                disabled={isBusy}
                className="mt-2"
              />
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <label className={choice}>
            <input type="checkbox" checked={useThemeColor} onChange={(event) => setUseThemeColor(event.target.checked)} />
            The theme&apos;s wall colour
          </label>
          <label className={choice}>
            <span className="text-xs text-muted">{settings.wallMode === "texture" ? "Tint" : "Colour"}</span>
            <input
              type="color"
              value={pickedColor}
              disabled={useThemeColor}
              onChange={(event) => setPickedColor(event.target.value)}
              className="h-8 w-12 cursor-pointer rounded border border-line bg-paper disabled:opacity-40"
              aria-label="Wall colour"
            />
          </label>
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className={label}>Furnishings</legend>
        <label className={choice}>
          <input type="checkbox" checked={settings.furniture} onChange={(event) => set("furniture", event.target.checked)} />
          Furniture: benches; in rooms 14 m and up, armchairs and a sideboard too
        </label>
        <label className={choice}>
          <input type="checkbox" checked={settings.plants} onChange={(event) => set("plants", event.target.checked)} />
          Potted plants in the corners
        </label>
      </fieldset>

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={isBusy}>
          Cancel
        </Button>
        {extraAction !== undefined && (
          <Button type="button" variant="secondary" disabled={isBusy} onClick={() => extraAction.onClick(result())}>
            {extraAction.label}
          </Button>
        )}
        <Button type="submit" disabled={isBusy}>
          {isBusy ? "Working…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
