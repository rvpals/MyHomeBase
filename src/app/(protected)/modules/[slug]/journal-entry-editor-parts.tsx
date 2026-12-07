"use client";

// Pieces both Journal entry layouts draw — the desktop form
// (journal-entry-editor.tsx) and the phone form (journal-entry-editor-compact.tsx).
// Kept here so neither layout imports the other's internals.

import { useState } from "react";
import { Button } from "@/components/button";
import { EncryptionPrompt } from "@/components/encryption-prompt";
import { FullscreenStage } from "@/components/fullscreen-stage";
import { Modal } from "@/components/modal";
import {
  UNGROUPED_COMBO_LABEL,
  comboPickerNeedsGroupStep,
  describeTaxonomyCombo,
  groupTaxonomyCombos,
  searchTaxonomyCombos,
  type JournalTaxonomyCombo,
} from "@/lib/journal";
import { ComboGroupIconTile } from "./journal-shared";
import { INPUT_CLASS, type JournalEntryFormState } from "./use-journal-entry-form";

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

/**
 * The combo picker: a searchable list of saved combos, opened by the Categories
 * & Tags group's button.
 *
 * A `Modal` rather than a dropdown because a combo needs two lines to describe
 * (its name and what it holds) and the list wants a search box — which is why the
 * filtering rule is `searchTaxonomyCombos` in lib and not a `.includes` here: it
 * matches member names too, and the CLI applies the same rule.
 */
function ComboPicker({
  combos,
  onPick,
  onClose,
}: {
  combos: JournalTaxonomyCombo[];
  onPick: (combo: JournalTaxonomyCombo) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  // Two steps (migration 0197): groups first, then the open group's combos.
  // `undefined` = the group step; `null` = the Ungrouped bucket; a number = that group.
  const [openGroupId, setOpenGroupId] = useState<number | null | undefined>(undefined);

  const sections = groupTaxonomyCombos(combos);
  const usesGroups = comboPickerNeedsGroupStep(sections);
  const isSearching = query.trim() !== "";
  const openSection =
    openGroupId === undefined
      ? undefined
      : sections.find((section) => (section.group?.id ?? null) === openGroupId);

  // Typing searches every combo in every group; with no groups in play the
  // picker is the flat list it always was; otherwise the open group's combos.
  const listed = isSearching
    ? searchTaxonomyCombos(combos, query)
    : !usesGroups
      ? combos
      : openSection?.combos;

  return (
    <Modal
      title="Prefill Category/Tags Combo"
      description="Picking one replaces this entry's categories and tags with the combo's selection."
      onClose={onClose}
      size="sm"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <label className="block text-sm">
          <span className="sr-only">Search the combos</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, group, category or tag…"
            className={INPUT_CLASS}
            autoFocus
          />
        </label>

        {usesGroups && !isSearching && openSection && (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setOpenGroupId(undefined)}>
              ← Groups
            </Button>
            <ComboGroupIconTile group={openSection.group} className="h-6 w-6 text-xs" />
            <span className="truncate font-medium text-ink">
              {openSection.group?.name ?? UNGROUPED_COMBO_LABEL}
            </span>
          </div>
        )}

        {listed === undefined ? (
          // The group step. Three tiles a row on desktop, two below the 1024px
          // boundary; capped height so a long grid scrolls inside the dialog.
          <ul className="grid max-h-[50vh] grid-cols-3 gap-2 overflow-y-auto max-lg:grid-cols-2">
            {sections.map((section) => (
              <li key={section.group?.id ?? "ungrouped"}>
                <button
                  type="button"
                  onClick={() => setOpenGroupId(section.group?.id ?? null)}
                  className="flex h-full w-full flex-col items-center gap-2 rounded-lg border border-line p-3 text-center transition-colors hover:bg-brass-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
                >
                  <ComboGroupIconTile group={section.group} />
                  <span className="block w-full truncate text-sm font-medium text-ink">
                    {section.group?.name ?? UNGROUPED_COMBO_LABEL}
                  </span>
                  <span className="block text-xs text-muted">
                    {section.combos.length} {section.combos.length === 1 ? "combo" : "combos"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : listed.length === 0 ? (
          <p className="text-sm text-muted">
            {combos.length === 0 ? "No combos saved yet." : "No combo matches that."}
          </p>
        ) : (
          // Capped height so a long list scrolls inside the dialog rather than
          // pushing Cancel off a phone screen.
          <ul className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto">
            {listed.map((combo) => (
              <li key={combo.id}>
                <button
                  type="button"
                  onClick={() => onPick(combo)}
                  className="w-full rounded-lg border border-line p-3 text-left transition-colors hover:bg-brass-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
                >
                  <span className="block font-medium text-ink">{combo.name}</span>
                  {/* Search results span groups, so each says which it is in. */}
                  {isSearching && usesGroups && (
                    <span className="mt-0.5 block text-xs text-brass-dark">
                      {combo.group?.name ?? UNGROUPED_COMBO_LABEL}
                    </span>
                  )}
                  {combo.description !== "" && (
                    <span className="mt-0.5 block text-sm text-muted">{combo.description}</span>
                  )}
                  <span className="mt-1 block text-xs text-muted">
                    {describeTaxonomyCombo(combo)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/** How the Misc tab names an entry's `source`. */
export function sourceLabel(source: string): string {
  if (source === "") return "Written by hand";
  if (source === "ics") return "Calendar import (.ics)";
  if (source === "csv") return "CSV import";
  return source;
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
    onClose,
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
        <ComboPicker
          combos={taxonomyCombos}
          onPick={handlePickCombo}
          onClose={() => setIsComboPickerOpen(false)}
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
              <Button
                variant="danger"
                onClick={() => {
                  setIsConfirmingClose(false);
                  onClose();
                }}
              >
                Discard
              </Button>
            </>
          }
        >
          <p className="text-sm text-ink">Anything you attached or removed under Clips is already saved.</p>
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
