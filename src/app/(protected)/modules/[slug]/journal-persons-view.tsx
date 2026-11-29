"use client";

// Journal → Configuration → Meta Data → Person (migration 0189).
//
// Two halves in one card:
//   1. The person list — add, edit (with headshot) and delete.
//   2. "Map existing tag → person" — pick a tag and a person, press Map now to
//      list every entry carrying the tag, tick the ones to link, then
//      "Create Links for N entries".
//
// Narrow screens: each person row wraps its buttons under the name, the mapping
// controls stack one per line, and the preview list scrolls inside the card. The
// edit dialog is the shared `Modal`, which already goes full-width below 1024px.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { FileDropzone } from "@/components/file-dropzone";
import { Modal } from "@/components/modal";
import { PersonHeadshot } from "@/components/person-headshot";
import {
  JOURNAL_IMAGE_MIME_TYPES,
  defaultPersonDisplayName,
  searchPersons,
  type JournalPerson,
  type PersonTagMappingPreview,
} from "@/lib/journal";
import {
  clearJournalPersonHeadshotAction,
  deleteJournalPersonAction,
  linkPersonToEntriesAction,
  previewPersonTagMappingAction,
  saveJournalPersonAction,
  saveJournalPersonHeadshotAction,
} from "./journal-person-actions";
import { downscaleImageFileToJpegBase64 } from "./journal-shared";

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

const ENTRY_PATH = "/modules/journal/entries";

