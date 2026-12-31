"use client";

// The one Journal entry form, for writing a new entry and for editing an existing
// one. Replaces `JournalEntryForm` (new) and `JournalEntryEditForm` (edit), which
// had drifted into two different layouts for the same fields.
//
// Layout (mock: docs/mockups/journal-entry-mock.html):
//
//   header      Edit: "Edit entry", date · #id, Pin.
//               New:  Lock, Pin, Encrypt (+ explainer) — toggles over the save.
//   Main        [New: prefill template] Date, Time, Title, Categories, Tags, Content
//   Location &  Weather (fetch buttons + typed reading), Place name, location
//   Weather     picker (list, search, library, map)
//   Misc        Both: People (migration 0189), saved with the entry by Save.
//               Edit: clips (attach/detach immediately) and read-only entry details.
//   strip       Save, Close, [New: Clear]. Sticky to the bottom of the screen.
//
// That is the **full** layout. On compact the same form renders as
// `JournalEntryEditorCompact` (journal-entry-editor-compact.tsx). All form state
// lives in `useJournalEntryForm` (use-journal-entry-form.tsx), above the tabs and
// shared by both layouts: `Tabs` unmounts the panel it isn't showing, so a field
// owned by a panel would lose its value on a tab switch.


import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { Comments } from "@/components/comments";
import {
  ENTRY_ENCRYPTION_EXPLAINER_TITLE,
  EntryEncryptionExplainer,
} from "@/components/entry-encryption-explainer";
import { IconSelect } from "@/components/icon-select";
import { SlotIcon } from "@/components/slot-icon";
import { Tabs } from "@/components/tabs";
import { TokenPicker } from "@/components/token-picker";
import { TreeIcon } from "@/components/tree-icons";
import { useIsCompact } from "@/components/viewport-context";
import { getIconSlot } from "@/lib/icons";
import { JournalEntryClipsField } from "./journal-entry-clips-field";
import { JournalEntryEditorCompact } from "./journal-entry-editor-compact";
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

export type {
  JournalEntryEditorEditProps,
  JournalEntryEditorNewProps,
  JournalEntryEditorProps,
  JournalEntryInitialValues,
} from "./use-journal-entry-form";

// The two field groups' icons. Module scope because the registry is static —
// `getIconSlot` is a lookup in a constant array, not I/O. One slot each covers
// both editors, since New and Edit are this same component.
const DATE_TIME_SLOT = getIconSlot("journal_group_date_time")!;
const CATEGORIES_TAGS_SLOT = getIconSlot("journal_group_categories_tags")!;

/**
 * The Journal entry form — New, Edit and Review Data's merge draft all render this.
 *
 * **Two layouts, one form.** Compact draws `JournalEntryEditorCompact` (chips and
 * bottom sheets, docs/mockups/journal-new-entry-compact-mockup.html); full draws the tabbed
 * form below, unchanged. Both run `useJournalEntryForm`, so what is saved is
 * identical. This is one of the deliberate compact-only screens listed in
 * design.md → *Compact-only screens*; it switches on `useIsCompact()` rather than
 * in a section `case` because Edit renders inside the entry viewer, a client
 * component that is sometimes a dialog.
 */
export function JournalEntryEditor(props: JournalEntryEditorProps) {
  const isCompact = useIsCompact();
  return isCompact ? <JournalEntryEditorCompact {...props} /> : <JournalEntryEditorFull {...props} />;
}

