"use client";

// Pieces both Journal entry layouts draw — the desktop form
// (journal-entry-editor.tsx) and the phone form (journal-entry-editor-compact.tsx).
// Kept here so neither layout imports the other's internals.

import { Button } from "@/components/button";
import { EncryptionPrompt } from "@/components/encryption-prompt";
import { FullscreenStage } from "@/components/fullscreen-stage";
import { Modal } from "@/components/modal";
import { TaxonomyComboPicker } from "@/components/taxonomy-combo-picker";
import { journalComboGroupIconUrl } from "./journal-shared";
import { type JournalEntryFormState } from "./use-journal-entry-form";

// ---------------------------------------------------------------------------
// Glyphs for the New-mode header toggles. Inline stroked SVGs so they follow the
// theme's ink. Closed and open differ only in the shackle, so state never rides
// on colour alone. The key is deliberately not a third padlock: encrypting is
// irreversible and must not read as a stronger lock.

export function LockClosedIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

export function LockOpenIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 7.5-1.9" />
    </svg>
  );
}

export function KeyIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <circle cx="8" cy="8" r="4.5" />
      <path d="M11.2 11.2L20 20M17 17l-2 2M14 14l-2 2" />
    </svg>
  );
}

/** How the Misc tab names an entry's `source`. */
export function sourceLabel(source: string): string {
  if (source === "") return "Written by hand";
  if (source === "ics") return "Calendar import (.ics)";
  if (source === "csv") return "CSV import";
  return source;
}

/** A stored ISO timestamp as the writer's local date and time, e.g. "Dec 18, 3:42 PM". */
function draftTime(iso: string): string {
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return "";
  return when.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/**
 * The New Entry screen's draft line: that a draft is being kept in this browser (or
 * was just restored from it), with a small Delete Draft button. Renders nothing
 * while no draft is stored, and never on Edit, Clone or the merge dialog — those
 * pass no `draftKey`. A one-off, drawn by both layouts from here.
 */
export function JournalDraftLine({ editor }: { editor: JournalEntryFormState }) {
  const { draftKey, draftSavedAt, draftRestoredFrom, isBusy, setIsConfirmingDeleteDraft } = editor;
  if (!draftKey || draftSavedAt === undefined) return null;
  const message = draftRestoredFrom
    ? `Restored your unsaved draft from ${draftTime(draftRestoredFrom)}.`
    : `Draft saved in this browser at ${draftTime(draftSavedAt)}.`;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-paper-raised px-3 py-1.5 text-xs text-muted"
    >
      <span className="min-w-0 flex-1">{message}</span>
      <Button variant="secondary" size="sm" onClick={() => setIsConfirmingDeleteDraft(true)} disabled={isBusy}>
        Delete Draft
      </Button>
    </div>
  );
}

/**
 * The dialogs and the fullscreen stage that float over either layout: the combo
 * picker, the discard-changes confirm, the save-encrypted prompt and the
 * fullscreen content field. Bound to the same form state, so whichever layout is
 * showing, what they change is already in the form when they close.
 */
export function JournalEntryEditorOverlays({ editor }: { editor: JournalEntryFormState }) {
  const {
    taxonomyCombos,
    form,
    update,
    error,
    setError,
    isBusy,
    isComboPickerOpen,
    setIsComboPickerOpen,
    isEncryptPromptOpen,
    setIsEncryptPromptOpen,
    isConfirmingClose,
    setIsConfirmingClose,
    discardAndClose,
    isConfirmingDeleteDraft,
    setIsConfirmingDeleteDraft,
    deleteDraft,
    isHandwriting,
    isFullscreen,
    setIsFullscreen,
    handlePickCombo,
    handleSaveEncrypted,
    cursiveClass,
    contentTexture,
    contentTextureLayer,
    contentTextStyle,
    plainFullscreenSizeClass,
  } = editor;

  return (
    <>
      {isComboPickerOpen && (
        <TaxonomyComboPicker
          combos={taxonomyCombos}
          onPick={handlePickCombo}
          onClose={() => setIsComboPickerOpen(false)}
          groupIconUrl={journalComboGroupIconUrl}
          recordNoun="entry"
        />
      )}

      {isConfirmingClose && (
        <Modal
          title="Discard your changes?"
          description="You have changes that haven't been saved. Closing now throws them away."
          size="sm"
          onClose={() => setIsConfirmingClose(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setIsConfirmingClose(false)}>
                Keep editing
              </Button>
              <Button variant="danger" onClick={discardAndClose}>
                Discard
              </Button>
            </>
          }
        >
          <p className="text-sm text-ink">Anything you attached or removed under Clips is already saved.</p>
        </Modal>
      )}

      {isConfirmingDeleteDraft && (
        <Modal
          title="Delete this draft?"
          description="The form is cleared and the draft kept in this browser is removed. This can't be undone."
          size="sm"
          onClose={() => setIsConfirmingDeleteDraft(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setIsConfirmingDeleteDraft(false)}>
                Keep draft
              </Button>
              <Button variant="danger" onClick={deleteDraft}>
                Delete Draft
              </Button>
            </>
          }
        >
          <p className="text-sm text-ink">To keep writing instead, press Keep draft and Save when you&apos;re done.</p>
        </Modal>
      )}

      {/* The same dialog the entry page uses to encrypt an existing entry, so
          the warning and the confirm-password rule are identical in both places. */}
      {isEncryptPromptOpen && (
        <EncryptionPrompt
          asModal
          mode="encrypt"
          heading="Save this entry encrypted"
          actionLabel="Save encrypted"
          error={error}
          isBusy={isBusy}
          onSubmit={handleSaveEncrypted}
          onCancel={() => {
            setIsEncryptPromptOpen(false);
            setError(undefined);
          }}
        />
      )}

      {/* Mounted only while fullscreen (FullscreenStage requests it on mount and
          reports every exit through `onExit`). Bound to the same state, so what
          is typed here is already in the form when the stage closes. */}
      {isFullscreen && (
        <FullscreenStage onExit={() => setIsFullscreen(false)} label="Journal entry content">
          {/* `bg-paper-raised` in both modes: the stage is black but `--ink`
              follows the theme, so a light theme's ink on black would vanish. */}
          <div
            className={`relative h-full w-full max-w-4xl overflow-hidden rounded-lg bg-paper-raised p-8 ${
              !contentTexture && isHandwriting ? "paper-texture" : ""
            }`}
          >
            {contentTextureLayer("rounded-lg")}
            <textarea
              value={form.content}
              onChange={(event) => update("content", event.target.value)}
              placeholder="What happened today…"
              autoFocus
              aria-label="Content"
              style={contentTextStyle}
              className={`relative h-full w-full resize-none border-0 bg-transparent p-4 text-ink focus-visible:outline-none ${
                isHandwriting ? cursiveClass : plainFullscreenSizeClass
              }`}
            />
          </div>
        </FullscreenStage>
      )}
    </>
  );
}
