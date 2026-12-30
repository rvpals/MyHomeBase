"use client";

// Video Library → Intake with metadata: the screen's queue and choices (Min, 2026-12-28),
// in this browser's local storage under its OWN key, so it never touches the Intake's
// queue. Kept across visits so the input folder doesn't have to be browsed for each time.
// (An `outputPath` left from before 2026-12-29 is ignored: there is no output folder now.)
// Never the database: it is a to-do list; the run itself lives on the server.
//
// Route-local. The rules for adding (`addToIntakeMetadataQueue`) are lib's.

import { useSyncExternalStore } from "react";
import { DEFAULT_NEW_VIDEO_CATEGORY } from "@/lib/video-library/library-layout";
import type { IntakeMetadataItem } from "@/lib/video-intake-metadata/items";

const STORAGE_KEY = "myhomebase:video-intake-metadata";
const CHANGE_EVENT = "myhomebase:video-intake-metadata-change";

export interface IntakeMetadataScreenState {
  inputPath: string;
  items: IntakeMetadataItem[];
  /** The queue-wide category pick; the first is the library folder. */
  categories: string[];
  /** The queue-wide Autopilot tags (2026-12-29), added to each video's parsed tags. */
  tags: string[];
  cleanUpInput: boolean;
  downloadScreenshots: boolean;
}

export function emptyIntakeMetadataState(): IntakeMetadataScreenState {
  return {
    inputPath: "",
    items: [],
    categories: [DEFAULT_NEW_VIDEO_CATEGORY],
    tags: [],
    cleanUpInput: true,
    downloadScreenshots: true,
  };
}

const SERVER_SNAPSHOT = emptyIntakeMetadataState();

/** Whatever was stored, made safe: anything unreadable falls back to the default. */
function parse(raw: string | null): IntakeMetadataScreenState {
  const state = emptyIntakeMetadataState();
  if (!raw) return state;
  try {
    const value = JSON.parse(raw) as Partial<IntakeMetadataScreenState>;
    if (typeof value.inputPath === "string") state.inputPath = value.inputPath;
    if (Array.isArray(value.items)) {
      state.items = value.items.filter(
        (item): item is IntakeMetadataItem =>
          !!item && (item.kind === "file" || item.kind === "folder") && typeof item.name === "string" && item.name !== "",
      );
    }
    if (Array.isArray(value.categories)) state.categories = value.categories.filter((name) => typeof name === "string");
    if (Array.isArray(value.tags)) state.tags = value.tags.filter((name) => typeof name === "string");
    if (typeof value.cleanUpInput === "boolean") state.cleanUpInput = value.cleanUpInput;
    if (typeof value.downloadScreenshots === "boolean") state.downloadScreenshots = value.downloadScreenshots;
  } catch {
    // A hand-edited or old value: start afresh.
  }
  return state;
}

let cached: { raw: string | null; state: IntakeMetadataScreenState } | undefined;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): IntakeMetadataScreenState {
  const raw = readRaw();
  if (cached && cached.raw === raw) return cached.state;
  cached = { raw, state: parse(raw) };
  return cached.state;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

/** Applies a change and tells every reader. A refused save (storage full or blocked) keeps the old state. */
export function updateIntakeMetadataState(
  change: (state: IntakeMetadataScreenState) => IntakeMetadataScreenState,
): IntakeMetadataScreenState {
  const next = change(getSnapshot());
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return getSnapshot();
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return next;
}

export function useIntakeMetadataState(): IntakeMetadataScreenState {
  return useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
}