function JournalEntryEditorFull(props: JournalEntryEditorProps) {
  const editor = useJournalEntryForm(props);
  const {
    categoryOptions, tagOptions, taxonomyCombos,
    locationCategoryOptions, locationTagOptions, inDialog,
    isEdit, entry, newProps, prefillTemplates, allowSealing,
    form, update, setTaxonomy, locations, setLocations,
    weatherTemp, setWeatherTemp, weatherUnit, setWeatherUnit, weatherDescription, setWeatherDescription,
    isPinned, setIsPinned, saveLocked, setSaveLocked, clips, setClips,
    persons, setPersons, personsLoaded,
    activeTab, setActiveTab, templateId, templateOptions, handleApplyTemplate,
    error, setError, isBusy, isFetchingWeather, isLocatingAndFetching,
    setIsComboPickerOpen, setIsEncryptPromptOpen,
    isHandwriting, setIsHandwriting, setIsFullscreen, canFullscreen,
    isDirty, handleClose, reset, handleFetchWeather, handleGpsAndWeather,
    handleSave,
    cursiveClass, contentTexture, contentTextureLayer, contentTextStyle, plainSizeClass,
  } = editor;

  // --- tabs ----------------------------------------------------------------------

  const mainTab = (
    <div className="flex flex-col gap-4">
      {/* New only, and only when a template is enabled. Collapsed: starting
          from a template is the exception and shouldn't push Date down. */}
      {!isEdit && prefillTemplates.length > 0 && (
        <CollapsibleCard title="Prefill Template">
          <div className="text-sm">
            <span className="mb-1 block font-medium text-ink">Select prefill template</span>
            {/* IconSelect, not a native <select>: a template can carry an icon
                (migration 0176) and neither <select> nor <datalist> can render an
                image in an option. Strict (`allowFreeText={false}`) so it stays a
                picker — a typed template name means nothing here. */}
            <IconSelect
              options={templateOptions}
              value={templateId}
              onChange={handleApplyTemplate}
              allowFreeText={false}
              clearLabel="Start from a template…"
              placeholder="Start from a template…"
              ariaLabel="Select prefill template"
            />
            <span className="mt-1 block text-xs text-muted">
              Fills the fields you have left blank. Anything you have already typed is kept.
            </span>
          </div>
        </CollapsibleCard>
      )}

      {/* The when. Grouped so the pair reads as one fact about the entry rather
          than as two of six loose fields. Collapsing it is safe: the form state
          lives above these cards, so a collapsed group still saves the date the
          mount effect stamped. */}
      <CollapsibleCard
        title="Date/Time"
        titleIcon={<SlotIcon slot={DATE_TIME_SLOT} className="h-4 w-4" />}
        defaultOpen
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-ink">Date</span>
            <input type="date" value={form.date} onChange={(event) => update("date", event.target.value)} className={INPUT_CLASS} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-ink">Time</span>
            <input
              type="time"
              step={1}
              value={form.time}
              onChange={(event) => update("time", event.target.value)}
              onDoubleClick={() => update("time", nowIso())}
              title="Double-click to set the current time"
              className={INPUT_CLASS}
            />
            <span className="mt-1 block text-xs text-muted">
              Optional. Double-click to set the current time.
            </span>
          </label>
        </div>
      </CollapsibleCard>

      {/* Title sits between the two groups, ungrouped: it belongs to neither, and
          a one-field group box would be a frame around nothing. */}
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-ink">Title</span>
        <input type="text" value={form.title} onChange={(event) => update("title", event.target.value)} placeholder="A short headline for the entry" className={INPUT_CLASS} />
      </label>

      <CollapsibleCard
        title="Categories & Tags"
        titleIcon={<SlotIcon slot={CATEGORIES_TAGS_SLOT} className="h-4 w-4" />}
        defaultOpen
      >
        <div className="flex flex-col gap-4">
          {/* First in the group, because picking a combo rewrites everything
              below it — a control that acts on the fields reads wrongly placed
              underneath them. Hidden when there are no combos: a button whose
              dialog is always empty is worse than no button. */}
          {taxonomyCombos.length > 0 && (
            <div>
              <Button size="sm" variant="secondary" onClick={() => setIsComboPickerOpen(true)}>
                Prefill Category/Tags Combo
              </Button>
              <span className="mt-1 block text-xs text-muted">
                Replaces both fields with a saved combo. Unlike a prefill template, this
                overwrites what is already there.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
          </div>
        </div>
      </CollapsibleCard>

      <div>
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-ink">Content</span>
          <div className="flex shrink-0 items-center gap-1.5">
            {canFullscreen && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setIsFullscreen(true)}
                title="Show just the content box, filling the screen"
                ariaLabel="Show the content box full screen"
                className="!px-2 !py-1 !shadow-sm"
              >
                <TreeIcon name="window" className="h-4 w-4" />
              </Button>
            )}
            <Button
              size="sm"
              variant={isHandwriting ? "primary" : "secondary"}
              onClick={() => setIsHandwriting((on) => !on)}
              ariaPressed={isHandwriting}
              title={
                isHandwriting
                  ? "Writing in cursive — click for the plain font."
                  : "Writing in the plain font — click for cursive."
              }
              ariaLabel={isHandwriting ? "Turn handwriting off" : "Turn handwriting on"}
              className="!px-2 !py-1 !shadow-sm"
            >
              <TreeIcon name="new-journal" className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* A toggle over the same textarea, not a preview. A chosen picture
            replaces `.paper-texture` rather than stacking on it. */}
        <div
          className={`relative ${
            contentTexture
              ? "rounded-md border border-line"
              : isHandwriting
                ? "rounded-md border border-line paper-texture"
                : ""
          }`}
        >
          {contentTextureLayer("rounded-md")}
          <textarea
            value={form.content}
            onChange={(event) => update("content", event.target.value)}
            placeholder="What happened today…"
            aria-label="Content"
            rows={12}
            style={contentTextStyle}
            className={
              isHandwriting || contentTexture
                ? `relative w-full resize-y border-0 bg-transparent px-3 py-2 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass ${
                    isHandwriting ? cursiveClass : plainSizeClass
                  }`
                : `${INPUT_BASE_CLASS} resize-y ${plainSizeClass}`
            }
          />
        </div>
      </div>
    </div>
  );

  const locationTab = (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-3 rounded-xl border border-line bg-paper-raised p-4">
        <legend className="px-1 text-sm font-semibold text-ink">Weather</legend>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            size="sm"
            variant="secondary"
            onClick={handleGpsAndWeather}
            disabled={isLocatingAndFetching}
            title="Use this device's location to add a location and fetch its weather"
          >
            {isLocatingAndFetching ? "Locating…" : "GPS + Weather"}
          </Button>
          <Button size="sm" variant="secondary" onClick={handleFetchWeather} disabled={isFetchingWeather}>
            {isFetchingWeather ? "Fetching…" : "Fetch today's weather"}
          </Button>
          <span className="text-xs text-muted">Uses this entry&apos;s first location, or your default location.</span>
        </div>
        {/* Three on one row on desktop; they stack on a phone, where narrow
            boxes side by side would be unusable. */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[6rem_6rem_1fr]">
          <label className="block text-sm">
            <span className="mb-1 block text-xs text-muted">Temperature</span>
            <input type="text" inputMode="decimal" value={weatherTemp} onChange={(event) => setWeatherTemp(event.target.value)} placeholder="18" className={INPUT_CLASS} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs text-muted">Unit</span>
            <input type="text" value={weatherUnit} onChange={(event) => setWeatherUnit(event.target.value)} placeholder="°C" className={INPUT_CLASS} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs text-muted">Description</span>
            <input type="text" value={weatherDescription} onChange={(event) => setWeatherDescription(event.target.value)} placeholder="Light rain" className={INPUT_CLASS} />
          </label>
        </div>
        <p className="text-xs text-muted">Clear the temperature to record no weather for this entry.</p>
      </fieldset>

      <fieldset className="flex flex-col gap-3 rounded-xl border border-line bg-paper-raised p-4">
        <legend className="px-1 text-sm font-semibold text-ink">Locations</legend>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Place name</span>
          <input type="text" value={form.placeName} onChange={(event) => update("placeName", event.target.value)} placeholder="e.g. Princeton University" className={INPUT_CLASS} />
        </label>
        <JournalLocationPicker
          value={locations}
          onChange={setLocations}
          libraryCategoryOptions={locationCategoryOptions}
          libraryTagOptions={locationTagOptions}
        />
      </fieldset>
    </div>
  );

  // People on both forms — they are part of Save, so a new entry can carry them
  // before it has an id. Clips and details only on Edit: there is no entry yet
  // for them to belong to.
  const personsCard = (
    <div className="rounded-xl border border-line bg-paper-raised p-4">
      <JournalEntryPersonsField value={persons} onChange={setPersons} disabled={isBusy || !personsLoaded} />
    </div>
  );
  const miscTab = entry ? (
    <div className="flex flex-col gap-4">
      {personsCard}
      <div className="rounded-xl border border-line bg-paper-raised p-4">
        {/* `entryId` given, so attach/detach take effect immediately — not part
            of Save, and Close does not undo them. */}
        <JournalEntryClipsField
          value={clips}
          onChange={setClips}
          entryId={entry.id}
          categoryOptions={categoryOptions}
          tagOptions={tagOptions}
        />
      </div>

      <div className="rounded-xl border border-line bg-paper-raised p-4">
        <h3 className="mb-3 text-sm font-semibold text-ink">Entry details</h3>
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
        </dl>
      </div>
    </div>
  ) : (
    <div className="flex flex-col gap-4">{personsCard}</div>
  );

  // --- render ----------------------------------------------------------------------

  // On a page the strip clears the compact section bar and the music player —
  // the heights `.app-main` pads for. Inside a dialog it sits at the bottom of
  // the dialog's own scroller, which those don't reach.
  const stripPosition = inDialog
    ? "bottom-0"
    : "bottom-[calc(var(--section-trigger-height)+var(--music-player-height,0px)+env(safe-area-inset-bottom))]";

  const pinToggle = (
    <Button
      variant={isPinned ? "primary" : "secondary"}
      onClick={() => setIsPinned((current) => !current)}
      disabled={isBusy}
      ariaPressed={isPinned}
      title={isPinned ? "Pinned — click to unpin." : "Not pinned — click to pin this entry."}
      ariaLabel={isPinned ? "Unpin this entry" : "Pin this entry"}
    >
      <TreeIcon name={isPinned ? "pushpin-filled" : "pushpin"} className="h-5 w-5" />
    </Button>
  );

  return (
    <div
      className={`flex flex-col gap-4 ${
        // Edit renders straight into the entry screen, so it brings its own card.
        // New sits inside the New Journal card (or a dialog) already.
        isEdit && !inDialog ? "rounded-xl border border-line bg-paper-raised p-6 max-lg:p-4" : ""
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        {entry ? (
          <div>
            <h2 className="font-display text-xl text-ink">Edit entry</h2>
            <p className="text-xs text-muted">
              {entry.date} · #{entry.id}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted">
            Pick categories and tags from the dropdowns, or type a new one to create it.
          </p>
        )}

        {/* Entry-wide toggles. None acts now — each changes what Save writes —
            so they save with the form like every other field. */}
        <div className="flex items-center gap-2">
          {allowSealing && (
            <Button
              variant={saveLocked ? "primary" : "secondary"}
              onClick={() => setSaveLocked((current) => !current)}
              disabled={isBusy}
              ariaPressed={saveLocked}
              title={
                saveLocked
                  ? "Will save locked — click to save unlocked instead."
                  : "Will save unlocked — click to save this entry locked."
              }
              ariaLabel={saveLocked ? "Save this entry locked" : "Save this entry unlocked"}
            >
              {saveLocked ? <LockClosedIcon className="h-5 w-5" /> : <LockOpenIcon className="h-5 w-5" />}
            </Button>
          )}
          {pinToggle}
          {/* A second save, not a toggle: which button you press is the decision,
              and it opens a confirm dialog, so a misread glyph does nothing
              irreversible. The explainer beside it carries the words. */}
          {allowSealing && (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setError(undefined);
                  setIsEncryptPromptOpen(true);
                }}
                disabled={isBusy || form.date === ""}
                title="Save entry encrypted"
                ariaLabel="Save entry encrypted"
              >
                <KeyIcon className="h-5 w-5" />
              </Button>
              <span className="flex items-center">
                <Comments title={ENTRY_ENCRYPTION_EXPLAINER_TITLE} content={<EntryEncryptionExplainer />} size="md" />
              </span>
            </>
          )}
        </div>
      </div>

      <JournalDraftLine editor={editor} />

      {error && <p className="text-sm text-red-400">{error}</p>}

      <Tabs
        activeKey={activeTab}
        onActiveKeyChange={setActiveTab}
        items={[
          { key: "main", label: "Main", content: mainTab },
          { key: "location", label: "Location & Weather", content: locationTab },
          { key: "misc", label: "Misc", content: miscTab },
        ]}
      />

      {/* The strip. Outside the tabs so Save is reachable from every tab.
          `sticky`, not `fixed`: it stays in flow (never covers the last field)
          but pins to the bottom while the form is taller than the screen.
          `z-20` keeps it under shell chrome (z-30) and modals (z-50). */}
      <div
        className={`sticky ${stripPosition} z-20 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper-raised px-3 py-2 shadow-lg`}
      >
        <Button onClick={handleSave} disabled={isBusy || form.date === ""}>
          {isBusy ? "Saving…" : isEdit ? "Save changes" : (newProps?.saveLabel ?? "Save entry")}
        </Button>
        <Button variant="secondary" onClick={handleClose} disabled={isBusy}>
          Close
        </Button>
        {!isEdit && (
          <>
            <span aria-hidden className="mx-1 h-6 w-px bg-line max-sm:hidden" />
            {/* Last, and apart: it throws work away. */}
            <Button variant="secondary" onClick={reset} disabled={isBusy}>
              Clear
            </Button>
          </>
        )}
        {isDirty && <span className="ml-auto text-xs text-muted max-sm:hidden">Unsaved changes</span>}
      </div>


      <JournalEntryEditorOverlays editor={editor} />
    </div>
  );
}
