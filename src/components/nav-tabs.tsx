"use client";

// Tier 1 of the horizontal shell: which module you're in, as a tab row.
//
// The full layout's `horizontal` navigation shape (design.md, "The full layout's
// two shapes"). Replaces the 260px tree column with one band across the top, so
// the page gets the whole window width. Home is the leading tab; the modules
// follow in registry order; the bell and avatar sit at the trailing edge.
//
// **Full layout only.** Compact never renders this — the bottom bar already owns
// the module list there, and a second module switcher at the opposite edge is the
// split the two-tier shell exists to remove. `TwoTierShell` decides.
//
// **The row measures itself.** Twelve modules do not fit one row at any realistic
// width, and how many do depends on the window *and* on how long the module names
// are — both of which an admin can change. So rather than a fixed count, the row
// measures its tabs once, derives an average tab width, and recomputes capacity on
// every resize. `splitTabs` in `src/lib/navigation` makes the actual decision; this
// component only supplies the measurement, which is what keeps the rule testable.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useDismissable } from "./use-dismissable";
import { getIconSlot } from "@/lib/icons";
import {
  arrangeModules,
  folderExpandKey,
  folderOfModule,
  splitTabs,
  type TreeFolder,
  type TreeModule,
  type TreeSection,
} from "@/lib/navigation";
import { navTextureVars, type ResolvedNavTexture } from "@/lib/nav-texture";
import { ModuleIcon } from "./module-icons";
import { NavLinkRow, NavRowPending } from "./nav-pending";
import { SlotIcon } from "./slot-icon";
import { TreeIcon } from "./tree-icons";
import type { CSSProperties, ReactNode } from "react";

// The same slot the tree's Home row draws, on purpose: the tree and this tab row
// are two shapes of one navigation, so a reader who has replaced Home's mark sees
// it in both. Going through the slot is also what keeps this tab from drawing
// nothing — `home.icon` is `"home"`, which is a MODULE icon name and not a tree
// concept, so a bare `<TreeIcon name="home">` here rendered an empty 16px box.
const HOME_SLOT = getIconSlot("chrome_tree_home")!;

/** Width reserved for Home, "More", and the utility cluster before tabs are placed. */
const CHROME_RESERVE_PX = 190;
/** Fallback tab width before the first measurement lands. */
const ASSUMED_TAB_WIDTH_PX = 132;

function TabLink({
  href,
  label,
  icon,
  slug,
  active,
  title,
  children,
}: {
  href: string;
  label?: string;
  icon?: string;
  slug?: string;
  active: boolean;
  title?: string;
  children?: ReactNode;
}) {
  return (
    <NavLinkRow
      href={href}
      title={title ?? label}
      active={active}
      // Same reason as `SectionStrip`'s chips: the anchor is `block w-full` by
      // default, which would stack the tabs instead of laying them in a row.
      wrapperClassName="!w-auto shrink-0"
      className={`flex h-full items-center gap-1.5 border-b-2 px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass ${
        active
          ? "border-brass bg-brass-soft font-medium text-brass-dark"
          : "border-transparent text-muted hover:text-ink"
      }`}
    >
      <NavRowPending id={href} className="h-4 w-4 shrink-0">
        {children ?? <ModuleIcon slug={slug} name={icon ?? "grid"} className="h-4 w-4 shrink-0" />}
      </NavRowPending>
      {label && <span className="truncate">{label}</span>}
    </NavLinkRow>
  );
}