export function JournalPersonsView({
  persons,
  tagNames,
}: {
  persons: JournalPerson[];
  /** Every managed tag name, for the mapping tool's tag box. */
  tagNames: string[];
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  // `null` = closed; `"new"` = adding; a person = editing that one.
  const [editing, setEditing] = useState<JournalPerson | "new" | null>(null);
  const [error, setError] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);

  const shown = useMemo(() => searchPersons(persons, search), [persons, search]);

  async function handleDelete(person: JournalPerson) {
    const linkNote =
      person.linkedEntryCount > 0
        ? ` ${person.linkedEntryCount} ${person.linkedEntryCount === 1 ? "entry loses its link" : "entries lose their link"} to them; the entries themselves are not touched.`
        : "";
    if (!window.confirm(`Delete "${person.displayName}"?${linkNote}`)) return;
    setError(undefined);
    setIsBusy(true);
    try {
      const result = await deleteJournalPersonAction(person.id);
      if (!result.ok) setError(result.error);
      else router.refresh();
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search people"
            aria-label="Search people"
            className={`${INPUT_CLASS} max-w-sm flex-1 max-lg:max-w-none`}
          />
          <Button size="sm" onClick={() => setEditing("new")} disabled={isBusy}>
            Add person
          </Button>
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}

        {persons.length === 0 ? (
          <p className="text-sm text-muted">
            No people yet. Add the people your entries are about, then link them to entries here or
            in an entry&apos;s Misc tab.
          </p>
        ) : shown.length === 0 ? (
          <p className="text-sm text-muted">Nobody matches &ldquo;{search}&rdquo;.</p>
        ) : (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {shown.map((person) => (
              <li key={person.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                <PersonHeadshot
                  personId={person.id}
                  displayName={person.displayName}
                  headshotMimeType={person.headshotMimeType}
                  version={person.updatedAt}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{person.displayName}</p>
                  <p className="truncate text-xs text-muted">
                    {[
                      defaultPersonDisplayName(person.firstName, person.lastName),
                      person.dateOfBirth && `born ${person.dateOfBirth}`,
                      `${person.linkedEntryCount} ${person.linkedEntryCount === 1 ? "entry" : "entries"}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {person.description && (
                    <p className="truncate text-xs text-muted">{person.description}</p>
                  )}
                </div>
                <div className="flex gap-2 max-lg:w-full max-lg:justify-end">
                  <Button size="sm" variant="secondary" onClick={() => setEditing(person)} disabled={isBusy}>
                    Edit
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => void handleDelete(person)} disabled={isBusy}>
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <PersonTagMapper persons={persons} tagNames={tagNames} />

      {editing !== null && (
        <PersonEditor
          person={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

/** Add or edit one person, headshot included. */
function PersonEditor({
  person,
  onClose,
  onSaved,
}: {
  /** Undefined when adding. */
  person?: JournalPerson;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [firstName, setFirstName] = useState(person?.firstName ?? "");
  const [lastName, setLastName] = useState(person?.lastName ?? "");
  const [displayName, setDisplayName] = useState(person?.displayName ?? "");
  const [dateOfBirth, setDateOfBirth] = useState(person?.dateOfBirth ?? "");
  const [description, setDescription] = useState(person?.description ?? "");
  // A picked headshot, already downscaled, waiting for Save — so a new person's
  // photo can be chosen before the row exists to attach it to.
  const [pendingHeadshot, setPendingHeadshot] = useState<string>();
  const [removeHeadshot, setRemoveHeadshot] = useState(false);
  const [error, setError] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);

  async function handleHeadshotFile(file: File) {
    setError(undefined);
    try {
      setPendingHeadshot(await downscaleImageFileToJpegBase64(file));
      setRemoveHeadshot(false);
    } catch (readError) {
      setError(readError instanceof Error ? readError.message : "That picture could not be read.");
    }
  }

  async function handleSave() {
    setError(undefined);
    setIsBusy(true);
    try {
      const saved = await saveJournalPersonAction(person?.id, {
        firstName,
        lastName,
        displayName,
        dateOfBirth,
        description,
      });
      if (!saved.ok || !saved.person) {
        setError(saved.error ?? "Failed to save the person.");
        return;
      }
      if (pendingHeadshot) {
        const result = await saveJournalPersonHeadshotAction(saved.person.id, "image/jpeg", pendingHeadshot);
        if (!result.ok) {
          setError(`Saved, but the headshot was not: ${result.error}`);
          return;
        }
      } else if (removeHeadshot && person?.headshotMimeType) {
        const result = await clearJournalPersonHeadshotAction(saved.person.id);
        if (!result.ok) {
          setError(`Saved, but the headshot was not removed: ${result.error}`);
          return;
        }
      }
      onSaved();
    } finally {
      setIsBusy(false);
    }
  }

  const showsStoredHeadshot = Boolean(person?.headshotMimeType) && !removeHeadshot && !pendingHeadshot;
  const defaultName = defaultPersonDisplayName(firstName, lastName);

  return (
    <Modal
      title={person ? `Edit person: ${person.displayName}` : "Add person"}
      onClose={onClose}
      isBusy={isBusy}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isBusy}>
            Cancel
          </Button>
          <Button onClick={() => void handleSave()} disabled={isBusy}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <p className="text-sm text-red-400">{error}</p>}

        <div className="grid grid-cols-2 gap-3 max-lg:grid-cols-1">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-ink">First name</span>
            <input value={firstName} onChange={(event) => setFirstName(event.target.value)} className={INPUT_CLASS} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-ink">Last name</span>
            <input value={lastName} onChange={(event) => setLastName(event.target.value)} className={INPUT_CLASS} />
          </label>
        </div>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Display name</span>
          <input
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder={defaultName || "First name Last name"}
            className={INPUT_CLASS}
          />
          <span className="mt-1 block text-xs text-muted">
            What every screen shows. Leave blank to use &ldquo;{defaultName || "First name Last name"}&rdquo;.
          </span>
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Date of birth</span>
          <input
            type="date"
            value={dateOfBirth}
            onChange={(event) => setDateOfBirth(event.target.value)}
            className={`${INPUT_CLASS} max-w-xs max-lg:max-w-none`}
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Description</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
            className={INPUT_CLASS}
          />
        </label>

        <div>
          <span className="mb-1 block text-sm font-medium text-ink">Headshot</span>
          <div className="flex items-center gap-3">
            {pendingHeadshot ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local preview of a picked file, not a served asset.
              <img
                src={`data:image/jpeg;base64,${pendingHeadshot}`}
                alt=""
                className="h-20 w-20 shrink-0 rounded-full object-cover"
              />
            ) : (
              <PersonHeadshot
                personId={person?.id ?? 0}
                displayName={displayName || defaultName || "?"}
                headshotMimeType={showsStoredHeadshot ? person?.headshotMimeType : undefined}
                version={person?.updatedAt}
                size="lg"
              />
            )}
            <div className="flex-1">
              <FileDropzone
                accept={JOURNAL_IMAGE_MIME_TYPES.join(",")}
                disabled={isBusy}
                label="Drop a photo here, or click to browse"
                onFile={(file) => void handleHeadshotFile(file)}
              />
            </div>
          </div>
          {(pendingHeadshot || showsStoredHeadshot) && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setPendingHeadshot(undefined);
                setRemoveHeadshot(true);
              }}
              className="mt-2 text-xs text-muted hover:text-red-400"
            >
              Remove headshot
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** "Map existing tag → person": preview the tag's entries, tick, link. */
function PersonTagMapper({ persons, tagNames }: { persons: JournalPerson[]; tagNames: string[] }) {
  const router = useRouter();
  const [tagName, setTagName] = useState("");
  const [personId, setPersonId] = useState<number | "">("");
  const [preview, setPreview] = useState<PersonTagMappingPreview>();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);

  async function handleMapNow() {
    setError(undefined);
    setNotice(undefined);
    if (personId === "") {
      setError("Pick a person to map the tag to.");
      return;
    }
    setIsBusy(true);
    try {
      const result = await previewPersonTagMappingAction(tagName, personId);
      if (!result.ok || !result.preview) {
        setError(result.error ?? "Failed to find the entries with that tag.");
        setPreview(undefined);
        return;
      }
      setPreview(result.preview);
      // Everything not yet linked starts ticked — the usual intent of "Map now"
      // is "all of them", and unticking a few is the exception.
      setSelected(
        new Set(result.preview.matches.filter((match) => !match.isAlreadyLinked).map((match) => match.entryId)),
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function handleCreateLinks() {
    if (!preview || selected.size === 0) return;
    setError(undefined);
    setIsBusy(true);
    try {
      const result = await linkPersonToEntriesAction(preview.person.id, [...selected]);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNotice(
        `Linked ${preview.person.displayName} to ${result.createdCount ?? 0} ${result.createdCount === 1 ? "entry" : "entries"}.`,
      );
      setPreview(undefined);
      setSelected(new Set());
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  }

  function toggle(entryId: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(entryId)) next.delete(entryId);
      else next.add(entryId);
      return next;
    });
  }

  const linkable = preview?.matches.filter((match) => !match.isAlreadyLinked) ?? [];

  return (
    <section className="flex flex-col gap-3 border-t border-line pt-4">
      <div>
        <h3 className="text-sm font-semibold text-ink">Map existing tag → person</h3>
        <p className="text-xs text-muted">
          Link every entry carrying a tag to a person — for example the tag &ldquo;Liang&rdquo; to
          MinLiang Huang. You see the entries and choose which to link before anything is written.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-2 max-lg:flex-col max-lg:items-stretch">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Tag</span>
          <input
            value={tagName}
            onChange={(event) => {
              setTagName(event.target.value);
              setPreview(undefined);
            }}
            list="journal-person-map-tags"
            placeholder="Type or pick a tag"
            className={`${INPUT_CLASS} w-56 max-lg:w-full`}
          />
          <datalist id="journal-person-map-tags">
            {tagNames.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Person</span>
          <select
            value={personId}
            onChange={(event) => {
              setPersonId(event.target.value === "" ? "" : Number(event.target.value));
              setPreview(undefined);
            }}
            className={`${INPUT_CLASS} w-56 max-lg:w-full`}
          >
            <option value="">Pick a person…</option>
            {persons.map((person) => (
              <option key={person.id} value={person.id}>
                {person.displayName}
              </option>
            ))}
          </select>
        </label>
        <Button
          size="sm"
          onClick={() => void handleMapNow()}
          disabled={isBusy || tagName.trim() === "" || personId === ""}
        >
          Map now
        </Button>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}
      {notice && <p className="text-sm text-ink">{notice}</p>}

      {preview && (
        <div className="flex flex-col gap-2">
          {preview.matches.length === 0 ? (
            <p className="text-sm text-muted">No entry carries the tag &ldquo;{preview.tagName}&rdquo;.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                <span>
                  {preview.matches.length} {preview.matches.length === 1 ? "entry carries" : "entries carry"}{" "}
                  &ldquo;{preview.tagName}&rdquo;
                  {preview.matches.length > linkable.length &&
                    ` · ${preview.matches.length - linkable.length} already linked`}
                </span>
                {linkable.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="underline hover:text-ink"
                      onClick={() => setSelected(new Set(linkable.map((match) => match.entryId)))}
                    >
                      Select all
                    </button>
                    <button type="button" className="underline hover:text-ink" onClick={() => setSelected(new Set())}>
                      Select none
                    </button>
                  </>
                )}
              </div>
              <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-lg border border-line">
                {preview.matches.map((match) => (
                  <li key={match.entryId} className="flex items-center gap-3 px-3 py-1.5 text-sm">
                    <input
                      type="checkbox"
                      aria-label={`Link entry ${match.entryId}`}
                      checked={match.isAlreadyLinked || selected.has(match.entryId)}
                      disabled={match.isAlreadyLinked || isBusy}
                      onChange={() => toggle(match.entryId)}
                    />
                    <span className="shrink-0 font-mono text-xs text-muted">
                      {match.entryDate}
                      {match.entryTime && ` ${match.entryTime}`}
                    </span>
                    <Link
                      href={`${ENTRY_PATH}/${match.entryId}`}
                      className={`min-w-0 flex-1 truncate hover:underline ${match.isAlreadyLinked ? "text-muted" : "text-ink"}`}
                    >
                      {match.title || "(untitled)"}
                    </Link>
                    {match.isAlreadyLinked && <span className="shrink-0 text-xs text-muted">linked</span>}
                  </li>
                ))}
              </ul>
              <div>
                <Button
                  size="sm"
                  onClick={() => void handleCreateLinks()}
                  disabled={isBusy || selected.size === 0}
                >
                  Create Links for {selected.size} {selected.size === 1 ? "entry" : "entries"}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
