"use client";

// Video Library → Library View → the Library settings card (Min, 2026-12-31, migration
// 0225): how each of the three rooms is dressed. One tab per room; in each, the room's
// size, its floor (wooden planks, or carpet with a pattern from the texture library),
// its wall colour and wall paper, and switches for its furniture and potted plants.
// Save writes the room and the building is rebuilt with it.
//
// The carpet and wall pictures come from the app's one texture library (Admin →
// Configuration → App Texture), as Carpet and Wall pictures. Only an admin uploads
// there; everyone with Video Library chooses from them here.
//
// Route-local: one settings card bound to this screen's actions.
//
// Narrow behaviour: the same card. The room tabs and the choice buttons wrap; the
// picture grids step down to two columns (TextureTileGrid's own grid).

import { useState } from "react";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { ColorField } from "@/components/color-field";
import { Tabs, type TabItem } from "@/components/tabs";
import { TextureTileGrid } from "@/components/texture-tile-grid";
import { ToggleSwitch } from "@/components/toggle-switch";
import type { DashboardTextureItem } from "@/lib/dashboard-texture";
import type { LibraryRoomSize } from "@/lib/video-library/library-floor-plan";
import type { LibraryFloor, LibraryRoomSettings, LibraryRoomSettingsByKind } from "@/lib/video-library/library-room-settings";
import { LIBRARY_ROOMS, type LibraryRoomKind } from "@/lib/video-library/library-view";
import { resetLibraryRoomSettingsAction, saveLibraryRoomSettingsAction } from "./video-library-library-settings-actions";

const SIZES: { value: LibraryRoomSize; label: string }[] = [
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
  { value: "huge", label: "Huge" },
];

const FLOORS: { value: LibraryFloor; label: string }[] = [
  { value: "wood", label: "Wooden floor" },
  { value: "carpet", label: "Carpet" },
];

/** The colour the picker starts on when the walls leave the theme's colour. */
const FIRST_WALL_COLOR = "#e8e0d0";

const isHex = (value: string) => /^#[0-9a-fA-F]{6}$/.test(value);

