"use client";

// The Journal entry form on compact — New, Edit and Review Data's merge draft.
// Mock: docs/mockups/journal-new-entry-compact-mockup.html.
//
//   when        Date pill, Time pill ("Add time" stamps now; then the native picker)
//   Title       focused on New, so the keyboard opens there
//   Content     takes the rest of the screen; handwriting and fullscreen toggles
//   Details     chips — Categories, Tags, Location, Weather, People
//               [+ Edit: Clips, Entry details]. Each opens a bottom sheet.
//   bar         Close, Pin, [⋯ More], Save. Sticky above the shared section bar.
//
// One of the deliberate compact-only screens (design.md → *Compact-only screens*).
// It draws a different layout over the **same form**: every field, save, fetch and
// unsaved-changes rule is `useJournalEntryForm`, shared with the desktop layout.
//
// Weather is fetched only when the writer asks — the two buttons in the Location
// & Weather sheet. Nothing here fetches on open.

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/button";
import { DetailChip } from "@/components/detail-chip";
import { IconSelect } from "@/components/icon-select";
import { Modal } from "@/components/modal";
import { SlotIcon } from "@/components/slot-icon";
import { TokenPicker } from "@/components/token-picker";
import { TreeIcon } from "@/components/tree-icons";
import { getIconSlot } from "@/lib/icons";
import {
  summarizeCount,
  summarizeLocations,
  summarizeNames,
  summarizeWeather,
  type EntryDetailSummary,
} from "@/lib/journal";
import { listClipsForEntryAction } from "./clips-actions";
import { JournalEntryClipsField } from "./journal-entry-clips-field";
import {
  JournalDraftLine,
  JournalEntryEditorOverlays,
  KeyIcon,
  LockClosedIcon,
  LockOpenIcon,
  sourceLabel,
} from "./journal-entry-editor-parts";
import { JournalEntryPersonsField } from "./journal-entry-persons-field";
import { JournalLocationPicker } from "./journal-location-picker";
import {
  INPUT_BASE_CLASS,
  INPUT_CLASS,
  nowIso,
  useJournalEntryForm,
  type JournalEntryEditorProps,
} from "./use-journal-entry-form";

// Module scope: the registry is static. Date/Time and Categories & Tags reuse the
// desktop form's group slots; the rest are this layout's own (slots.ts).
const DATE_TIME_SLOT = getIconSlot("journal_group_date_time")!;
const CATEGORIES_TAGS_SLOT = getIconSlot("journal_group_categories_tags")!;
const LOCATION_SLOT = getIconSlot("journal_group_location")!;
const WEATHER_SLOT = getIconSlot("journal_group_weather")!;
const PEOPLE_SLOT = getIconSlot("journal_group_people")!;
const CLIPS_SLOT = getIconSlot("journal_group_clips")!;
const ENTRY_DETAILS_SLOT = getIconSlot("journal_group_entry_details")!;

/** Which bottom sheet is open. One at a time — a sheet over a sheet is a maze on a phone. */
type SheetId = "taxonomy" | "place" | "people" | "clips" | "details" | "more";

// Pills and the bar's square buttons: 44px tall, the touch-target floor.
const PILL_CLASS =
  "inline-flex h-11 items-center gap-2 rounded-full border border-line bg-paper-raised px-3 text-sm text-ink focus-within:ring-2 focus-within:ring-brass";
const SQUARE_CLASS = "!h-11 !w-11 !px-0 !py-0";

