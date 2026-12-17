// Prefill templates: named sets of field values a new video can start from — "Studio X
// VR series: Japanese, VR, captions, category Drama, tag Studio X" — so filing the
// twentieth video from a series is one pick rather than six fields.
//
// Same shape as the Document Library's (migration 0169): the fields are a JSON list on
// the row (`vid_prefill_templates.fields_json`), each `{ field, value }`. Its own copy
// rather than a shared one, because the fields differ — a video has a language, a VR
// flag and a captions flag, and no attachments.
//
// Pure apart from the use-cases at the bottom, which take the repository port. The
// schema and the apply rule have no Node imports, so the editor imports this leaf.

import { z } from "zod";
import { VIDEO_LANGUAGES, VIDEO_LANGUAGE_LABELS, VIDEO_PERSONAL_NOTE_MAX, type VideoLanguage } from "./schema";

// The personal rating and note joined on 2026-12-10 (Min). Stored in `fields_json` like
// the rest, so no migration: an older template simply doesn't name them.
export const VIDEO_PREFILL_FIELDS = [
  "description",
  "categories",
  "tags",
  "language",
  "isVr",
  "hasCaptions",
  "personalRating",
  "personalNote",
] as const;
export type VideoPrefillField = (typeof VIDEO_PREFILL_FIELDS)[number];

/** The values a template's personal rating may hold: 1–5 stars, as text like every field. */
export const VIDEO_PREFILL_RATINGS = ["1", "2", "3", "4", "5"] as const;

/** How each field is entered and shown on the Templates screen. */
export const VIDEO_PREFILL_FIELD_INFO: Record<
  VideoPrefillField,
  { label: string; kind: "multiline" | "list" | "language" | "yesno" | "rating"; hint: string }
> = {
  description: { label: "Description", kind: "multiline", hint: "Text that is the same for every video of this kind." },
  categories: { label: "Categories", kind: "list", hint: "What kind of video, comma-separated." },
  tags: { label: "Tags", kind: "list", hint: "What it is about, comma-separated." },
  language: { label: "Language", kind: "language", hint: "The language these videos are in." },
  isVr: { label: "VR video", kind: "yesno", hint: "Whether these are VR videos." },
  hasCaptions: { label: "Captions available", kind: "yesno", hint: "Whether these come with captions." },
  personalRating: { label: "Personal rating", kind: "rating", hint: "Stars to start from, when none are picked yet." },
  personalNote: { label: "Personal note", kind: "multiline", hint: "A note to start from, when the note is empty." },
};

export const videoPrefillFieldValueSchema = z.object({
  field: z.enum(VIDEO_PREFILL_FIELDS),
  value: z.string().default(""),
});
export type VideoPrefillFieldValue = z.output<typeof videoPrefillFieldValueSchema>;

export const saveVideoPrefillTemplateSchema = z.object({
  /** Omitted when creating; present when editing. */
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1, "Give the custom view a name.").max(100, "Keep the custom view name under 100 characters."),
  description: z.string().trim().max(500, "Keep the description under 500 characters.").default(""),
  isEnabled: z.boolean().default(true),
  fields: z
    .array(videoPrefillFieldValueSchema)
    .default([])
    // One row per field: two values for one field would have the second silently win.
    .superRefine((fields, ctx) => {
      const seen = new Set<string>();
      for (const [index, entry] of fields.entries()) {
        if (seen.has(entry.field)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "field"],
            message: `"${VIDEO_PREFILL_FIELD_INFO[entry.field].label}" is set twice — a template can only fill each field once.`,
          });
        }
        seen.add(entry.field);
        if (entry.field === "language" && !(VIDEO_LANGUAGES as readonly string[]).includes(entry.value)) {
          ctx.addIssue({ code: "custom", path: [index, "value"], message: "Pick a language from the list." });
        }
        if ((entry.field === "isVr" || entry.field === "hasCaptions") && !["yes", "no"].includes(entry.value)) {
          ctx.addIssue({ code: "custom", path: [index, "value"], message: "Use yes or no." });
        }
        if (entry.field === "personalRating" && !(VIDEO_PREFILL_RATINGS as readonly string[]).includes(entry.value)) {
          ctx.addIssue({ code: "custom", path: [index, "value"], message: "Pick 1 to 5 stars." });
        }
        if (entry.field === "personalNote" && entry.value.trim().length > VIDEO_PERSONAL_NOTE_MAX) {
          ctx.addIssue({
            code: "custom",
            path: [index, "value"],
            message: `A personal note is at most ${VIDEO_PERSONAL_NOTE_MAX} characters.`,
          });
        }
      }
    }),
});
export type SaveVideoPrefillTemplateInput = z.input<typeof saveVideoPrefillTemplateSchema>;
export type VideoPrefillTemplateWriteData = z.output<typeof saveVideoPrefillTemplateSchema>;

