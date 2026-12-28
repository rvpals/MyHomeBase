"use client";

// The Journal entry form's state and behaviour, shared by its two layouts:
// `JournalEntryEditorFull` (desktop, tabs) and `JournalEntryEditorCompact` (phone,
// chips and bottom sheets). Moved here unchanged from journal-entry-editor.tsx so the
// two layouts save, fetch weather, encrypt and track unsaved changes through the
// very same code — the layouts only differ in what they draw.
//
// All form state lives here, above whatever the layout renders: `Tabs` unmounts the
// panel it isn't showing and a sheet unmounts when closed, so a field owned by
// either would lose its value.
//
// A .tsx because `contentTextureLayer` returns the texture underlay element.

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { canGoFullscreen } from "@/components/fullscreen-stage";
import type { IconSelectOption } from "@/components/icon-select";
import { useCurrentPosition } from "@/components/use-current-position";
import type { ClipSummary } from "@/lib/clips";
import type { DashboardTextureItem } from "@/lib/dashboard-texture";
import {
  applyPrefillTemplate,
  applyTaxonomyCombo,
  buildJournalDraft,
  contentFontFamily,
  isJournalDraftEmpty,
  pickNewerJournalDraft,
  contentSizeClass,
  handwritingSizeClass,
  nextContentSizeUp,
  resolveJournalContentTexture,
  type JournalDraft,
  type JournalDraftFields,
  type JournalEntry,
  type JournalPerson,
  type JournalHandwritingSize,
  type JournalPreferences,
  type JournalPrefillFormValues,
  type JournalPrefillTemplate,
  type JournalTaxonomyCombo,
} from "@/lib/journal";
import {
  createEncryptedJournalEntryAction,
  createJournalEntryAction,
  fetchWeatherAction,
  reverseGeocodeAction,
  updateEncryptedJournalEntryAction,
  updateJournalEntryAction,
  type EntryWeatherInput,
  type JournalLocationInput,
} from "./journal-actions";
import {
  clearJournalDraft,
  flushPendingJournalDraft,
  flushPendingServerJournalDraft,
  readJournalDraft,
  removeJournalDraftFromServer,
  sendJournalDraftToServer,
  writeJournalDraft,
  type PendingJournalDraft,
} from "./journal-draft-store";
import { listPersonsForEntryAction } from "./journal-person-actions";
import { journalPrefillTemplateIconUrl } from "./journal-shared";

// ---------------------------------------------------------------------------

// Every field's shape except its size, so a field that sets its own size never
// carries two conflicting `text-*` classes (Tailwind v4 orders those by the
// stylesheet, not the attribute).
export const INPUT_BASE_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";
export const INPUT_CLASS = `${INPUT_BASE_CLASS} text-sm`;

const pad2 = (value: number) => String(value).padStart(2, "0");

/** Local calendar date as YYYY-MM-DD (not UTC), so the default matches the writer's day. */
function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/** Local wall-clock time as HH:MM:SS — the Time field's double-click stamp. */
export function nowIso(): string {
  const now = new Date();
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
}

// `font-script-journal`, not `font-script`: the journal's hand is its own setting
// (migration 0137). The size is the module's `handwritingSize` preference.
function handwritingClass(size: JournalHandwritingSize): string {
  return `font-script-journal leading-relaxed ${handwritingSizeClass(size)}`;
}

/**
 * Splits a prefill template's delimited text into names. Templates still store
 * "FAMILY, PERSONAL" as one string, so it has to be broken up into chips.
 */
function splitNames(text: string, separator: string | RegExp): string[] {
  const seen = new Set<string>();
  return text
    .split(separator)
    .map((name) => name.trim())
    .filter((name) => {
      if (name === "" || seen.has(name.toLowerCase())) return false;
      seen.add(name.toLowerCase());
      return true;
    });
}

interface FormFields {
  date: string;
  time: string;
  title: string;
  placeName: string;
  categories: string[];
  tags: string[];
  content: string;
}

const emptyForm = (date: string): FormFields => ({
  date,
  time: "",
  title: "",
  placeName: "",
  categories: [],
  tags: [],
  content: "",
});

/**
 * Values a caller can seed a **new** entry with — Review Data's Merge, Clone, and
 * the Calendar's "New entry on this day". Every field is optional; anything
 * omitted falls back to a blank form.
 */
export interface JournalEntryInitialValues {
  date?: string;
  time?: string;
  title?: string;
  content?: string;
  placeName?: string;
  categories?: string[];
  tags?: string[];
}