function displayDate(iso: string): string {
  // Local midnight, not `new Date(iso)` (UTC), so the pill names the writer's day.
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function JournalEntryEditorCompact(props: JournalEntryEditorProps) {
  const [sheet, setSheet] = useState<SheetId | null>(null);
  // Save refused over a non-numeric temperature: open the sheet that holds it,
  // the phone's equivalent of the desktop jumping to its Location & Weather tab.
  const editor = useJournalEntryForm(props, { onInvalidTemperature: () => setSheet("place") });
  const {
    categoryOptions,
    tagOptions,
    taxonomyCombos,
    locationCategoryOptions,
    locationTagOptions,
    inDialog,
    isEdit,
    entry,
    newProps,
    prefillTemplates,
    allowSealing,
    form,
    update,
    setTaxonomy,
    locations,
    setLocations,
    weatherTemp,
    setWeatherTemp,
    weatherUnit,
    setWeatherUnit,
    weatherDescription,
    setWeatherDescription,
    isPinned,
    setIsPinned,
    saveLocked,
    setSaveLocked,
    clips,
    setClips,
    persons,
    setPersons,
    personsLoaded,
    templateId,
    templateOptions,
    handleApplyTemplate,
    error,
    setError,
    isBusy,
    isFetchingWeather,
    isLocatingAndFetching,
    setIsComboPickerOpen,
    setIsEncryptPromptOpen,
    isHandwriting,
    setIsHandwriting,
    setIsFullscreen,
    canFullscreen,
    isDirty,
    handleClose,
    reset,
    handleFetchWeather,
    handleGpsAndWeather,
    isTempValid,
    handleSave,
    cursiveClass,
    contentTexture,
    contentTextureLayer,
    contentTextStyle,
    plainSizeClass,
  } = editor;

  // Edit: the Clips chip should say how many are attached before its sheet is
  // opened, and the clips field only reads them once it mounts. One read here,
  // the same action the field uses; the field's own read then keeps them current.
  const entryId = entry?.id;
  useEffect(() => {
    if (entryId === undefined) return;
    let isCurrent = true;
    void listClipsForEntryAction(entryId).then((result) => {
      if (isCurrent && result.ok && result.clips) setClips(result.clips);
    });
    return () => {
      isCurrent = false;
    };
  }, [entryId, setClips]);

  const hasTemplates = !isEdit && prefillTemplates.length > 0;
  // ⋯ holds New's rarely-used actions. Edit has none of them, so it gets no ⋯.
  const hasMore = !isEdit;

  const stripPosition = inDialog
    ? "bottom-0"
    : "bottom-[calc(var(--section-trigger-height)+var(--music-player-height,0px)+env(safe-area-inset-bottom))]";

  const chip = (
    label: string,
    summary: EntryDetailSummary,
    slot: Parameters<typeof SlotIcon>[0]["slot"],
    target: SheetId,
    isInvalid = false,
  ) => (
    <DetailChip
      label={label}
      summary={summary.label}
      more={summary.more}
      icon={<SlotIcon slot={slot} className="h-4 w-4" />}
      isInvalid={isInvalid}
      onClick={() => setSheet(target)}
      disabled={isBusy}
    />
  );

  const errorLine = error ? <p className="text-sm text-red-400">{error}</p> : null;

  /** The bottom sheet frame every group shares: heading, body, a Done button. */
  const sheetFrame = (title: string, icon: ReactNode, body: ReactNode) => (
    <Modal
      size="sheet"
      title={title}
      titleIcon={icon}
      onClose={() => setSheet(null)}
      isBusy={isBusy}
      footer={
        <Button onClick={() => setSheet(null)} disabled={isBusy}>
          Done
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {errorLine}
        {body}
      </div>
    </Modal>
  );

  return (
    <div className="flex flex-col gap-3">
      {entry && (
        <div>
          <h2 className="font-display text-xl text-ink">Edit entry</h2>
          <p className="text-xs text-muted">
            {entry.date} · #{entry.id}
          </p>
        </div>
      )}

      <JournalDraftLine editor={editor} />

      {sheet === null && errorLine}

      {/* The when. Each pill wraps the native input, so a tap opens the phone's
          own date or time wheel. */}
      <div className="flex flex-wrap gap-2">
        <label className={`relative ${PILL_CLASS}`}>
          <SlotIcon slot={DATE_TIME_SLOT} className="h-4 w-4 shrink-0 text-brass" />
          <span className="sr-only">Date</span>
          <span aria-hidden className={form.date === "" ? "text-muted" : ""}>
            {form.date === "" ? "Pick a date" : displayDate(form.date)}
          </span>
          {/* The input covers the whole pill, invisible, so a tap anywhere on it
              lands on the native input and opens the phone's date wheel. */}
          <input
            type="date"
            value={form.date}
            onChange={(event) => update("date", event.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label="Date"
          />
        </label>
        {form.time === "" ? (
          // No double-click on a phone: "Add time" stamps the current time, then
          // the pill becomes the native picker for correcting it.
          <button
            type="button"
            onClick={() => update("time", nowIso())}
            className={`${PILL_CLASS} border-dashed text-muted`}
          >
            <TreeIcon name="history" className="h-4 w-4 shrink-0" />
            Add time
          </button>
        ) : (
          <span className={PILL_CLASS}>
            <TreeIcon name="history" className="h-4 w-4 shrink-0 text-brass" />
            <input
              type="time"
              step={1}
              value={form.time}
              onChange={(event) => update("time", event.target.value)}
              aria-label="Time"
              className="bg-transparent text-ink focus-visible:outline-none"
            />
            <button
              type="button"
              onClick={() => update("time", "")}
              aria-label="Remove the time"
              title="Remove the time"
              className="-mr-1 rounded-full px-1.5 text-muted"
            >
              ×
            </button>
          </span>
        )}
      </div>

      <input
        type="text"
        value={form.title}
        onChange={(event) => update("title", event.target.value)}
        placeholder="Title"
        aria-label="Title"
        // New only: the keyboard opens on the title. Edit opens on an entry the
        // writer may only be reading over, where a keyboard would hide half of it.
        autoFocus={!isEdit}
        enterKeyHint="next"
        onKeyDown={(event) => {
          // Return in the title moves on to the content, as "next" promises.
          if (event.key !== "Enter") return;
          event.preventDefault();
          document.getElementById("journal-compact-content")?.focus();
        }}
        className="w-full border-0 border-b border-line bg-transparent pb-2 pt-1 font-display text-xl text-ink placeholder:text-muted focus-visible:border-brass focus-visible:outline-none"
      />

      {/* Content. The same toggles and texture rules as desktop; it grows to fill
          the screen instead of sitting under three cards. */}
      <div
        className={`relative ${
          contentTexture
            ? "rounded-xl border border-line"
            : isHandwriting
              ? "rounded-xl border border-line paper-texture"
              : ""
        }`}
      >
        {contentTextureLayer("rounded-xl")}
        <textarea
          id="journal-compact-content"
          value={form.content}
          onChange={(event) => update("content", event.target.value)}
          placeholder="What happened today…"
          aria-label="Content"
          style={contentTextStyle}
          className={`min-h-[40vh] pb-14 ${
            isHandwriting || contentTexture
              ? `relative w-full resize-none border-0 bg-transparent px-3 py-2 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass ${
                  isHandwriting ? cursiveClass : plainSizeClass
                }`
              : `${INPUT_BASE_CLASS} resize-none rounded-xl ${plainSizeClass}`
          }`}
        />
        <div className="absolute bottom-2 right-2 flex gap-1.5">
          <Button
            size="sm"
            variant={isHandwriting ? "primary" : "secondary"}
            onClick={() => setIsHandwriting((on) => !on)}
            ariaPressed={isHandwriting}
            ariaLabel={isHandwriting ? "Turn handwriting off" : "Turn handwriting on"}
            className={`${SQUARE_CLASS} !shadow-sm`}
          >
            <TreeIcon name="new-journal" className="h-4 w-4" />
          </Button>
          {canFullscreen && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setIsFullscreen(true)}
              ariaLabel="Show the content box full screen"
              className={`${SQUARE_CLASS} !shadow-sm`}
            >
              <TreeIcon name="window" className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <div>
        <p className="mb-2 text-[11px] uppercase tracking-wider text-muted">Details</p>
        <div className="flex flex-wrap gap-2">
          {chip("Categories", summarizeNames(form.categories), CATEGORIES_TAGS_SLOT, "taxonomy")}
          {chip("Tags", summarizeNames(form.tags), CATEGORIES_TAGS_SLOT, "taxonomy")}
          {chip("Location", summarizeLocations(form.placeName, locations), LOCATION_SLOT, "place")}
          {chip(
            "Weather",
            summarizeWeather(weatherTemp, weatherUnit, weatherDescription),
            WEATHER_SLOT,
            "place",
            !isTempValid,
          )}
          {chip("People", summarizeCount(persons.length, "person", "people"), PEOPLE_SLOT, "people")}
          {entry && chip("Clips", summarizeCount(clips.length, "clip", "clips"), CLIPS_SLOT, "clips")}
          {entry &&
            chip("Entry details", { label: "", more: 0 }, ENTRY_DETAILS_SLOT, "details")}
        </div>
      </div>

      {/* The bar. `sticky`, as on desktop: in flow, so it never covers the last
          chip, but pinned above the shared section bar while the form is taller
          than the screen. */}
      <div className={`sticky ${stripPosition} z-20 -mx-1 flex items-center gap-2 rounded-xl border border-line bg-paper-raised p-2 shadow-lg`}>
        <Button variant="secondary" onClick={handleClose} disabled={isBusy} ariaLabel="Close" className={SQUARE_CLASS}>
          <span aria-hidden className="text-lg leading-none">×</span>
        </Button>
        <Button
          variant={isPinned ? "primary" : "secondary"}
          onClick={() => setIsPinned((current) => !current)}
          disabled={isBusy}
          ariaPressed={isPinned}
          ariaLabel={isPinned ? "Unpin this entry" : "Pin this entry"}
          className={SQUARE_CLASS}
        >
          <TreeIcon name={isPinned ? "pushpin-filled" : "pushpin"} className="h-5 w-5" />
        </Button>
        {hasMore && (
          <Button
            variant={saveLocked ? "primary" : "secondary"}
            onClick={() => setSheet("more")}
            disabled={isBusy}
            ariaLabel="More actions"
            className={SQUARE_CLASS}
          >
            <span aria-hidden className="text-lg leading-none tracking-widest">⋯</span>
          </Button>
        )}
        <Button onClick={handleSave} disabled={isBusy || form.date === ""} className="h-11 flex-1">
          {isBusy ? "Saving…" : isEdit ? "Save changes" : (newProps?.saveLabel ?? "Save entry")}
        </Button>
      </div>
      {isDirty && <p className="-mt-1 text-center text-xs text-muted">Unsaved changes</p>}

      {sheet === "taxonomy" &&
        sheetFrame(
          "Categories & Tags",
          <SlotIcon slot={CATEGORIES_TAGS_SLOT} className="h-4 w-4" />,
          <>
            {taxonomyCombos.length > 0 && (
              <div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    // The combo picker is its own dialog; one sheet at a time.
                    setSheet(null);
                    setIsComboPickerOpen(true);
                  }}
                >
                  Use a saved combo
                </Button>
                <span className="mt-1 block text-xs text-muted">Replaces both fields with a saved combo.</span>
              </div>
            )}
            <TokenPicker
              label="Categories"
              kind="category"
              value={form.categories}
              onChange={(names) => setTaxonomy("categories", names)}
              options={categoryOptions}
              allowCreate
              createPlaceholder="Filter or add a category…"
              visibleRows={4}
            />
            <TokenPicker
              label="Tags"
              kind="tag"
              value={form.tags}
              onChange={(names) => setTaxonomy("tags", names)}
              options={tagOptions}
              allowCreate
              createPlaceholder="Filter or add a tag…"
              visibleRows={4}
            />
          </>,
        )}

      {sheet === "place" &&
        sheetFrame(
          "Location & Weather",
          <SlotIcon slot={LOCATION_SLOT} className="h-4 w-4" />,
          <>
            {/* Location first: on a phone you record where you are, and this one
                button fills both halves. */}
            <Button
              variant="secondary"
              onClick={handleGpsAndWeather}
              disabled={isLocatingAndFetching}
              className="h-11 w-full"
            >
              {isLocatingAndFetching ? "Locating…" : "Use my location + weather"}
            </Button>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink">Place name</span>
              <input
                type="text"
                value={form.placeName}
                onChange={(event) => update("placeName", event.target.value)}
                placeholder="e.g. Princeton University"
                className={INPUT_CLASS}
              />
            </label>
            <JournalLocationPicker
              value={locations}
              onChange={setLocations}
              libraryCategoryOptions={locationCategoryOptions}
              libraryTagOptions={locationTagOptions}
            />
            <div className="border-t border-line pt-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
                  <SlotIcon slot={WEATHER_SLOT} className="h-4 w-4" />
                  Weather
                </span>
                <Button size="sm" variant="secondary" onClick={handleFetchWeather} disabled={isFetchingWeather}>
                  {isFetchingWeather ? "Fetching…" : "Fetch today's"}
                </Button>
              </div>
              <div className="grid grid-cols-[4.5rem_4rem_1fr] gap-2">
                <label className="block text-sm">
                  <span className="mb-1 block text-xs text-muted">Temp</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={weatherTemp}
                    onChange={(event) => setWeatherTemp(event.target.value)}
                    placeholder="18"
                    aria-invalid={!isTempValid}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-xs text-muted">Unit</span>
                  <input
                    type="text"
                    value={weatherUnit}
                    onChange={(event) => setWeatherUnit(event.target.value)}
                    placeholder="°C"
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-xs text-muted">Description</span>
                  <input
                    type="text"
                    value={weatherDescription}
                    onChange={(event) => setWeatherDescription(event.target.value)}
                    placeholder="Light rain"
                    className={INPUT_CLASS}
                  />
                </label>
              </div>
              <p className="mt-2 text-xs text-muted">
                Uses this entry&apos;s first location, or your default location. Clear the temperature to
                record no weather.
              </p>
            </div>
          </>,
        )}

      {sheet === "people" &&
        sheetFrame(
          "People",
          <SlotIcon slot={PEOPLE_SLOT} className="h-4 w-4" />,
          <JournalEntryPersonsField value={persons} onChange={setPersons} disabled={isBusy || !personsLoaded} />,
        )}

      {sheet === "clips" &&
        entry &&
        sheetFrame(
          "Clips",
          <SlotIcon slot={CLIPS_SLOT} className="h-4 w-4" />,
          // Attach and detach take effect immediately — not part of Save.
          <JournalEntryClipsField
            value={clips}
            onChange={setClips}
            entryId={entry.id}
            categoryOptions={categoryOptions}
            tagOptions={tagOptions}
          />,
        )}

      {sheet === "details" &&
        entry &&
        sheetFrame(
          "Entry details",
          <SlotIcon slot={ENTRY_DETAILS_SLOT} className="h-4 w-4" />,
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted">Entry ID</dt>
            <dd className="font-mono text-ink">{entry.id}</dd>
            <dt className="text-muted">Status</dt>
            <dd className="text-ink">
              {entry.isLocked ? "Locked" : "Not locked"} · {entry.isEncrypted ? "Encrypted" : "Not encrypted"}
            </dd>
            {entry.isEncrypted && entry.passwordHint !== "" && (
              <>
                <dt className="text-muted">Password hint</dt>
                <dd className="text-ink">{entry.passwordHint}</dd>
              </>
            )}
            <dt className="text-muted">Source</dt>
            <dd className="text-ink">{sourceLabel(entry.source)}</dd>
            <dt className="text-muted">External ID</dt>
            <dd className="break-all font-mono text-ink">{entry.externalId || "—"}</dd>
            <dt className="text-muted">Created</dt>
            <dd className="text-ink">{entry.createdAt}</dd>
            <dt className="text-muted">Last updated</dt>
            <dd className="text-ink">{entry.updatedAt}</dd>
          </dl>,
        )}

      {sheet === "more" && (
        <Modal
          size="sheet"
          title="More"
          onClose={() => setSheet(null)}
          isBusy={isBusy}
          footer={
            <Button variant="secondary" onClick={() => setSheet(null)}>
              Cancel
            </Button>
          }
        >
          <div className="flex flex-col gap-4">
            {hasTemplates && (
              <div className="text-sm">
                <span className="mb-1 block font-medium text-ink">Start from a template</span>
                <IconSelect
                  options={templateOptions}
                  value={templateId}
                  onChange={(id) => {
                    handleApplyTemplate(id);
                    if (id !== "") setSheet(null);
                  }}
                  allowFreeText={false}
                  clearLabel="Start from a template…"
                  placeholder="Start from a template…"
                  ariaLabel="Select prefill template"
                />
                <span className="mt-1 block text-xs text-muted">
                  Fills the fields you have left blank. Anything you have already typed is kept.
                </span>
              </div>
            )}
            {allowSealing && (
              <>
                {/* A switch: it changes what Save writes, it does not lock now. */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={saveLocked}
                  onClick={() => setSaveLocked((current) => !current)}
                  className="flex h-12 items-center gap-3 rounded-lg px-1 text-left text-ink"
                >
                  {saveLocked ? <LockClosedIcon className="h-5 w-5 text-brass" /> : <LockOpenIcon className="h-5 w-5 text-muted" />}
                  <span className="flex-1">Save locked</span>
                  <span
                    aria-hidden
                    className={`relative h-6 w-10 rounded-full transition-colors ${saveLocked ? "bg-brass-dark" : "bg-line"}`}
                  >
                    <span
                      className={`absolute top-[3px] h-[18px] w-[18px] rounded-full transition-all ${
                        saveLocked ? "left-[19px] bg-ink" : "left-[3px] bg-muted"
                      }`}
                    />
                  </span>
                </button>
                {/* A second save, as on desktop: it opens the password prompt. */}
                <button
                  type="button"
                  disabled={isBusy || form.date === ""}
                  onClick={() => {
                    setSheet(null);
                    setError(undefined);
                    setIsEncryptPromptOpen(true);
                  }}
                  className="flex h-12 items-center gap-3 rounded-lg px-1 text-left text-ink disabled:opacity-50"
                >
                  <KeyIcon className="h-5 w-5 text-muted" />
                  <span className="flex-1">Save encrypted…</span>
                  <span className="text-xs text-muted">Asks for a password</span>
                </button>
              </>
            )}
            {/* Last, and red: it throws work away. */}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                reset();
                setSheet(null);
              }}
              className="flex h-12 items-center gap-3 rounded-lg px-1 text-left text-red-400 disabled:opacity-50"
            >
              <TreeIcon name="trash" className="h-5 w-5" />
              <span className="flex-1">Clear form</span>
            </button>
          </div>
        </Modal>
      )}

      <JournalEntryEditorOverlays editor={editor} />
    </div>
  );
}
