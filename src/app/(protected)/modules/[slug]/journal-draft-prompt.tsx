"use client";

// The "continue writing?" prompt (Min, 2026-12-28). Shown on every Journal screen
// except New Entry while the reader has an unsaved New Entry draft, and only when
// Preferences → "Keep draft for new entry" is on (the section decides that).
//
//   1. "You have a draft journal entry last edited on <date time>. Do you want to
//      load it and continue writing?"  Yes → New Entry, which fills it back in.
//   2. No → "Do you want to remove this draft?"  Yes → removed, on this device and
//      the server. No → New Entry, as in 1.
//
// The ✕ and Escape close it for this screen only: the draft is still there, so the
// next Journal screen asks again. A click on the dimmed page does nothing, so a stray
// tap can't skip the question.
//
// Two copies can exist: the server's (read when the page loaded) and this browser's
// (a closed tab may never have reached the server). The newer one is the one asked
// about, and a newer browser copy is sent up so another device sees it too. That
// read happens after mount, because browser storage is unreadable during render.
// A one-off, so it lives beside the section rather than in src/components.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { Modal } from "@/components/modal";
import {
  journalDraftPreview,
  journalDraftStorageKey,
  pickNewerJournalDraft,
  type JournalDraft,
} from "@/lib/journal";
import {
  clearJournalDraft,
  readJournalDraft,
  removeJournalDraftFromServer,
  sendJournalDraftToServer,
} from "./journal-draft-store";
import { journalSectionHref } from "./journal-sections";

/** e.g. "Sat, Dec 27, 2026, 9:42 PM", in the reader's own locale and time zone. */
function editedAt(iso: string): string {
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return "an unknown time";
  return when.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function JournalDraftPrompt({
  userId,
  serverDraft,
}: {
  /** The signed-in reader, whose browser copy is read. */
  userId: number;
  /** The reader's draft as the server keeps it, if any. */
  serverDraft?: JournalDraft;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<JournalDraft | undefined>(undefined);
  const [step, setStep] = useState<"continue" | "remove">("continue");

  useEffect(() => {
    const localDraft = readJournalDraft(journalDraftStorageKey(userId));
    const newest = pickNewerJournalDraft(localDraft, serverDraft);
    if (newest && newest.savedAt !== serverDraft?.savedAt) sendJournalDraftToServer(newest);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage is unreadable during render; runs once per screen.
    setDraft(newest);
  }, [userId, serverDraft]);

  if (!draft) return null;

  function openDraft() {
    setDraft(undefined);
    router.push(journalSectionHref("new-entry"));
  }

  function removeDraft() {
    clearJournalDraft(journalDraftStorageKey(userId));
    removeJournalDraftFromServer();
    setDraft(undefined);
  }

  const preview = journalDraftPreview(draft);

  return step === "continue" ? (
    <Modal
      title="Continue your draft?"
      size="sm"
      closeOnOverlayClick={false}
      onClose={() => setDraft(undefined)}
      footer={
        <>
          <Button variant="secondary" onClick={() => setStep("remove")}>
            No
          </Button>
          <Button onClick={openDraft}>Yes, continue writing</Button>
        </>
      }
    >
      <p className="text-sm text-ink">
        You have a draft journal entry last edited on {editedAt(draft.savedAt)}. Do you want to load it and
        continue writing?
      </p>
      {preview !== "" && <p className="mt-3 truncate text-sm italic text-muted">“{preview}”</p>}
    </Modal>
  ) : (
    <Modal
      title="Remove this draft?"
      size="sm"
      closeOnOverlayClick={false}
      onClose={() => setDraft(undefined)}
      footer={
        <>
          <Button variant="secondary" onClick={openDraft}>
            No, open it
          </Button>
          <Button variant="danger" onClick={removeDraft}>
            Yes, remove it
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink">Do you want to remove this draft? This can&apos;t be undone.</p>
      {preview !== "" && <p className="mt-3 truncate text-sm italic text-muted">“{preview}”</p>}
    </Modal>
  );
}
