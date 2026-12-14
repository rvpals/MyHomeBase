// Administration -> Display Settings -> Tags & Categories.
//
// A server component: it reads each offered module's two saved chip styles so the
// pickers start on the real values, and hands them to the client view. A module
// listed in TAXONOMY_CHIP_MODULES but missing from `sys_modules` is skipped.

import { getModuleBySlug } from "@/lib/modules";
import { TAXONOMY_CHIP_MODULES, getTaxonomyChipStyles } from "@/lib/taxonomy-chip-style";
import { deps } from "@/lib/wiring";
import { PAGE_CONTAINER } from "../../../page-container";
import { TaxonomyChipsView, type TaxonomyChipModuleRow } from "./view";

export default function TaxonomyChipsPage() {
  const rows: TaxonomyChipModuleRow[] = TAXONOMY_CHIP_MODULES.flatMap((entry) => {
    const appModule = getModuleBySlug(deps.moduleRepo, entry.slug);
    if (!appModule) return [];
    return [
      {
        slug: entry.slug,
        name: appModule.shortName,
        covers: entry.covers,
        saved: getTaxonomyChipStyles(deps.moduleSettingsRepo, appModule.id),
      },
    ];
  });

  return (
    <div className={PAGE_CONTAINER}>
      <p className="font-mono text-xs font-medium uppercase tracking-widest text-brass-dark">
        Display Settings
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-ink">Tags &amp; Categories</h1>
      <p className="mt-2 text-sm text-muted">
        How each module draws its category and tag chips. Categories and tags are chosen
        separately, and each module keeps its own choice. Classic is the look every screen
        had before this setting. This applies to everyone, not per person.
      </p>

      <TaxonomyChipsView rows={rows} />
    </div>
  );
}