/**
 * Applies `initialValues` over a blank form.
 *
 * `stamp` decides whether the clock is read for the date. False during render
 * (server and hydrating client must agree — a mismatched `<input type="date">`
 * shows nothing), true from the post-mount effect and from Clear. The time is
 * never stamped: an untimed entry is legitimate, and double-click sets it.
 */
function seededForm(initialValues: JournalEntryInitialValues | undefined, stamp: boolean): FormFields {
  const blank = emptyForm(stamp ? todayIso() : "");
  if (!initialValues) return blank;
  return {
    ...blank,
    ...(initialValues.date ? { date: initialValues.date } : {}),
    ...(initialValues.time ? { time: initialValues.time } : {}),
    ...(initialValues.title !== undefined ? { title: initialValues.title } : {}),
    ...(initialValues.content !== undefined ? { content: initialValues.content } : {}),
    ...(initialValues.placeName !== undefined ? { placeName: initialValues.placeName } : {}),
    ...(initialValues.categories ? { categories: initialValues.categories } : {}),
    ...(initialValues.tags ? { tags: initialValues.tags } : {}),
  };
}

function formFromEntry(entry: JournalEntry): FormFields {
  return {
    date: entry.date,
    time: entry.time,
    title: entry.title,
    placeName: entry.placeName,
    categories: entry.categories,
    tags: entry.tags,
    content: entry.content,
  };
}

function locationsFromEntry(entry: JournalEntry): JournalLocationInput[] {
  return entry.locations.map((location) => ({
    latitude: location.latitude,
    longitude: location.longitude,
    locationName: location.locationName,
    // Carried through because `updateEntry` rewrites the whole aggregate: an
    // edit that did not resubmit these would silently clear them (0151).
    streetAddress: location.streetAddress,
    savedLocationId: location.savedLocationId,
  }));
}

/**
 * Everything Save would write, as one comparable string — the unsaved-changes check.
 * People are compared apart (`personIdsKey`); clips are left out because they are
 * written the moment they change, so there is nothing to lose.
 */
function snapshotOf(
  form: FormFields,
  locations: JournalLocationInput[],
  weatherTemp: string,
  weatherUnit: string,
  weatherDescription: string,
  isPinned: boolean,
  saveLocked: boolean,
): string {
  return JSON.stringify([form, locations, weatherTemp, weatherUnit, weatherDescription, isPinned, saveLocked]);
}

/** An order-free key for a set of people, for the unsaved-changes check. */
function personIdsKey(persons: JournalPerson[]): string {
  return persons
    .map((person) => person.id)
    .sort((a, b) => a - b)
    .join(",");
}

// ---------------------------------------------------------------------------

export interface CommonProps {
  categoryOptions: string[];
  tagOptions: string[];
  /**
   * Saved taxonomy combos, for the Categories & Tags group's **Prefill
   * Category/Tags Combo** button (migration 0177).
   *
   * On `CommonProps` rather than on the New-mode props, unlike
   * `prefillTemplates`: a combo's whole reason to exist is that it also works on
   * an entry written months ago, where there is no template to start from.
   * Optional and defaulting to `[]`, so the button simply doesn't render for a
   * caller that hasn't got the list (the merge draft, which is a dialog over a
   * screen that never read it).
   */
  taxonomyCombos?: JournalTaxonomyCombo[];
  preferences: JournalPreferences;
  /** The app texture library, so the Content field's chosen picture resolves. */
  contentTextures?: DashboardTextureItem[];
  /** The location library's taxonomy, for the location picker's library tab. */
  locationCategoryOptions?: string[];
  locationTagOptions?: string[];
  /** Close was pressed (after confirming, if there were unsaved changes). */
  onClose: () => void;
  /**
   * Rendered inside a `Modal` (the merge draft, Review Data). The strip then
   * sticks to the bottom of the dialog's scroller instead of clearing the
   * page's bottom bar and music player, which the dialog already covers.
   */
  inDialog?: boolean;
}

