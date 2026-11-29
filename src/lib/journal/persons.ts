// Persons — the people a journal entry is about (migration 0189).
//
// Managed on Journal → Configuration → Meta Data → Person, picked per entry in the
// editor's Misc tab, listed in the viewer's Misc Info. The "Map existing tag →
// person" tool turns years of tagging ("Liang") into links in two steps: preview
// the entries carrying the tag, then link the ticked ones.
//
// Every function takes the person port and plain data, so the Meta Data screen,
// the entry editor and the `journal-persons` CLI command all run the same code.

import { decodeImageUpload, type DecodedImage, type ImageUploadInput } from "@/lib/shared/image-upload";
import type { JournalPersonRepository } from "./ports";
import {
  entryPersonIdsSchema,
  personLinkEntryIdsSchema,
  savePersonSchema,
  type SavePersonInput,
} from "./schema";
import type { JournalPerson, JournalPersonTagMatch } from "./types";

/**
 * The headshot cap, on the decoded bytes. The browser downsizes to a 512px JPEG
 * before upload, which lands well under this; the cap is the backstop for the
 * CLI and for a browser that skipped the resize.
 */
export const MAX_PERSON_HEADSHOT_BYTES = 512 * 1024;

export function listPersons(repo: JournalPersonRepository): JournalPerson[] {
  return repo.listPersons();
}

/** Looks a person up by id, throwing a readable error when there is none. */
function requirePerson(repo: JournalPersonRepository, id: number): JournalPerson {
  const person = repo.getPersonById(id);
  if (!person) throw new Error(`Person #${id} no longer exists.`);
  return person;
}

/**
 * Refuses a display name another person already has. Checked here so the reader
 * gets a sentence rather than a UNIQUE-constraint error from SQLite.
 */
function assertDisplayNameFree(
  repo: JournalPersonRepository,
  displayName: string,
  exceptId?: number,
): void {
  const holder = repo.getPersonByDisplayName(displayName);
  if (holder && holder.id !== exceptId) {
    throw new Error(`Another person is already shown as "${holder.displayName}". Pick a different display name.`);
  }
}

/** Creates a person. A blank display name becomes "First Last". */
export function createPerson(repo: JournalPersonRepository, input: SavePersonInput): JournalPerson {
  const data = savePersonSchema.parse(input);
  assertDisplayNameFree(repo, data.displayName);
  return repo.createPerson(data);
}

/** Replaces a person's fields. The headshot and links are untouched. */
export function updatePerson(
  repo: JournalPersonRepository,
  id: number,
  input: SavePersonInput,
): JournalPerson {
  requirePerson(repo, id);
  const data = savePersonSchema.parse(input);
  assertDisplayNameFree(repo, data.displayName, id);
  return repo.updatePerson(id, data);
}

/**
 * Deletes a person and every link to it. Returns how many live entries lost the
 * link, so the caller can say so.
 */
export function deletePerson(repo: JournalPersonRepository, id: number): number {
  const person = requirePerson(repo, id);
  repo.deletePerson(id);
  return person.linkedEntryCount;
}

/** Stores a headshot, through the same allowlist and size gate every image upload uses. */
export function setPersonHeadshot(
  repo: JournalPersonRepository,
  id: number,
  upload: ImageUploadInput,
): void {
  requirePerson(repo, id);
  repo.setPersonHeadshot(id, decodeImageUpload(upload, MAX_PERSON_HEADSHOT_BYTES));
}

export function clearPersonHeadshot(repo: JournalPersonRepository, id: number): void {
  requirePerson(repo, id);
  repo.setPersonHeadshot(id, undefined);
}

/** The headshot bytes, for the serving route only. */
export function getPersonHeadshot(
  repo: JournalPersonRepository,
  id: number,
): DecodedImage | undefined {
  return repo.getPersonHeadshot(id);
}

export function listPersonsForEntry(repo: JournalPersonRepository, entryId: number): JournalPerson[] {
  return repo.listPersonsForEntry(entryId);
}

/**
 * Sets exactly which people an entry is linked to — the editor's Save.
 *
 * Every id must be a person that exists: a picker built from a stale list could
 * otherwise write a link to a person deleted in another tab, which no screen
 * would ever show and nothing would ever clean up.
 */
export function setEntryPersons(
  repo: JournalPersonRepository,
  entryId: number,
  personIds: number[],
): void {
  const ids = entryPersonIdsSchema.parse(personIds);
  for (const id of ids) requirePerson(repo, id);
  repo.replaceEntryPersons(entryId, ids);
}

/** What "Map now" shows: the entries carrying the tag, and how many can still be linked. */
export interface PersonTagMappingPreview {
  person: JournalPerson;
  tagName: string;
  matches: JournalPersonTagMatch[];
  /** Matches not already linked — the most the "Create Links" button can create. */
  linkableCount: number;
}

/**
 * Step one of "Map existing tag → person": every live entry carrying the tag,
 * each flagged with whether it already links to the person. Writes nothing.
 */
export function previewPersonTagMapping(
  repo: JournalPersonRepository,
  tagName: string,
  personId: number,
): PersonTagMappingPreview {
  const tag = tagName.trim();
  if (tag === "") throw new Error("Pick a tag to map.");
  const person = requirePerson(repo, personId);
  const matches = repo.listTagMatchesForPerson(tag, personId);
  return {
    person,
    tagName: tag,
    matches,
    linkableCount: matches.filter((match) => !match.isAlreadyLinked).length,
  };
}

/**
 * Step two: links the person to each ticked entry. Already-linked entries and ids
 * that are no longer live entries are skipped, so the count returned is what was
 * actually created.
 */
export function linkPersonToEntries(
  repo: JournalPersonRepository,
  personId: number,
  entryIds: number[],
): number {
  const ids = personLinkEntryIdsSchema.parse(entryIds);
  requirePerson(repo, personId);
  return repo.linkPersonToEntries(personId, ids);
}

/**
 * Filters people by a search term, case-insensitively, across display, first and
 * last name. Pure, so the entry editor's picker and the CLI match the same way.
 */
export function searchPersons(persons: JournalPerson[], term: string): JournalPerson[] {
  const needle = term.trim().toLowerCase();
  if (needle === "") return persons;
  return persons.filter((person) =>
    [person.displayName, person.firstName, person.lastName].some((field) =>
      field.toLowerCase().includes(needle),
    ),
  );
}

/** Up to two initials for the no-headshot circle: "MinLiang Huang" → "MH". */
export function personInitials(displayName: string): string {
  const words = displayName.trim().split(/\s+/).filter((word) => word !== "");
  if (words.length === 0) return "?";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}