/** A row of mutually exclusive choices, as buttons. */
function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled: boolean;
}) {
  return (
    <fieldset>
      <legend className="text-xs font-medium text-ink">{label}</legend>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {options.map((option) => (
          <Button
            key={option.value}
            size="sm"
            variant={option.value === value ? "primary" : "secondary"}
            ariaPressed={option.value === value}
            onClick={() => onChange(option.value)}
            disabled={disabled}
          >
            {option.label}
          </Button>
        ))}
      </div>
    </fieldset>
  );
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
  const [draft, setDraft] = useState(saved);
  // The colour field's text, which may be mid-edit; `draft.wallColor` holds it once valid.
  const [colorText, setColorText] = useState(saved.wallColor ?? FIRST_WALL_COLOR);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();

  const patch = (next: Partial<LibraryRoomSettings>) => {
    setDraft((current) => ({ ...current, ...next }));
    setNote(undefined);
  };
  // A picture since deleted from the library shows as none, as the room draws it.
  const carpetId = carpetTextures.some((item) => item.id === draft.carpetTextureId) ? draft.carpetTextureId : undefined;
  const wallId = wallTextures.some((item) => item.id === draft.wallTextureId) ? draft.wallTextureId : undefined;
  const colorError = draft.wallColor !== undefined && !isHex(colorText) ? "Give the colour as #rrggbb." : undefined;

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
      () => saveLibraryRoomSettingsAction(kind, { ...draft, carpetTextureId: carpetId, wallTextureId: wallId }),
      "Saved. The room has been rebuilt.",
    );

  const reset = () =>
    void run(async () => {
      const result = await resetLibraryRoomSettingsAction(kind);
      if (result.ok) {
        setDraft({
          size: "medium",
          floor: "wood",
          carpetTextureId: undefined,
          wallColor: undefined,
          wallTextureId: undefined,
          showFurniture: true,
          showPlants: true,
        });
        setColorText(FIRST_WALL_COLOR);
      }
      return result;
    }, "The room is back the way it was first built.");

  const emptyLibrary = (what: string) => (
    <p className="mt-2 rounded-md border border-dashed border-line px-3 py-2 text-xs text-muted">
      No {what} pictures yet. An admin adds them under Administration → Configuration → App Texture, as the{" "}
      {what === "carpet" ? "Carpet" : "Wall"} type.
    </p>
  );

  return (
    <div className="space-y-5 pt-3">
      <Choices
        label="Room size"
        options={SIZES}
        value={draft.size}
        onChange={(size) => patch({ size })}
        disabled={isBusy}
      />
      <p className="-mt-3 text-xs text-muted">
        A bigger room is wider and taller, with more bookcases to each stack. It still grows deeper with the cards it
        holds.
      </p>

      <div>
        <Choices
          label="Floor"
          options={FLOORS}
          value={draft.floor}
          onChange={(floor) => patch({ floor })}
          disabled={isBusy}
        />
        {draft.floor === "carpet" && (
          <div className="mt-3">
            <p className="text-xs font-medium text-ink">Carpet pattern</p>
            {carpetTextures.length === 0 ? (
              emptyLibrary("carpet")
            ) : (
              <TextureTileGrid
                textures={carpetTextures}
                selectedId={carpetId}
                onSelect={(id) => patch({ carpetTextureId: id })}
                disabled={isBusy}
                noneTitle="Plain carpet"
                className="mt-2"
              />
            )}
          </div>
        )}
      </div>

      <div>
        <p className="text-xs font-medium text-ink">Wall colour</p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          <Button
            size="sm"
            variant={draft.wallColor === undefined ? "primary" : "secondary"}
            ariaPressed={draft.wallColor === undefined}
            onClick={() => patch({ wallColor: undefined })}
            disabled={isBusy}
          >
            Theme colour
          </Button>
          <Button
            size="sm"
            variant={draft.wallColor !== undefined ? "primary" : "secondary"}
            ariaPressed={draft.wallColor !== undefined}
            onClick={() => patch({ wallColor: isHex(colorText) ? colorText : FIRST_WALL_COLOR })}
            disabled={isBusy}
          >
            Choose a colour
          </Button>
        </div>
        {draft.wallColor !== undefined && (
          <ColorField
            label="Colour"
            value={colorText}
            onChange={(next) => {
              setColorText(next);
              if (isHex(next)) patch({ wallColor: next });
            }}
            hint="Plaster is painted this colour; a wall paper is tinted by it."
            error={colorError}
            disabled={isBusy}
            className="mt-2 max-w-xs"
          />
        )}
      </div>

      <div>
        <p className="text-xs font-medium text-ink">Wall texture</p>
        {wallTextures.length === 0 ? (
          emptyLibrary("wall")
        ) : (
          <TextureTileGrid
            textures={wallTextures}
            selectedId={wallId}
            onSelect={(id) => patch({ wallTextureId: id })}
            disabled={isBusy}
            noneTitle="Plain plaster"
            className="mt-2"
          />
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <ToggleSwitch
          label="Furniture"
          description="The reading corner: couch, armchair, tables, chairs, rugs and lamps."
          checked={draft.showFurniture}
          onChange={(showFurniture) => patch({ showFurniture })}
          disabled={isBusy}
        />
        <ToggleSwitch
          label="Potted plants"
          checked={draft.showPlants}
          onChange={(showPlants) => patch({ showPlants })}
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
        <Button onClick={save} disabled={isBusy || colorError !== undefined}>
          {isBusy ? "Saving…" : "Save room"}
        </Button>
      </div>
    </div>
  );
}

export function VideoLibraryLibrarySettings({
  rooms,
  wallTextures,
  carpetTextures,
}: {
  rooms: LibraryRoomSettingsByKind;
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
    </CollapsibleCard>
  );
}