export interface JournalEntryEditorNewProps extends CommonProps {
  mode: "new";
  /** Enabled templates only — the server filters. */
  prefillTemplates?: JournalPrefillTemplate[];
  initialValues?: JournalEntryInitialValues;
  /** Starting pins (Clone). Separate from `initialValues`: not a typed field. */
  initialLocations?: JournalLocationInput[];
  /** Starting people (Clone, migration 0189). Saved with the entry. */
  initialPersons?: JournalPerson[];
  /**
   * Called after a successful save, once the kept draft has been cleared.
   * Without it the form clears for the next entry. The New Entry screen passes
   * one that goes back to the Journal home.
   */
  onSaved?: () => void;
  /** Raised true/false around a save, so a wrapping dialog can show a busy state. */
  onSavingChange?: (isSaving: boolean) => void;
  /** Overrides the Save label — "Save merged entry". */
  saveLabel?: string;
  /**
   * Offer Lock and Encrypt in the header. Default true. The merge draft turns
   * them off: locking would block the edit it exists for, and encrypting has no
   * undo. The merged entry can be locked or encrypted from its own page.
   */
  allowSealing?: boolean;
  /**
   * Start with Save-locked on. The Calendar's merge sets it when a locked entry
   * went into the draft; with `allowSealing` off the toggle is hidden, so the
   * merged entry is written locked.
   */
  initialSaveLocked?: boolean;
  /**
   * Where this form keeps its unsaved draft in browser storage
   * (`journalDraftStorageKey(userId)`). Only the plain New Entry screen passes it:
   * a clone or merge draft arrives with its own values, which a leftover draft must
   * never overwrite. Without it the form keeps no draft at all — which is also how
   * Preferences → "Keep draft for new entry" turned off reaches the form.
   */
  draftKey?: string;
  /**
   * The reader's draft as the server keeps it (migration 0219), read when the page
   * loaded. Only meaningful beside `draftKey`. The form opens on whichever of this
   * and the browser copy is newer, then brings the other copy up to date.
   */
  serverDraft?: JournalDraft;
}

export interface JournalEntryEditorEditProps extends CommonProps {
  mode: "edit";
  entry: JournalEntry;
  /**
   * The unlock password when `entry` is encrypted and unlocked. The save is
   * refused without it rather than writing plaintext over ciphertext.
   */
  encryptionPassword?: string;
  onSaved: () => void;
}

export type JournalEntryEditorProps = JournalEntryEditorNewProps | JournalEntryEditorEditProps;

export interface JournalEntryFormOptions {
  /**
   * Called when Save is refused because the typed temperature isn't a number.
   * The desktop layout switches to the Location & Weather tab on its own (through
   * `activeTab`); the phone layout has no tabs and opens the weather sheet instead.
   */
  onInvalidTemperature?: () => void;
}

