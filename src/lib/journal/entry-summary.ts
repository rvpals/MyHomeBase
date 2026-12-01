// What the phone entry form's Details chips say about a field once it holds a
// value: "beach · winter +1", "7°C Clear", "3 people".
//
// Pure text-from-data, so it lives here rather than in the chip: the summary is a
// decision about what to show and what to fold into "+N", which is logic, and it
// has to read the same wherever an entry's details are summarised.

/** A chip's summary: the text to show, and how many items it left out. */
export interface EntryDetailSummary {
  /** Empty when the field has nothing in it — the chip then shows its own name. */
  label: string;
  /** How many further items the label didn't name. 0 when it named them all. */
  more: number;
}

const EMPTY: EntryDetailSummary = { label: "", more: 0 };

/**
 * The first `shown` names joined with a middle dot, plus how many were left out.
 * Blank names are skipped so a stray empty token never renders as " · ".
 */
export function summarizeNames(names: readonly string[], shown = 2): EntryDetailSummary {
  const present = names.map((name) => name.trim()).filter((name) => name !== "");
  if (present.length === 0) return EMPTY;
  const limit = Math.max(1, Math.floor(shown));
  return { label: present.slice(0, limit).join(" · "), more: Math.max(0, present.length - limit) };
}

/**
 * The typed weather reading as one short phrase. Takes the form's three strings
 * rather than a parsed reading, because the chip summarises what is in the boxes
 * now — including a reading the writer has half-corrected.
 *
 * The temperature is the anchor, as it is on save: with no temperature there is
 * no weather, whatever the other two boxes say.
 */
export function summarizeWeather(temp: string, unit: string, description: string): EntryDetailSummary {
  const t = temp.trim();
  if (t === "") return EMPTY;
  const reading = `${t}${unit.trim()}`;
  const words = description.trim();
  return { label: words === "" ? reading : `${reading} ${words}`, more: 0 };
}

/**
 * The entry's place: the typed place name if there is one, otherwise the first
 * pinned location's name. `more` counts the pins beyond the one the label stands
 * for, so two pins with a place name read "Island Beach SP +1".
 */
export function summarizeLocations(
  placeName: string,
  locations: readonly { locationName: string }[],
): EntryDetailSummary {
  const typed = placeName.trim();
  const firstNamed = locations.find((location) => location.locationName.trim() !== "");
  const label = typed !== "" ? typed : (firstNamed?.locationName.trim() ?? "");
  if (label === "") {
    // Pins with no names still exist: say how many rather than claiming none.
    return locations.length === 0 ? EMPTY : { label: countLabel(locations.length, "location", "locations"), more: 0 };
  }
  return { label, more: Math.max(0, locations.length - 1) };
}

/** "1 person", "3 people"; empty for zero. */
export function summarizeCount(count: number, singular: string, plural: string): EntryDetailSummary {
  if (!Number.isFinite(count) || count <= 0) return EMPTY;
  return { label: countLabel(count, singular, plural), more: 0 };
}

function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
