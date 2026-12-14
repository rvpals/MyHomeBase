// Every module route — `/modules/<slug>`, its sections, entries and saved
// places — renders inside this layout, whatever shell the module uses. That is
// why the module's Tags & Categories style (Admin → Display Settings) is applied
// here and not in `ModuleShell`: most modules still have their own shell.
//
// It reads the module's two chip styles and marks the subtree with them. The
// `.tx-chip` rules in globals.css draw each chip from its nearest marker; with no
// setting both are "classic" and those rules don't apply, so nothing changes.
//
// `display: contents` so the wrapper adds no box: nothing that lays out against
// its parent (the shell's flex column, sticky headers) can notice it. Dialogs are
// native `<dialog>`s inside this subtree, not portals, so they inherit it too.

import type { ReactNode } from "react";
import { getModuleBySlug } from "@/lib/modules";
import { getTaxonomyChipStyles } from "@/lib/taxonomy-chip-style";
import { deps } from "@/lib/wiring";

export default async function ModuleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  // An unknown slug is the page's job to 404; this layout only decorates.
  const appModule = getModuleBySlug(deps.moduleRepo, slug);
  if (!appModule) return <>{children}</>;

  const styles = getTaxonomyChipStyles(deps.moduleSettingsRepo, appModule.id);

  return (
    <div className="contents" data-chip-category={styles.category} data-chip-tag={styles.tag}>
      {children}
    </div>
  );
}