/** One menu row for a module: the "More" menu and a folder's menu draw the same. */
function MenuModuleLink({ module, active, indent = false }: { module: TreeModule; active: boolean; indent?: boolean }) {
  return (
    <NavLinkRow
      href={module.href}
      title={module.hint ?? module.name}
      active={active}
      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${indent ? "pl-5" : ""} ${
        active ? "bg-brass-soft font-medium text-brass-dark" : "text-ink hover:bg-line/60"
      }`}
    >
      <NavRowPending id={module.href} className="h-4 w-4 shrink-0">
        <ModuleIcon slug={module.slug} name={module.icon} className="h-4 w-4 shrink-0" />
      </NavRowPending>
      <span className="truncate">{module.name}</span>
    </NavLinkRow>
  );
}

/** A folder's own icon: its slot, or the slot's default glyph if unregistered. */
function FolderIcon({ folder, className }: { folder: TreeFolder; className: string }) {
  const slot = getIconSlot(folder.iconSlot);
  return slot ? <SlotIcon slot={slot} className={className} /> : <TreeIcon name="album" className={className} />;
}

/**
 * A folder (Media Center) as one tab: a button, not a link — a folder has no page —
 * that opens a menu of its modules. Highlighted while any of them is the current one.
 */
function FolderTab({
  folder,
  modules,
  activeModuleSlug,
  activeHref,
}: {
  folder: TreeFolder;
  modules: TreeModule[];
  activeModuleSlug?: string;
  activeHref: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismissable(ref, open, () => setOpen(false), { touch: false });
  // Navigating closes it, as the "More" menu does.
  const [syncedHref, setSyncedHref] = useState(activeHref);
  if (syncedHref !== activeHref) {
    setSyncedHref(activeHref);
    setOpen(false);
  }
  const active = modules.some((module) => module.slug === activeModuleSlug);
  return (
    <div ref={ref} className="relative flex shrink-0 items-stretch">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={folder.hint ?? folder.label}
        className={`flex h-full items-center gap-1.5 border-b-2 px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass ${
          active ? "border-brass bg-brass-soft font-medium text-brass-dark" : "border-transparent text-muted hover:text-ink"
        }`}
      >
        <FolderIcon folder={folder} className="h-4 w-4 shrink-0" />
        <span className="truncate">{folder.label}</span>
        <span aria-hidden className="text-[0.65rem] opacity-70">
          &#9662;
        </span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute left-0 top-full z-30 min-w-[13rem] rounded-lg border border-line bg-paper-raised p-1 shadow-lg"
        >
          {modules.map((module) => (
            <MenuModuleLink key={module.slug} module={module} active={module.slug === activeModuleSlug} />
          ))}
        </div>
      )}
    </div>
  );
}

export interface NavTabsProps {
  /** Every module the reader can reach, in registry order. */
  modules: TreeModule[];
  /** Navigation folders (Media Center): each draws as one tab opening a menu. */
  folders?: TreeFolder[];
  /** The Home leaf, drawn as the leading tab. */
  home: TreeSection;
  /** The current path, for the active tab. */
  activeHref: string;
  /** The active module's slug, so it is never hidden in the overflow menu. */
  activeModuleSlug?: string;
  /** Administration, when the reader is an admin. Drawn after the modules. */
  adminModule?: TreeModule;
  /** The bell and the profile menu, at the trailing edge. */
  utility?: ReactNode;
  /** The navigation's optional background picture. */
  texture?: ResolvedNavTexture;
}

export function NavTabs({
  modules,
  folders,
  home,
  activeHref,
  activeModuleSlug,
  adminModule,
  utility,
  texture,
}: NavTabsProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const tabWidthRef = useRef(ASSUMED_TAB_WIDTH_PX);
  const [capacity, setCapacity] = useState(modules.length);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // One tab per top-level entry: a folder counts as a single tab when the row
  // decides what fits, keyed `folder:<id>` so `splitTabs` can match it.
  const tabbable = arrangeModules(adminModule ? [...modules, adminModule] : modules, folders).map((entry) =>
    entry.kind === "module"
      ? { slug: entry.module.slug, entry }
      : { slug: folderExpandKey(entry.folder.id), entry },
  );
  const activeFolder = folderOfModule(folders, activeModuleSlug);
  const activeTabSlug = activeFolder ? folderExpandKey(activeFolder.id) : activeModuleSlug;

  const measure = useCallback(() => {
    const row = rowRef.current;
    if (!row) return;
    // Measure a real tab when one is on screen, so a theme or font change is
    // picked up rather than baked in at build time.
    const sample = row.querySelector<HTMLElement>("[data-nav-tab]");
    if (sample && sample.offsetWidth > 0) tabWidthRef.current = sample.offsetWidth;
    const usable = row.clientWidth - CHROME_RESERVE_PX;
    setCapacity(Math.max(1, Math.floor(usable / tabWidthRef.current)));
  }, []);

  // `useLayoutEffect` for the first pass so the row never paints at full width
  // and then visibly collapses into its menu on the next frame.
  useLayoutEffect(measure, [measure, tabbable.length]);

  useEffect(() => {
    const row = rowRef.current;
    if (!row || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, [measure]);

  // Mouse only: touching the page to scroll must not close the menu.
  useDismissable(menuRef, menuOpen, () => setMenuOpen(false), { touch: false });

  // Navigating closes the menu — it would otherwise still be open behind the
  // new route's first paint. Adjusted during render rather than in an effect,
  // which is React's documented shape for "reset state when a value changes"
  // and closes the menu *before* that paint rather than one frame after it.
  const [syncedHref, setSyncedHref] = useState(activeHref);
  if (syncedHref !== activeHref) {
    setSyncedHref(activeHref);
    setMenuOpen(false);
  }

  const { visible, overflow } = splitTabs(tabbable, capacity, activeTabSlug);

  return (
    <nav
      aria-label="Modules"
      ref={rowRef}
      // `chrome-bar` carries the admin's bevel and border width, exactly as it
      // does for `AppHeader`. Geometry here, decoration there.
      //
      // **Not `sticky` itself.** The tab row and the section strip dock together
      // as one block, so the stickiness lives on the wrapper `TwoTierShell` puts
      // around both (`.shell-topnav`) — see design.md, "The full layout's two
      // shapes". Sticking this row on its own is what let the strip scroll out
      // from under it, leaving the current section unnamed on screen.
      className="chrome-bar flex items-stretch gap-0.5 border-line bg-paper-raised px-2"
      // Guarded exactly as `NavTree` guards it: `navTextureVars` takes a resolved
      // texture, not an optional one, so an unset picture means no vars at all.
      style={texture ? (navTextureVars(texture) as CSSProperties) : undefined}
    >
      {/* No `icon`/`slug`: the slot below is the only source of Home's mark, and
          passing them as well would read as a fallback `TabLink` never reaches. */}
      <TabLink href={home.href} title={home.label} active={activeHref === home.href}>
        <SlotIcon slot={HOME_SLOT} className="h-4 w-4 shrink-0" />
      </TabLink>

      {visible.map(({ slug, entry }) => (
        // `flex` rather than a bare span: an inline wrapper would not stretch to
        // the row's height and `offsetWidth` would measure the text run rather
        // than the tab, which is the number `measure` divides by.
        <span key={slug} data-nav-tab className="flex shrink-0">
          {entry.kind === "folder" ? (
            <FolderTab
              folder={entry.folder}
              modules={entry.modules}
              activeModuleSlug={activeModuleSlug}
              activeHref={activeHref}
            />
          ) : (
            <TabLink
              href={entry.module.href}
              label={entry.module.name}
              title={entry.module.hint ?? entry.module.name}
              slug={entry.module.slug}
              icon={entry.module.icon}
              active={entry.module.slug === activeModuleSlug}
            />
          )}
        </span>
      ))}

      {overflow.length > 0 && (
        <div ref={menuRef} className="relative flex shrink-0 items-stretch">
          <button
            type="button"
            onClick={() => setMenuOpen((value) => !value)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="flex items-center gap-1 border-b-2 border-transparent px-3 py-2 text-sm text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          >
            <span>More</span>
            <span aria-hidden className="text-[0.65rem] opacity-70">
              &#9662;
            </span>
          </button>

          {menuOpen && (
            // `z-30`: inside the shell's band, below `Modal`'s `z-50`.
            <div
              role="menu"
              className="absolute right-0 top-full z-30 min-w-[13rem] rounded-lg border border-line bg-paper-raised p-1 shadow-lg"
            >
              {overflow.map(({ slug, entry }) =>
                entry.kind === "module" ? (
                  <MenuModuleLink key={slug} module={entry.module} active={entry.module.slug === activeModuleSlug} />
                ) : (
                  // A folder in the overflow: its name as a label, its modules indented.
                  <div key={slug} role="group" aria-label={entry.folder.label}>
                    <span className="flex items-center gap-2 px-2 pb-0.5 pt-1.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">
                      <FolderIcon folder={entry.folder} className="h-3.5 w-3.5 shrink-0" />
                      {entry.folder.label}
                    </span>
                    {entry.modules.map((module) => (
                      <MenuModuleLink key={module.slug} module={module} active={module.slug === activeModuleSlug} indent />
                    ))}
                  </div>
                ),
              )}
            </div>
          )}
        </div>
      )}

      {utility && <div className="ml-auto flex shrink-0 items-center gap-1 pl-2">{utility}</div>}
    </nav>
  );
}