export interface VideoPrefillTemplate {
  id: number;
  name: string;
  description: string;
  isEnabled: boolean;
  fields: VideoPrefillFieldValue[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Reads a stored `fields_json` back, forgivingly: rotted JSON comes back empty and
 * re-editable rather than breaking the screen, and one bad entry is dropped alone.
 */
export function parseStoredVideoPrefillFields(json: string): VideoPrefillFieldValue[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const parsed: VideoPrefillFieldValue[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const result = videoPrefillFieldValueSchema.safeParse(item);
    if (!result.success || seen.has(result.data.field)) continue;
    seen.add(result.data.field);
    parsed.push(result.data);
  }
  return parsed;
}

/** `"A, b,,a"` -> `["A", "b"]`: trimmed, blanks and case-duplicates dropped. */
export function splitPrefillList(value: string): string[] {
  const names: string[] = [];
  for (const part of value.split(",")) {
    const trimmed = part.trim();
    if (trimmed === "" || names.some((existing) => existing.toLowerCase() === trimmed.toLowerCase())) continue;
    names.push(trimmed);
  }
  return names;
}

/** The New Video form's fields a template can fill. */
export interface VideoPrefillFormState {
  description: string;
  categories: string[];
  tags: string[];
  language: VideoLanguage;
  isVr: boolean;
  hasCaptions: boolean;
  /** 0 = no stars picked. */
  personalRating: number;
  personalNote: string;
}

/**
 * Applies a template to the form.
 *
 * Text and lists fill **only when blank**, the Document Library's rule: nothing a reader
 * has typed is replaced. The personal rating is treated the same way — it fills only
 * when no star is picked, since 0 is a real "blank". Language, VR and captions are **set**, because those always
 * hold a value — a "blank" Japanese is indistinguishable from a chosen one — and
 * picking a template is an explicit request for its values. Fields the template
 * does not hold are left alone.
 *
 * `startingCategories` is what the form opened with (JAV, 2026-12-14). Categories still
 * exactly that count as blank, so a template's categories replace them — a template
 * with no categories leaves them as they are.
 */
export function applyVideoPrefillTemplate(
  template: Pick<VideoPrefillTemplate, "fields">,
  current: VideoPrefillFormState,
  startingCategories: readonly string[] = [],
): VideoPrefillFormState {
  const next = { ...current, categories: [...current.categories], tags: [...current.tags] };
  const stillStarting =
    next.categories.length === startingCategories.length &&
    next.categories.every((name, index) => name.toLowerCase() === startingCategories[index].toLowerCase());
  for (const entry of template.fields) {
    switch (entry.field) {
      case "description":
        if (next.description.trim() === "" && entry.value.trim() !== "") next.description = entry.value;
        break;
      case "categories": {
        const fromTemplate = splitPrefillList(entry.value);
        if (stillStarting && fromTemplate.length > 0) next.categories = fromTemplate;
        break;
      }
      case "tags":
        if (next[entry.field].length === 0) next[entry.field] = splitPrefillList(entry.value);
        break;
      case "language":
        if ((VIDEO_LANGUAGES as readonly string[]).includes(entry.value)) next.language = entry.value as VideoLanguage;
        break;
      case "isVr":
      case "hasCaptions":
        if (entry.value === "yes" || entry.value === "no") next[entry.field] = entry.value === "yes";
        break;
      case "personalRating":
        if (next.personalRating === 0 && (VIDEO_PREFILL_RATINGS as readonly string[]).includes(entry.value)) {
          next.personalRating = Number(entry.value);
        }
        break;
      case "personalNote":
        if (next.personalNote.trim() === "" && entry.value.trim() !== "") next.personalNote = entry.value;
        break;
    }
  }
  return next;
}

/** One line per template for a list: "Language: Japanese · VR video: yes · Tags: A, B". */
export function describeVideoPrefillFields(fields: readonly VideoPrefillFieldValue[]): string {
  if (fields.length === 0) return "No fields yet.";
  return fields
    .map((entry) => {
      const label = VIDEO_PREFILL_FIELD_INFO[entry.field].label;
      const value =
        entry.field === "language" && (VIDEO_LANGUAGES as readonly string[]).includes(entry.value)
          ? VIDEO_LANGUAGE_LABELS[entry.value as VideoLanguage]
          : entry.value;
      return `${label}: ${value}`;
    })
    .join(" · ");
}