export function useJournalEntryForm(props: JournalEntryEditorProps, options: JournalEntryFormOptions = {}) {
  const {
    categoryOptions,
    tagOptions,
    taxonomyCombos = [],
    preferences,
    contentTextures = [],
    locationCategoryOptions = [],
    locationTagOptions = [],
    onClose,
    inDialog = false,
  } = props;
  const isEdit = props.mode === "edit";
  const entry = isEdit ? props.entry : undefined;
  const newProps = props.mode === "new" ? props : undefined;
  const prefillTemplates = newProps?.prefillTemplates ?? [];
  const allowSealing = newProps ? (newProps.allowSealing ?? true) : false;
  const draftKey = newProps?.draftKey;
  const serverDraft = draftKey ? newProps?.serverDraft : undefined;

  const router = useRouter();

  // New: the date starts blank and the effect below stamps the writer's clock
  // after mount, so server and client HTML agree. Edit: the entry's own values.
  const [form, setForm] = useState<FormFields>(() =>
    entry ? formFromEntry(entry) : seededForm(newProps?.initialValues, false),
  );
  const [locations, setLocations] = useState<JournalLocationInput[]>(() =>
    entry ? locationsFromEntry(entry) : [...(newProps?.initialLocations ?? [])],
  );
  // Held as three strings because a half-typed temperature ("-", "1.") is not a
  // number yet. Folded back into a reading on save; the fetch buttons write
  // through the same fields so a fetched reading can be corrected by hand.
  const [weatherTemp, setWeatherTemp] = useState(entry?.weather ? String(entry.weather.temp) : "");
  const [weatherUnit, setWeatherUnit] = useState(entry?.weather?.unit ?? "");
  const [weatherDescription, setWeatherDescription] = useState(entry?.weather?.description ?? "");
  const [isPinned, setIsPinned] = useState(entry?.isPinned ?? false);
  // New only: whether Save writes the entry already locked. A choice about the
  // save that hasn't happened yet, not a lock applied now.
  const [saveLocked, setSaveLocked] = useState(newProps?.initialSaveLocked ?? false);
  // Edit only: attached clips. Not part of Save — the field links and unlinks
  // immediately, so Close does not undo it.
  const [clips, setClips] = useState<ClipSummary[]>([]);
  // The entry's people (migration 0189) — part of Save, unlike clips. New: the
  // clone's people, ready at once. Edit: read after mount; until that read lands
  // `personsLoaded` stays false and Save sends no `personIds`, so a slow or
  // failed read can never wipe the entry's links.
  const [persons, setPersons] = useState<JournalPerson[]>(() =>
    entry ? [] : [...(newProps?.initialPersons ?? [])],
  );
  const [personsLoaded, setPersonsLoaded] = useState(!entry);
  // The ids as loaded, for the unsaved-changes check. Kept apart from `baseline`
  // because the edit-mode read lands after that baseline is taken.
  const [personsBaseline, setPersonsBaseline] = useState(() => personIdsKey(persons));
  const entryId = entry?.id;
  useEffect(() => {
    if (entryId === undefined) return;
    let isCurrent = true;
    void listPersonsForEntryAction(entryId).then((result) => {
      if (!isCurrent || !result.ok || !result.persons) return;
      setPersons(result.persons);
      setPersonsBaseline(personIdsKey(result.persons));
      setPersonsLoaded(true);
    });
    return () => {
      isCurrent = false;
    };
  }, [entryId]);
  /** What Save sends: the chosen ids, or undefined to leave the links alone. */
  const personIdsToSave = personsLoaded ? persons.map((person) => person.id) : undefined;

  const [activeTab, setActiveTab] = useState("main");
  const [templateId, setTemplateId] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [isBusy, setIsBusy] = useState(false);
  const [isFetchingWeather, setIsFetchingWeather] = useState(false);
  const [isLocatingAndFetching, setIsLocatingAndFetching] = useState(false);
  const [isComboPickerOpen, setIsComboPickerOpen] = useState(false);
  const [isEncryptPromptOpen, setIsEncryptPromptOpen] = useState(false);
  const [isConfirmingClose, setIsConfirmingClose] = useState(false);
  const [isConfirmingDeleteDraft, setIsConfirmingDeleteDraft] = useState(false);
  // The kept draft (New Entry only): when it was last written to this browser, and
  // when the draft this sitting restored had been saved. Undefined while none.
  const [draftSavedAt, setDraftSavedAt] = useState<string | undefined>(undefined);
  const [draftRestoredFrom, setDraftRestoredFrom] = useState<string | undefined>(undefined);
  // What is queued for storage but not yet written — see the draft effects below.
  const pendingDraftRef = useRef<PendingJournalDraft>(null);
  // The same queue for the server copy, flushed less often (see the draft effects).
  const pendingServerDraftRef = useRef<PendingJournalDraft>(null);
  // Whether the server may hold a draft right now. While false, a form back at its
  // blank start has nothing to remove there, so it sends no request: opening a
  // blank New Entry must not cost a server call every time.
  const serverMayHoldDraftRef = useRef(serverDraft !== undefined);
  // Transient view state for this sitting, not stored preferences.
  const [isHandwriting, setIsHandwriting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // Resolved after mount: `canGoFullscreen` reads `document`, and rendering the
  // button on one side only is a hydration mismatch.
  const [canFullscreen, setCanFullscreen] = useState(false);
  const { request: requestPosition } = useCurrentPosition();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only data unknowable during render; runs once on mount.
    setCanFullscreen(canGoFullscreen());
  }, []);

  // The unsaved-changes starting point: the snapshot as it stood once the form was
  // ready — after the date stamp on a new entry, which would otherwise count as an
  // edit the writer never made. Declared here because the restore below sets it.
  const [baseline, setBaseline] = useState<string | undefined>(undefined);

  // New: stamp the blank date with the writer's clock once, after mount — only
  // if nothing seeded or typed it first. On the New Entry screen a kept draft
  // comes back here instead, and wins over a `?date=` seed (Min, 2026-12-18).
  useEffect(() => {
    if (isEdit) return;
    // The newer of this browser's copy and the server's (Min, 2026-12-28): a draft
    // started on another device arrives here, and one written in this browser while
    // the server was unreachable wins over the server's older one.
    const localDraft = draftKey ? readJournalDraft(draftKey) : undefined;
    const draft = pickNewerJournalDraft(localDraft, serverDraft);
    if (draftKey && draft) {
      // Bring the other copy up to date, so both agree from here on.
      if (draft !== localDraft) writeJournalDraft(draftKey, draft);
      if (draft.savedAt !== serverDraft?.savedAt) {
        sendJournalDraftToServer(draft);
        serverMayHoldDraftRef.current = true;
      }
    }
    if (!draft) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the writer's clock is browser-only; seeding it during render would make the server's date and the client's disagree and break hydration. Runs once on mount.
      setForm((current) => (current.date !== "" ? current : { ...current, date: todayIso() }));
      return;
    }
    // Browser storage, like the clock, is unreadable during render.
    const restoredForm: FormFields = {
      date: draft.date !== "" ? draft.date : todayIso(),
      time: draft.time,
      title: draft.title,
      placeName: draft.placeName,
      categories: draft.categories,
      tags: draft.tags,
      content: draft.content,
    };
    setForm(restoredForm);
    setLocations(draft.locations);
    setPersons(draft.persons);
    setWeatherTemp(draft.weatherTemp);
    setWeatherUnit(draft.weatherUnit);
    setWeatherDescription(draft.weatherDescription);
    setIsPinned(draft.isPinned);
    setSaveLocked(draft.saveLocked);
    // The starting point is the blank form, not the draft: a restored draft is
    // still unsaved work, so Close asks before throwing it away.
    setBaseline(snapshotOf(seededForm(newProps?.initialValues, true), [], "", "", "", false, false));
    setDraftSavedAt(draft.savedAt);
    setDraftRestoredFrom(draft.savedAt);
    // Mount only: `draftKey` is fixed for the screen and `initialValues` is the
    // seed the form was built from, read once like the lazy initialisers above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, draftKey]);

  // --- unsaved-changes tracking ------------------------------------------------
  const snapshot = snapshotOf(form, locations, weatherTemp, weatherUnit, weatherDescription, isPinned, saveLocked);
  useEffect(() => {
    if (baseline !== undefined || form.date === "") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- records the post-stamp starting point once; guarded so it cannot loop.
    setBaseline(snapshot);
  }, [baseline, form.date, snapshot]);
  const isDirty =
    (baseline !== undefined && snapshot !== baseline) || personIdsKey(persons) !== personsBaseline;

  // --- the kept draft (New Entry only) ------------------------------------------
  // About a second after the writer stops, the form's unsaved state is queued and
  // written to this browser; a form back at its blank start queues a clear instead.
  // The queue is a ref so `pagehide` and unmount (a click into another module) can
  // write the last second of typing that the timer never got to.
  useEffect(() => {
    if (!draftKey || baseline === undefined) return;
    const fields: JournalDraftFields = {
      ...form,
      locations,
      persons,
      weatherTemp,
      weatherUnit,
      weatherDescription,
      isPinned,
      saveLocked,
    };
    const next: PendingJournalDraft =
      !isDirty || isJournalDraftEmpty(fields) ? "clear" : buildJournalDraft(fields, new Date());
    pendingDraftRef.current = next;
    // The server copy gets the same value, except a "clear" with nothing there to clear.
    if (next !== "clear") {
      pendingServerDraftRef.current = next;
      serverMayHoldDraftRef.current = true;
    } else if (serverMayHoldDraftRef.current) {
      pendingServerDraftRef.current = "clear";
      serverMayHoldDraftRef.current = false;
    }
    const timer = window.setTimeout(() => {
      const written = flushPendingJournalDraft(draftKey, pendingDraftRef);
      if (written === undefined) return;
      setDraftSavedAt(written ?? undefined);
      if (written === null) setDraftRestoredFrom(undefined);
    }, 1000);
    // The server less often: a round trip per second of typing buys nothing the
    // browser copy doesn't already cover, and unmount sends whatever is left.
    const serverTimer = window.setTimeout(() => flushPendingServerJournalDraft(pendingServerDraftRef), 3000);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(serverTimer);
    };
    // `snapshot` stands for form, locations, weather and the toggles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, baseline, isDirty, snapshot, persons]);

  useEffect(() => {
    if (!draftKey) return;
    const pending = pendingDraftRef;
    const pendingServer = pendingServerDraftRef;
    const flush = () => {
      flushPendingJournalDraft(draftKey, pending);
    };
    // `pagehide` writes the browser copy only: a server call from a closing tab may
    // never arrive, and the next visit pushes the newer browser copy up anyway.
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
      // Unmount is the accidental navigate-away inside the app: the page lives on,
      // so the server call completes.
      flushPendingServerJournalDraft(pendingServer);
    };
  }, [draftKey]);

  /** Drops the kept draft now, and anything queued, so no timer or unmount writes it back. */
  function forgetDraft() {
    if (!draftKey) return;
    pendingDraftRef.current = null;
    pendingServerDraftRef.current = null;
    clearJournalDraft(draftKey);
    // Always sent, not gated on `serverMayHoldDraftRef`: ending a draft is rare, and
    // a draft another tab sent is one this tab can't know about.
    removeJournalDraftFromServer();
    serverMayHoldDraftRef.current = false;
    setDraftSavedAt(undefined);
    setDraftRestoredFrom(undefined);
  }

  /** Close's "Discard" — the writer chose to throw the work away, draft included. */
  function discardAndClose() {
    setIsConfirmingClose(false);
    forgetDraft();
    onClose();
  }

  /** Delete Draft, after its warning: the draft and the form's contents both go. */
  function deleteDraft() {
    setIsConfirmingDeleteDraft(false);
    reset();
  }

  function handleClose() {
    if (isDirty) {
      setIsConfirmingClose(true);
      return;
    }
    onClose();
  }

  // --- field helpers -----------------------------------------------------------
  type TextField = Exclude<keyof FormFields, "categories" | "tags">;

  function update(field: TextField, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function setTaxonomy(field: "categories" | "tags", names: string[]) {
    setForm((current) => ({ ...current, [field]: names }));
  }

  /**
   * New only. Back to the starting values — the seed, if there was one, so on a
   * clone or merge draft "Clear" means "undo my edits", not "wipe the proposal".
   * Re-reads the clock, so the next entry of a sitting is stamped when written.
   */
  function reset() {
    const fresh = seededForm(newProps?.initialValues, true);
    setForm(fresh);
    setLocations([...(newProps?.initialLocations ?? [])]);
    const freshPersons = [...(newProps?.initialPersons ?? [])];
    setPersons(freshPersons);
    setPersonsBaseline(personIdsKey(freshPersons));
    setWeatherTemp("");
    setWeatherUnit("");
    setWeatherDescription("");
    setTemplateId("");
    setIsHandwriting(false);
    // Per-entry choices: a toggle left on would quietly lock or pin every entry
    // of the sitting.
    setSaveLocked(false);
    setIsPinned(false);
    setError(undefined);
    setBaseline(undefined);
    // Clear and a successful save both end the draft.
    forgetDraft();
  }

  // Fills the blank fields from a template. The merge itself is lib's
  // `applyPrefillTemplate`; `new Date()` here is deliberate — an entry's date is
  // the writer's calendar day (migration 0062).
  function handleApplyTemplate(rawId: string) {
    setTemplateId(rawId);
    if (rawId === "") return;
    const template = prefillTemplates.find((candidate) => String(candidate.id) === rawId);
    if (!template) return;

    setForm((current) => {
      const values: JournalPrefillFormValues = {
        date: current.date,
        time: current.time,
        title: current.title,
        content: current.content,
        placeName: current.placeName,
        categories: current.categories.join(", "),
        tags: current.tags.join(" "),
      };
      const filled = applyPrefillTemplate(template, values, new Date());
      return {
        ...current,
        date: filled.date,
        time: filled.time,
        title: filled.title,
        content: filled.content,
        placeName: filled.placeName,
        categories: splitNames(filled.categories, ","),
        tags: splitNames(filled.tags, /\s+/),
      };
    });
  }

  /**
   * The template picker's options, with each template's uploaded icon
   * (migration 0176). Built here rather than on the server because the URL is a
   * pure function of two fields the template already carries.
   */
  const templateOptions: IconSelectOption[] = prefillTemplates.map((template) => ({
    value: String(template.id),
    label: template.name,
    iconUrl: journalPrefillTemplateIconUrl(template),
  }));

  /**
   * Replaces both taxonomy fields with a combo's selection (migration 0177).
   *
   * The replace itself is lib's `applyTaxonomyCombo`. No confirmation: Min asked
   * (2026-12-05) for a pick to replace the existing categories and tags outright.
   */
  function handlePickCombo(combo: JournalTaxonomyCombo) {
    const selection = applyTaxonomyCombo(combo);
    setForm((current) => ({
      ...current,
      categories: selection.categories,
      tags: selection.tags,
    }));
    setIsComboPickerOpen(false);
  }

  // --- weather -------------------------------------------------------------------

  // For the first location if there is one, otherwise the default location.
  async function handleFetchWeather() {
    const source = locations[0] ?? preferences.defaultLocation;
    if (!source) {
      setError("Add a location on this tab, or set a default location in Preferences, to fetch weather.");
      return;
    }
    setIsFetchingWeather(true);
    setError(undefined);
    try {
      const result = await fetchWeatherAction(source.latitude, source.longitude, preferences.temperatureUnit);
      if (!result.ok || !result.weather) {
        setError(result.error ?? "Failed to fetch weather.");
        return;
      }
      const { temperature, unit, description } = result.weather;
      setWeatherTemp(String(temperature));
      setWeatherUnit(unit);
      setWeatherDescription(description);
    } finally {
      setIsFetchingWeather(false);
    }
  }

  // One press: read GPS, name the point, append it to the locations, fetch its
  // weather. Each stage keeps what the earlier ones produced.
  async function handleGpsAndWeather() {
    setIsLocatingAndFetching(true);
    setError(undefined);
    try {
      const located = await requestPosition();
      if (!located.ok) {
        setError(located.error);
        return;
      }
      const { latitude, longitude } = located.position;

      const geocoded = await reverseGeocodeAction(latitude, longitude);
      const locationName = geocoded.ok && geocoded.place ? geocoded.place.displayName : "";
      setLocations((current) => [...current, { latitude, longitude, locationName }]);

      // Fill Place name only while it is still empty — never overwrite typing.
      if (locationName !== "") {
        setForm((current) => (current.placeName === "" ? { ...current, placeName: locationName } : current));
      }

      const result = await fetchWeatherAction(latitude, longitude, preferences.temperatureUnit);
      if (!result.ok || !result.weather) {
        setError(result.error ?? "Got your location, but failed to fetch weather.");
        return;
      }
      const { temperature, unit, description } = result.weather;
      setWeatherTemp(String(temperature));
      setWeatherUnit(unit);
      setWeatherDescription(description);
    } finally {
      setIsLocatingAndFetching(false);
    }
  }

  // The temperature is the anchor (as in the repository): empty means no
  // weather, non-numeric is refused on save rather than silently dropped.
  const trimmedTemp = weatherTemp.trim();
  const parsedTemp = trimmedTemp === "" ? undefined : Number(trimmedTemp);
  const isTempValid = parsedTemp === undefined || Number.isFinite(parsedTemp);
  const typedWeather: EntryWeatherInput | undefined =
    parsedTemp === undefined || !Number.isFinite(parsedTemp)
      ? undefined
      : {
          temp: parsedTemp,
          unit: weatherUnit.trim(),
          description: weatherDescription.trim(),
          // The WMO code survives only while this is still exactly the reading
          // that was stored; typed-over weather goes back to 0 (no chip).
          code:
            entry?.weather &&
            parsedTemp === entry.weather.temp &&
            weatherUnit.trim() === entry.weather.unit &&
            weatherDescription.trim() === entry.weather.description
              ? entry.weather.code
              : 0,
        };

  // --- save --------------------------------------------------------------------

  function setSaving(saving: boolean) {
    setIsBusy(saving);
    newProps?.onSavingChange?.(saving);
  }

  /** After a successful new-entry save: the caller's handler, or clear for the next. */
  function finishNewSave() {
    if (newProps?.onSaved) {
      // The caller usually navigates away. The entry is written, so the kept
      // draft ends here — otherwise the unmount flush would write it back and
      // the next New Entry would offer the saved entry again as a draft.
      forgetDraft();
      newProps.onSaved();
    } else reset();
    router.refresh();
  }

  async function handleSave() {
    if (!isTempValid) {
      setError("Temperature must be a number, or empty to record no weather.");
      setActiveTab("location");
      options.onInvalidTemperature?.();
      return;
    }
    setSaving(true);
    setError(undefined);
    try {
      if (entry) {
        // An encrypted entry saves in two parts: the text (needs the password)
        // first, so a wrong password leaves the entry untouched, then the
        // metadata through the ordinary path, which carries the ciphertext over.
        if (entry.isEncrypted) {
          const password = props.mode === "edit" ? props.encryptionPassword : undefined;
          if (password === undefined) {
            setError("This entry is locked. Unlock it before saving.");
            return;
          }
          const encryptedResult = await updateEncryptedJournalEntryAction(entry.id, password, {
            title: form.title,
            content: form.content,
          });
          if (!encryptedResult.ok) {
            setError(encryptedResult.error);
            return;
          }
        }
        const result = await updateJournalEntryAction(entry.id, {
          ...form,
          locations,
          weather: typedWeather,
          isPinned,
          personIds: personIdsToSave,
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setBaseline(snapshot);
        setPersonsBaseline(personIdsKey(persons));
        if (props.mode === "edit") props.onSaved();
        return;
      }

      const result = await createJournalEntryAction({
        ...form,
        locations,
        weather: typedWeather,
        isLocked: saveLocked,
        isPinned,
        personIds: personIdsToSave,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      finishNewSave();
    } finally {
      setSaving(false);
    }
  }

  /**
   * New only — saves the draft already sealed. One action, not save-then-encrypt:
   * two calls would put the plaintext on disk in between. On failure the dialog
   * stays open so the typed password isn't lost.
   */
  async function handleSaveEncrypted(password: string, hint: string) {
    if (!isTempValid) {
      setError("Temperature must be a number, or empty to record no weather.");
      return;
    }
    setSaving(true);
    setError(undefined);
    try {
      const result = await createEncryptedJournalEntryAction(
        { ...form, locations, weather: typedWeather, isPinned, personIds: personIdsToSave },
        password,
        hint,
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setIsEncryptPromptOpen(false);
      finishNewSave();
    } finally {
      setSaving(false);
    }
  }

  // --- content field appearance --------------------------------------------------
  // Resolved once for both copies of the field (in the tab and on the fullscreen
  // stage) so they can't drift.
  const cursiveClass = handwritingClass(preferences.handwritingSize);
  const contentTexture = resolveJournalContentTexture(
    preferences.contentTextureId,
    contentTextures,
    preferences.contentTextureOpacity,
  );
  // The picture sits on an underlay so its opacity fades the picture, not the text.
  const contentTextureLayer = (radiusClass: string) =>
    contentTexture ? (
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-0 bg-center ${radiusClass}`}
        style={{
          backgroundImage: contentTexture.backgroundImage,
          backgroundSize: contentTexture.mode === "tile" ? "auto" : "cover",
          backgroundRepeat: contentTexture.mode === "tile" ? "repeat" : "no-repeat",
          opacity: contentTexture.opacity,
        }}
      />
    ) : undefined;
  const contentFamily = contentFontFamily(preferences.contentFont);
  const contentTextStyle: CSSProperties | undefined =
    preferences.contentTextColor || contentFamily
      ? {
          ...(preferences.contentTextColor ? { color: preferences.contentTextColor } : {}),
          ...(contentFamily ? { fontFamily: contentFamily } : {}),
        }
      : undefined;
  const plainSizeClass = contentSizeClass(preferences.contentFontSize);
  // The fullscreen sheet stays one size step up from the in-tab field.
  const plainFullscreenSizeClass = contentSizeClass(nextContentSizeUp(preferences.contentFontSize));

  return {
    categoryOptions, tagOptions, taxonomyCombos, preferences, contentTextures,
    locationCategoryOptions, locationTagOptions, onClose, inDialog,
    isEdit, entry, newProps, prefillTemplates, allowSealing,
    form, update, setTaxonomy, locations, setLocations,
    weatherTemp, setWeatherTemp, weatherUnit, setWeatherUnit, weatherDescription, setWeatherDescription,
    isPinned, setIsPinned, saveLocked, setSaveLocked, clips, setClips,
    persons, setPersons, personsLoaded,
    activeTab, setActiveTab, templateId, templateOptions, handleApplyTemplate,
    error, setError, isBusy, isFetchingWeather, isLocatingAndFetching,
    isComboPickerOpen, setIsComboPickerOpen, isEncryptPromptOpen, setIsEncryptPromptOpen,
    isConfirmingClose, setIsConfirmingClose, isHandwriting, setIsHandwriting,
    draftKey, draftSavedAt, draftRestoredFrom, isConfirmingDeleteDraft, setIsConfirmingDeleteDraft,
    discardAndClose, deleteDraft,
    isFullscreen, setIsFullscreen, canFullscreen,
    isDirty, handleClose, reset, handlePickCombo, handleFetchWeather, handleGpsAndWeather,
    isTempValid, handleSave, handleSaveEncrypted,
    cursiveClass, contentTexture, contentTextureLayer, contentTextStyle, plainSizeClass, plainFullscreenSizeClass,
  };
}

/** Everything the two layouts read from the form. */
export type JournalEntryFormState = ReturnType<typeof useJournalEntryForm>;
