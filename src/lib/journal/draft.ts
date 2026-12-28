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
// Since 2026-12-28 the draft is also kept on the server, one row per user
// (migration 0219), so it follows the writer to another device, and entering a
// Journal screen while one exists asks whether to continue it. The browser copy
// stays: a closed tab can't be relied on to reach the server, and whichever copy is
// newer wins (`pickNewerJournalDraft`).
//
// Decided with Min:
// - One draft per user — the latest wins, two tabs and two devices included.
// - Never expires: it stays until Save, Clear, Discard on Close, Delete Draft or the
//   prompt's "remove it".
// - Plain text, in the browser and on the server, even for an entry about to be
//   saved encrypted (server copy accepted 2026-12-28).
// - New Entry only — not Edit, Clone or the merge dialog.

import { z } from "zod";
import type { JournalDraftRepository } from "./ports";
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

/**
 * A draft as it arrives from browser storage or a server action — trust neither.
 * `savedAt` must be a real timestamp: it orders the browser and server copies.
 */
export const journalDraftSchema = z.object({
  version: z.literal(JOURNAL_DRAFT_VERSION),
  savedAt: z
    .string()
    .min(1)
    .refine((value) => !Number.isNaN(Date.parse(value)), "savedAt must be a timestamp"),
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
  const parsed = journalDraftSchema.safeParse(value);
  return parsed.success ? (parsed.data as JournalDraft) : undefined;
}

/**
 * The newer of two drafts by `savedAt`, or the one that exists. A tie keeps the
 * first. Used where a browser copy and a server copy meet.
 */
export function pickNewerJournalDraft(
  first: JournalDraft | undefined,
  second: JournalDraft | undefined,
): JournalDraft | undefined {
  if (!first) return second;
  if (!second) return first;
  return Date.parse(second.savedAt) > Date.parse(first.savedAt) ? second : first;
}

/**
 * A one-line hint of what the draft is, for the prompt: the title, else the start of
 * the content with its line breaks folded. "" when the draft has neither.
 */
export function journalDraftPreview(draft: JournalDraftFields, maxLength = 80): string {
  const text = (draft.title.trim() || draft.content).replace(/\s+/g, " ").trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
}

// --- the server copy (migration 0219) ------------------------------------------

/**
 * A ceiling on one stored draft, so a broken or hostile client can't fill the
 * database through an action every keystroke reaches. Far above any real entry.
 */
export const MAX_JOURNAL_DRAFT_JSON_LENGTH = 2_000_000;

/** The user's server draft, or undefined when none is kept or the row can't be read. */
export function getJournalDraft(repo: JournalDraftRepository, userId: number): JournalDraft | undefined {
  const stored = repo.getDraft(userId);
  return stored ? parseJournalDraft(stored.draftJson) : undefined;
}

/**
 * Replaces the user's server draft. Throws on a draft of the wrong shape or one
 * over the size ceiling; an empty form is not a draft, so it removes the stored one
 * instead of keeping it. Returns what is now kept.
 */
export function saveJournalDraft(
  repo: JournalDraftRepository,
  userId: number,
  input: unknown,
): JournalDraft | undefined {
  const draft = journalDraftSchema.parse(input) as JournalDraft;
  if (isJournalDraftEmpty(draft)) {
    repo.deleteDraft(userId);
    return undefined;
  }
  const draftJson = JSON.stringify(draft);
  if (draftJson.length > MAX_JOURNAL_DRAFT_JSON_LENGTH) {
    throw new Error("This draft is too large to keep on the server.");
  }
  repo.saveDraft(userId, { draftJson, savedAt: draft.savedAt });
  return draft;
}

/** Removes the user's server draft. Nothing happens when there is none. */
export function discardJournalDraft(repo: JournalDraftRepository, userId: number): void {
  repo.deleteDraft(userId);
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
