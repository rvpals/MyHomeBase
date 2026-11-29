"use client";

// "People" on the journal entry form's Misc tab (migration 0189): the persons this
// entry is about, as removable chips, plus a picker to add another.
//
// Unlike `JournalEntryClipsField`, nothing here writes on its own. The chosen
// people are form state, saved with the entry by the Save button — on a new
// entry there is no row to link to until then, and one rule for both modes is
// easier to predict than "immediate here, pending there".
//
// Loads the person list itself, through `journal-person-actions`, so the four
// screens that render the editor don't each have to read and pass it down.
//
// A native <select> picks the next person, deliberately: it is one tap on a
// phone, needs no positioning, and a household's list of people is short. If it
// grows past what a select scrolls comfortably, `searchPersons` is already in lib
// for a filter box.

import { useEffect, useState } from "react";
import { PersonHeadshot } from "@/components/person-headshot";
import type { JournalPerson } from "@/lib/journal";
import { listJournalPersonsAction } from "./journal-person-actions";

const SELECT_CLASS =
  "w-full max-w-xs rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass max-lg:max-w-none";

const META_DATA_PATH = "/modules/journal/metadata";

export function JournalEntryPersonsField({
  value,
  onChange,
  disabled = false,
}: {
  value: JournalPerson[];
  onChange: (next: JournalPerson[]) => void;
  disabled?: boolean;
}) {
  const [allPersons, setAllPersons] = useState<JournalPerson[]>();
  const [loadError, setLoadError] = useState<string>();

  useEffect(() => {
    let isCurrent = true;
    void listJournalPersonsAction().then((result) => {
      if (!isCurrent) return;
      if (result.ok && result.persons) setAllPersons(result.persons);
      else setLoadError(result.error ?? "Failed to load the people.");
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  const chosenIds = new Set(value.map((person) => person.id));
  const available = (allPersons ?? []).filter((person) => !chosenIds.has(person.id));

  function add(personId: number) {
    const person = allPersons?.find((candidate) => candidate.id === personId);
    if (person) onChange([...value, person]);
  }

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-ink">People</h3>

      {value.length === 0 ? (
        <p className="text-sm text-muted">No one linked to this entry yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {value.map((person) => (
            <li
              key={person.id}
              className="flex items-center gap-1.5 rounded-full border border-line bg-paper py-0.5 pl-0.5 pr-2 text-sm text-ink"
            >
              <PersonHeadshot
                personId={person.id}
                displayName={person.displayName}
                headshotMimeType={person.headshotMimeType}
                version={person.updatedAt}
                size="sm"
              />
              <span>{person.displayName}</span>
              <button
                type="button"
                onClick={() => onChange(value.filter((chosen) => chosen.id !== person.id))}
                disabled={disabled}
                aria-label={`Remove ${person.displayName}`}
                className="ml-0.5 text-muted hover:text-red-400"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {loadError ? (
        <p className="text-sm text-red-400">{loadError}</p>
      ) : allPersons === undefined ? (
        <p className="text-xs text-muted">Loading people…</p>
      ) : allPersons.length === 0 ? (
        <p className="text-xs text-muted">
          No people defined yet — add them on{" "}
          <a href={META_DATA_PATH} className="underline hover:text-ink">
            Configuration → Meta Data → Person
          </a>
          .
        </p>
      ) : (
        <select
          value=""
          onChange={(event) => {
            if (event.target.value !== "") add(Number(event.target.value));
          }}
          disabled={disabled || available.length === 0}
          aria-label="Add a person to this entry"
          className={SELECT_CLASS}
        >
          <option value="">{available.length === 0 ? "Everyone is already linked" : "Add a person…"}</option>
          {available.map((person) => (
            <option key={person.id} value={person.id}>
              {person.displayName}
            </option>
          ))}
        </select>
      )}
      <p className="text-xs text-muted">Saved with the entry when you press Save.</p>
    </div>
  );
}
