import { z } from "zod";
import { saveModuleSettingsPartial, type ModuleSettingsRepository } from "@/lib/module-settings";

// How a module draws its category and tag chips (Admin → Display Settings → Tags &
// Categories). Two independent picks per module, stored as two `sys_module_settings`
// rows, so no migration: a module with no row draws Classic, which is exactly what
// every screen drew before this setting existed.
//
// The ids are persisted. Rename one and every module that picked it silently falls
// back to Classic (`resolveTaxonomyChipStyles` treats an unknown value as missing).

/** Every style, in the order the picker offers them. Classic first: it is the default. */
export const TAXONOMY_CHIP_STYLES = ["classic", "tinted", "stamp", "quiet", "icon"] as const;

export type TaxonomyChipStyle = (typeof TAXONOMY_CHIP_STYLES)[number];

export const DEFAULT_TAXONOMY_CHIP_STYLE: TaxonomyChipStyle = "classic";

export const TAXONOMY_CHIP_STYLE_INFO: Record<TaxonomyChipStyle, { label: string; description: string }> = {
  classic: {
    label: "Classic",
    description: "The look each screen had before this setting: no change.",
  },
  tinted: {
    label: "Tinted / hollow",
    description: "Categories are soft blocks in their tint colour; tags are outlined pills with a #.",
  },
  stamp: {
    label: "Ledger stamp",
    description: "Categories are small mono capitals with a colour bar; tags are soft filled pills.",
  },
  quiet: {
    label: "Quiet",
    description: "No boxes: an icon or dot in a tinted disc for categories, plain #text for tags.",
  },
  icon: {
    label: "Icon-first",
    description: "A big icon tile with a small label; a monogram when there is no icon.",
  },
};

/** The two `sys_module_settings` keys. Persisted — never rename. */
export const TAXONOMY_CHIP_SETTING_KEYS = {
  category: "taxonomy_chip_category_style",
  tag: "taxonomy_chip_tag_style",
} as const;

/**
 * The modules the setting is offered for, with what in each one follows it today.
 *
 * Phase 1 is the screens that draw through the shared chip components (TaxonomyChip,
 * TaxonomyChipRow, TokenPicker, FilterTile). A module whose list screens still draw
 * their own chips is listed only once those move — offering a setting that changes
 * nothing visible would read as a bug.
 */
export const TAXONOMY_CHIP_MODULES = [
  { slug: "journal", covers: "Entry lists, calendar, Top Tags / Categories, entry forms, saved-place filters" },
  { slug: "documents", covers: "Document lists, tree, keywords, recycle bin, editor and templates" },
  { slug: "video-library", covers: "Video lists, cards, tree, entries, editor, shorts and templates" },
  { slug: "clips", covers: "The clip editor's category and tag fields only, for now" },
] as const;

export type TaxonomyChipModuleSlug = (typeof TAXONOMY_CHIP_MODULES)[number]["slug"];

export interface TaxonomyChipStyles {
  category: TaxonomyChipStyle;
  tag: TaxonomyChipStyle;
}

const styleSchema = z.enum(TAXONOMY_CHIP_STYLES);

export const taxonomyChipStylesSchema = z.object({
  category: styleSchema,
  tag: styleSchema,
});

function parseStyle(value: string | undefined): TaxonomyChipStyle {
  const parsed = styleSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_TAXONOMY_CHIP_STYLE;
}

/**
 * A module's two styles from its settings rows. Missing or unrecognised values are
 * Classic, so a hand-edited or stale row can never break a screen.
 */
export function resolveTaxonomyChipStyles(
  settings: readonly { key: string; value: string }[],
): TaxonomyChipStyles {
  const valueOf = (key: string) => settings.find((setting) => setting.key === key)?.value;
  return {
    category: parseStyle(valueOf(TAXONOMY_CHIP_SETTING_KEYS.category)),
    tag: parseStyle(valueOf(TAXONOMY_CHIP_SETTING_KEYS.tag)),
  };
}

/** Read one module's styles. */
export function getTaxonomyChipStyles(
  repo: ModuleSettingsRepository,
  moduleId: number,
): TaxonomyChipStyles {
  return resolveTaxonomyChipStyles(repo.listByModuleId(moduleId));
}

/**
 * Save one module's styles. Partial save: the module's other settings are untouched.
 * Throws (zod) on an unknown style id.
 */
export function saveTaxonomyChipStyles(
  repo: ModuleSettingsRepository,
  moduleId: number,
  input: TaxonomyChipStyles,
): TaxonomyChipStyles {
  const styles = taxonomyChipStylesSchema.parse(input);
  saveModuleSettingsPartial(repo, moduleId, [
    {
      key: TAXONOMY_CHIP_SETTING_KEYS.category,
      value: styles.category,
      description: "How this module draws category chips (Admin → Display Settings → Tags & Categories).",
    },
    {
      key: TAXONOMY_CHIP_SETTING_KEYS.tag,
      value: styles.tag,
      description: "How this module draws tag chips (Admin → Display Settings → Tags & Categories).",
    },
  ]);
  return getTaxonomyChipStyles(repo, moduleId);
}
