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

import { useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { canGoFullscreen } from "@/components/fullscreen-stage";
import type { IconSelectOption } from "@/components/icon-select";
import { useCurrentPosition } from "@/components/use-current-position";
import type { ClipSummary } from "@/lib/clips";
import type { DashboardTextureItem } from "@/lib/dashboard-texture";
import {
  applyPrefillTemplate,
  applyTaxonomyCombo,
  describeTaxonomyCombo,
  contentFontFamily,
  contentSizeClass,
  handwritingSizeClass,
  nextContentSizeUp,
  resolveJournalContentTexture,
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
   * Called after a successful save. Without it the form clears for the next
   * entry, which is what the New Entry screen wants.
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
  const [saveLocked, setSaveLocked] = useState(false);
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

  // New: stamp the blank date with the writer's clock once, after mount — only
  // if nothing seeded or typed it first.
  useEffect(() => {
    if (isEdit) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the writer's clock is browser-only; seeding it during render would make the server's date and the client's disagree and break hydration. Runs once on mount.
    setForm((current) => (current.date !== "" ? current : { ...current, date: todayIso() }));
  }, [isEdit]);

  // --- unsaved-changes tracking ------------------------------------------------
  // Everything Save would write, as one comparable string. Clips are left out:
  // they are written the moment they change, so there is nothing to lose.
  const snapshot = JSON.stringify([
    form,
    locations,
    weatherTemp,
    weatherUnit,
    weatherDescription,
    isPinned,
    saveLocked,
  ]);
  // The snapshot as it stood once the form was ready — after the date stamp on a
  // new entry, which would otherwise count as an edit the writer never made.
  const [baseline, setBaseline] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (baseline !== undefined || form.date === "") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- records the post-stamp starting point once; guarded so it cannot loop.
    setBaseline(snapshot);
  }, [baseline, form.date, snapshot]);
  const isDirty =
    (baseline !== undefined && snapshot !== baseline) || personIdsKey(persons) !== personsBaseline;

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
   * The replace itself is lib's `applyTaxonomyCombo`; the **confirmation** is
   * here, because it is presentation. It is asked only when there is something to
   * lose — applying a combo to an untagged entry throws nothing away, and a
   * confirm on every pick would train the reader to dismiss the one that matters.
   */
  function handlePickCombo(combo: JournalTaxonomyCombo) {
    const hasExisting = form.categories.length > 0 || form.tags.length > 0;
    if (
      hasExisting &&
      !window.confirm(
        `Replace this entry's categories and tags with the combo "${combo.name}"?\n\n` +
          `${describeTaxonomyCombo(combo)}\n\nWhat is there now will be discarded.`,
      )
    ) {
      return;
    }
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
    if (newProps?.onSaved) newProps.onSaved();
    else reset();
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
    isFullscreen, setIsFullscreen, canFullscreen,
    isDirty, handleClose, reset, handlePickCombo, handleFetchWeather, handleGpsAndWeather,
    isTempValid, handleSave, handleSaveEncrypted,
    cursiveClass, contentTexture, contentTextureLayer, contentTextStyle, plainSizeClass, plainFullscreenSizeClass,
  };
}

/** Everything the two layouts read from the form. */
export type JournalEntryFormState = ReturnType<typeof useJournalEntryForm>;
