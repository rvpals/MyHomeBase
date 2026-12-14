"use server";

import { revalidatePath } from "next/cache";
import { getModuleBySlug } from "@/lib/modules";
import {
  TAXONOMY_CHIP_MODULES,
  saveTaxonomyChipStyles,
  type TaxonomyChipStyles,
} from "@/lib/taxonomy-chip-style";
import { deps } from "@/lib/wiring";
// The `/admin` layout redirects a non-admin, which covers the screen but not this
// endpoint: a server action is reachable by anyone who can post to it.
import { requireAdmin } from "../../../require-access";

export interface SaveTaxonomyChipStylesResult {
  ok: boolean;
  styles?: TaxonomyChipStyles;
  error?: string;
}

/**
 * Saves one module's category and tag chip styles. The style ids are validated
 * by the lib (zod); the slug is checked against the modules the screen offers,
 * so a forged post can't write chip rows onto an unrelated module.
 */
export async function saveTaxonomyChipStylesAction(
  slug: string,
  styles: TaxonomyChipStyles,
): Promise<SaveTaxonomyChipStylesResult> {
  await requireAdmin();
  try {
    if (!TAXONOMY_CHIP_MODULES.some((entry) => entry.slug === slug)) {
      return { ok: false, error: `"${slug}" has no tag & category style setting.` };
    }
    const appModule = getModuleBySlug(deps.moduleRepo, slug);
    if (!appModule) return { ok: false, error: `Module "${slug}" was not found.` };

    const saved = saveTaxonomyChipStyles(deps.moduleSettingsRepo, appModule.id, styles);
    // "layout": the module routes this changes are not this form's route, and the
    // style is read by `modules/[slug]/layout.tsx`.
    revalidatePath("/", "layout");
    return { ok: true, styles: saved };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to save the chip styles.",
    };
  }
}
