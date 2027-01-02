"use client";

// Video Library → Library View → the Library settings card (Min, 2026-12-31, migrations
// 0225 and 0227): how each of the three rooms is dressed. One tab per room; in each, the
// shared `RoomDressingFields` (as Exhibitions' Room settings use): the room's size, its
// floor (wooden planks, or a drawn carpet, or a carpet picture), its walls (a drawn
// finish or a wall picture, in the theme's colour or a chosen one), and its furniture
// and potted plants; and, Library View's own, "A movie projector" (0228). Save writes
// the room and the building is rebuilt with it.
//
// The carpet and wall pictures come from the app's one texture library (Admin →
// Configuration → App Texture), as Carpet and Wall pictures. Only an admin uploads
// there; everyone with Video Library chooses from them here.
//
// Route-local: one settings card bound to this screen's actions.
//
// Below the rooms, the walk-through's graphics quality (2027-01-01): one setting for the
// whole library, saved on its own, via the shared `WalkthroughQualityFields`.
//
// Narrow behaviour: the same card. The room tabs and the choice buttons wrap; the
// picture grids step down to two columns (TextureTileGrid's own grid).

import { useState } from "react";
import { WalkthroughQualityFields } from "@/components/walkthrough-quality-fields";
import type { WalkthroughQuality } from "@/lib/walkthrough-quality/types";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import {
  pictureStillInLibrary,
  RoomDressingFields,
  roomDressingError,
  type RoomDressing,
} from "@/components/room-dressing-fields";
import { Tabs, type TabItem } from "@/components/tabs";
import { ToggleSwitch } from "@/components/toggle-switch";
import type { DashboardTextureItem } from "@/lib/dashboard-texture";
import type { LibraryRoomSize } from "@/lib/video-library/library-floor-plan";
import {
  DEFAULT_LIBRARY_ROOM,
  type LibraryRoomSettings,
  type LibraryRoomSettingsByKind,
} from "@/lib/video-library/library-room-settings";
import { LIBRARY_ROOMS, type LibraryRoomKind } from "@/lib/video-library/library-view";
import {
  resetLibraryRoomSettingsAction,
  saveLibraryRoomSettingsAction,
  saveLibraryWalkQualityAction,
} from "./video-library-library-settings-actions";

const SIZES: { value: LibraryRoomSize; label: string }[] = [
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
  { value: "huge", label: "Huge" },
];

/** A room's saved settings, as the shared fields edit them. */
function toDressing(settings: LibraryRoomSettings): RoomDressing<LibraryRoomSize> {
  return {
    size: settings.size,
    floor: settings.floor,
    carpetPattern: settings.carpetPattern,
    carpetColor: settings.carpetColor,
    carpetPictureId: settings.carpetTextureId,
    wallTexture: settings.wallTexture,
    wallPictureId: settings.wallTextureId,
    wallColor: settings.wallColor,
    furniture: settings.showFurniture,
    plants: settings.showPlants,
  };
}

