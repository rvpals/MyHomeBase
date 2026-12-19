// The New Entry form's unsaved draft (Min, 2026-12-18).
//
// A half-written entry used to vanish when the writer clicked another module, closed
// the tab or the phone dropped the page. The form now keeps a copy of itself in the
// browser while it has unsaved changes and fills itself back in on the next visit.
//
// This file is the rules: what a draft holds, how it is stamped, how a stored string
// is read back, and when a form is too empty to be worth keeping. Storing it is the
// browser's job and lives beside the form (journal-draft-store.ts). Pure, so the
// web form and the test share one definition.
//
// Decided with Min:
// - One draft per user per browser — the latest wins, two tabs included.
// - Never expires: it stays until Save, Clear, Discard on Close or Delete Draft.
// - Plain text in browser storage, even for an entry about to be saved encrypted.
// - New Entry only — not Edit, Clone or the merge dialog.

import { z } from "zod";
import type { JournalPerson } from "./types";

/** Bumped when the shape changes; a draft of another version is ignored, not migrated. */
export const JOURNAL_DRAFT_VERSION = 1;

/** One pin on the draft — the same fields the entry form sends on save. */
export interface JournalDraftLocation {
  latitude: number;
  longitude: number;
  locationName: string;
  streetAddress?: string;
  savedLocationId?: number;
}

/** Everything the New Entry form would save, as the form holds it. */
export interface JournalDraftFields {
  date: string;
  time: string;
  title: string;
  placeName: string;
  categories: string[];
  tags: string[];
  content: string;
  locations: JournalDraftLocation[];
  /** Kept whole, so the people strip can draw names and headshots on restore. */
  persons: JournalPerson[];
  /** The weather inputs as typed — strings, since "-" or "1." is not a number yet. */
  weatherTemp: string;
  weatherUnit: string;
  weatherDescription: string;
  isPinned: boolean;
  saveLocked: boolean;
}

export interface JournalDraft extends JournalDraftFields {
  version: typeof JOURNAL_DRAFT_VERSION;
  /** ISO timestamp of the write, for the form's "Draft saved …" line. */
  savedAt: string;
}

const personSchema = z.object({
  id: z.number().int(),
  firstName: z.string(),
  lastName: z.string(),
  displayName: z.string(),
  dateOfBirth: z.string(),
  description: z.string(),
  headshotMimeType: z.string().optional(),
  linkedEntryCount: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const draftSchema = z.object({
  version: z.literal(JOURNAL_DRAFT_VERSION),
  savedAt: z.string().min(1),
  date: z.string(),
  time: z.string(),
  title: z.string(),
  placeName: z.string(),
  categories: z.array(z.string()),
  tags: z.array(z.string()),
  content: z.string(),
  locations: z.array(
    z.object({
      latitude: z.number(),
      longitude: z.number(),
      locationName: z.string(),
      streetAddress: z.string().optional(),
      savedLocationId: z.number().int().optional(),
    }),
  ),
  persons: z.array(personSchema),
  weatherTemp: z.string(),
  weatherUnit: z.string(),
  weatherDescription: z.string(),
  isPinned: z.boolean(),
  saveLocked: z.boolean(),
});

/** The browser-storage key for a user's draft. Per user, so a shared browser keeps them apart. */
export function journalDraftStorageKey(userId: number): string {
  return `myhomebase:journal-draft:${userId}`;
}

/** Stamps the form's fields into a draft. `now` is passed in so the test controls it. */
export function buildJournalDraft(fields: JournalDraftFields, now: Date): JournalDraft {
  return {
    version: JOURNAL_DRAFT_VERSION,
    savedAt: now.toISOString(),
    date: fields.date,
    time: fields.time,
    title: fields.title,
    placeName: fields.placeName,
    categories: [...fields.categories],
    tags: [...fields.tags],
    content: fields.content,
    locations: fields.locations.map((location) => ({ ...location })),
    persons: fields.persons.map((person) => ({ ...person })),
    weatherTemp: fields.weatherTemp,
    weatherUnit: fields.weatherUnit,
    weatherDescription: fields.weatherDescription,
    isPinned: fields.isPinned,
    saveLocked: fields.saveLocked,
  };
}

/**
 * Reads a stored draft back. `undefined` for nothing stored, text that isn't JSON,
 * the wrong shape or another version — a bad draft is ignored, never a reason for
 * the form to fail to open.
 */
export function parseJournalDraft(raw: string | null): JournalDraft | undefined {
  if (raw === null || raw === "") return undefined;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return undefined;
  }
  const parsed = draftSchema.safeParse(value);
  return parsed.success ? (parsed.data as JournalDraft) : undefined;
}

/**
 * True when the form holds nothing the writer typed or picked, so there is nothing
 * worth keeping. The date, the time and the Pin/Lock toggles don't count on their
 * own: the date is stamped by the clock, and a toggle with no words is not a draft.
 */
export function isJournalDraftEmpty(fields: JournalDraftFields): boolean {
  return (
    fields.title.trim() === "" &&
    fields.content.trim() === "" &&
    fields.placeName.trim() === "" &&
    fields.categories.length === 0 &&
    fields.tags.length === 0 &&
    fields.locations.length === 0 &&
    fields.persons.length === 0 &&
    fields.weatherTemp.trim() === "" &&
    fields.weatherDescription.trim() === ""
  );
}
