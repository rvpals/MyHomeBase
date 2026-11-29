"use client";

// "Show interesting person info" — how old every person in the app was on an
// entry's date. Opened by the face button beside the $ in the entry viewer.
//
// Route-local, like `journal-day-expenses.tsx`: it fetches (through the existing
// `listJournalPersonsAction`), which a registered shared component may not. The
// age arithmetic and who is left out (no birthday, not yet born) are
// `personAgesOnDate` in `@/lib/journal`; this file only presents the result.

import { useEffect, useState } from "react";
import { Modal } from "@/components/modal";
import { Button } from "@/components/button";
import { PersonHeadshot } from "@/components/person-headshot";
import { formatPersonAge, personAgesOnDate, type JournalPerson } from "@/lib/journal";
import { listJournalPersonsAction } from "./journal-person-actions";

export interface JournalPersonAgesProps {
  /** The entry's date, "YYYY-MM-DD". */
  date: string;
  /** Fired by Escape, the overlay, the ✕ and the Close button. */
  onClose: () => void;
}

type Loaded = { persons?: JournalPerson[]; error?: string };

export function JournalPersonAges({ date, onClose }: JournalPersonAgesProps) {
  const [loaded, setLoaded] = useState<Loaded | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    void listJournalPersonsAction().then((result) => {
      if (cancelled) return;
      setLoaded(
        result.ok && result.persons
          ? { persons: result.persons }
          : { error: result.error ?? "Could not load the people." },
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Derived during render: the people list is fetched once, the date may change.
  let ages: ReturnType<typeof personAgesOnDate> | undefined;
  let error = loaded?.error;
  if (loaded?.persons) {
    try {
      ages = personAgesOnDate(loaded.persons, date);
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "Could not work out the ages.";
    }
  }

  return (
    <Modal
      title={`People on ${date}`}
      description={ages ? "Each person's age on this entry's date, oldest first." : undefined}
      size="md"
      onClose={onClose}
      footer={
        <Button size="sm" onClick={onClose}>
          Close
        </Button>
      }
    >
      {error ? (
        <p className="text-sm text-red-400">{error}</p>
      ) : !ages ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : ages.length === 0 ? (
        <p className="text-sm text-muted">
          Nobody with a known date of birth had been born yet on this date.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line border-y border-line">
          {ages.map((age, index) => (
            <li
              key={age.person.id}
              className={`flex items-center gap-3 px-2 py-2 ${index % 2 === 1 ? "bg-paper" : ""}`}
            >
              <PersonHeadshot
                personId={age.person.id}
                displayName={age.person.displayName}
                headshotMimeType={age.person.headshotMimeType}
                version={age.person.updatedAt}
                size="md"
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold text-ink">
                  {age.person.displayName}
                  {age.isBirthday && !age.isBirthDate && (
                    <span className="ml-2 rounded-full bg-brass-soft px-2 py-0.5 text-xs font-semibold text-brass-dark">
                      Birthday
                    </span>
                  )}
                </span>
                <span className="text-sm text-ink">{formatPersonAge(age)}</span>
                <span className="font-mono text-xs text-muted">Born {age.person.dateOfBirth}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