/** One room's form. Keyed by room, so each tab keeps its own draft. */
function RoomSettingsForm({
  kind,
  saved,
  wallTextures,
  carpetTextures,
  onSaved,
}: {
  kind: LibraryRoomKind;
  saved: LibraryRoomSettings;
  wallTextures: readonly DashboardTextureItem[];
  carpetTextures: readonly DashboardTextureItem[];
  onSaved: (settings: LibraryRoomSettings | undefined) => void;
}) {
  const [draft, setDraft] = useState(() => toDressing(saved));
  // Library View's own, beside the shared dressing (0228).
  const [projector, setProjector] = useState(saved.showProjector);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  const draftError = roomDressingError(draft);

  async function run(action: () => Promise<{ ok: boolean; error?: string; settings?: LibraryRoomSettings }>, done: string) {
    setIsBusy(true);
    setError(undefined);
    setNote(undefined);
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.error ?? "Something went wrong.");
        return;
      }
      onSaved(result.settings);
      setNote(done);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setIsBusy(false);
    }
  }

  const save = () =>
    void run(
      () =>
        saveLibraryRoomSettingsAction(kind, {
          size: draft.size,
          floor: draft.floor,
          carpetPattern: draft.carpetPattern,
          carpetColor: draft.carpetColor,
          // A picture since deleted from the library is cleared, as the room draws it.
          carpetTextureId: pictureStillInLibrary(carpetTextures, draft.carpetPictureId),
          wallColor: draft.wallColor,
          wallTexture: draft.wallTexture,
          wallTextureId: pictureStillInLibrary(wallTextures, draft.wallPictureId),
          showFurniture: draft.furniture,
          showPlants: draft.plants,
          showProjector: projector,
        }),
      "Saved. The room has been rebuilt.",
    );

  const reset = () =>
    void run(async () => {
      const result = await resetLibraryRoomSettingsAction(kind);
      if (result.ok) {
        setDraft(toDressing(DEFAULT_LIBRARY_ROOM));
        setProjector(DEFAULT_LIBRARY_ROOM.showProjector);
      }
      return result;
    }, "The room is back the way it was first built.");

  return (
    <div className="space-y-5 pt-3">
      <RoomDressingFields
        value={draft}
        onChange={(next) => {
          setDraft(next);
          setNote(undefined);
        }}
        sizes={SIZES}
        sizeHint="A bigger room is wider and taller, with more bookcases to each stack. It still grows deeper with the cards it holds."
        carpetPictures={carpetTextures}
        wallPictures={wallTextures}
        wallPictureTinted
        furnitureHint="The reading corner: couch, armchair, tables, chairs, rugs and lamps."
        disabled={isBusy}
      />

      <div className="grid gap-2 sm:grid-cols-2">
        <ToggleSwitch
          label="A movie projector"
          description="A screen on the reading corner's wall. A video's page in the book gets ▶ Project: the lights dim and it plays on the screen."
          checked={projector}
          onChange={(next) => {
            setProjector(next);
            setNote(undefined);
          }}
          disabled={isBusy}
        />
      </div>

      {error !== undefined && (
        <p role="alert" className="text-xs text-red-400">
          {error}
        </p>
      )}
      {error === undefined && note !== undefined && (
        <p role="status" className="text-xs text-brass">
          {note}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={reset} disabled={isBusy}>
          Reset room
        </Button>
        <Button onClick={save} disabled={isBusy || draftError !== undefined}>
          {isBusy ? "Saving…" : "Save room"}
        </Button>
      </div>
    </div>
  );
}

/** The walk-through's graphics quality, for the whole library. */
function QualityForm({ saved }: { saved: WalkthroughQuality }) {
  const [draft, setDraft] = useState(saved);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();

  const save = async () => {
    setIsBusy(true);
    setError(undefined);
    setNote(undefined);
    try {
      const result = await saveLibraryWalkQualityAction(draft);
      if (!result.ok) setError(result.error ?? "Something went wrong.");
      else setNote("Saved. The building has been rebuilt.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="mt-5 space-y-4 border-t border-line pt-4">
      <p className="font-display text-base text-ink">Graphics quality</p>
      <WalkthroughQualityFields
        value={draft}
        onChange={(next) => {
          setDraft(next);
          setNote(undefined);
        }}
        disabled={isBusy}
      />
      {error !== undefined && (
        <p role="alert" className="text-xs text-red-400">
          {error}
        </p>
      )}
      {error === undefined && note !== undefined && (
        <p role="status" className="text-xs text-brass">
          {note}
        </p>
      )}
      <div className="flex justify-end">
        <Button onClick={() => void save()} disabled={isBusy}>
          {isBusy ? "Saving…" : "Save graphics"}
        </Button>
      </div>
    </div>
  );
}

export function VideoLibraryLibrarySettings({
  rooms,
  quality,
  wallTextures,
  carpetTextures,
}: {
  rooms: LibraryRoomSettingsByKind;
  /** The walk-through's graphics quality (2027-01-01). */
  quality: WalkthroughQuality;
  wallTextures: readonly DashboardTextureItem[];
  carpetTextures: readonly DashboardTextureItem[];
}) {
  // What is saved, kept here too so switching tabs and back shows the latest save
  // before the page's own refresh lands.
  const [saved, setSaved] = useState(rooms);

  const items: TabItem[] = LIBRARY_ROOMS.map(({ kind, name }) => ({
    key: kind,
    label: name,
    content: (
      <RoomSettingsForm
        key={kind}
        kind={kind}
        saved={saved[kind]}
        wallTextures={wallTextures}
        carpetTextures={carpetTextures}
        onSaved={(settings) => {
          if (settings !== undefined) setSaved((current) => ({ ...current, [kind]: settings }));
        }}
      />
    ),
  }));

  return (
    <CollapsibleCard title="Library settings">
      <p className="text-xs text-muted">
        How each room is dressed, for everyone in the household. Each room saves on its own.
      </p>
      <Tabs items={items} />
      <QualityForm saved={quality} />
    </CollapsibleCard>
  );
}
