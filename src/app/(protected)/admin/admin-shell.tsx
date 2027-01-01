"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import type { ModuleMenuGroup, ModuleMenuItem } from "@/components/module-menu-fan";
import type { ModuleTabRoute } from "@/components/module-tab-bar";
import { OneScreenFrame } from "@/components/one-screen-frame";
import type { DashboardTextureItem } from "@/lib/dashboard-texture";
import type { ModuleSetting } from "@/lib/module-settings";
import type { ModuleTextureSource } from "@/lib/module-texture";
import type { Module } from "@/lib/modules";
import {
  DEFAULT_COLOR_THEME_ID,
  DEFAULT_ICON_SET_ID,
  parseBorderWidth,
  resolveBorderWidths,
  resolveChromeStyle,
  resolveScriptFont,
  SCRIPT_FONT_SETTING_KEYS,
  type BorderWidths,
  type ChromeStyle,
  type ScriptFontId,
  type Setting,
} from "@/lib/settings";
import { resetAdminSettingsAction, saveAdminSettingsAction } from "./actions";

/** The hero's hint dot. Administration has no `sys_modules` row to carry one. */
const ADMIN_DESCRIPTION =
  "Set up the application for everyone: users, modules, how it looks, the shared lists, and the system's own logs and jobs. The menu lists every screen; the overview tab shows each one's status.";

export interface ModuleDraft {
  id: number;
  slug: string;
  shortName: string;
  longName: string;
  description?: string;
  isVisible: boolean;
  /**
   * Read-only here, for the same reason as `hasCarouselImage`: the icon picker
   * writes on pick, so this is the value to show on first render, not a field
   * this form saves. `updateModuleField` must not be pointed at it — that would
   * mark the page dirty for a change already persisted.
   */
  icon: string;
  /**
   * Read-only here. The carousel image is saved the moment it's picked rather
   * than through this form's Save button, so it isn't an editable draft field —
   * it's carried only so the control can show the current state on first render.
   */
  hasCarouselImage: boolean;
  /**
   * Read-only here as well, and for the same reason as the two above: the icon
   * upload saves on pick. Carried so the control can show whether a module is
   * on uploaded artwork rather than on one of the seventeen glyphs, and which
   * kind of upload it is — a raster can't follow the theme colour, which the
   * control says before a reader wonders why.
   */
  hasCustomIcon: boolean;
  customIconKind?: "svg" | "image";
  /**
   * Read-only here too, and the cache-buster for *both* uploads: the serving
   * routes send `immutable`, so each control needs a `?v=` that changes with the
   * bytes rather than a counter local to itself.
   */
  updatedAt?: string;
}

/**
 * One module's background-texture choice, for Module Configuration's picker
 * (migration 0117).
 *
 * Not a draft like the fields above: this control writes on pick rather than
 * through the page's Save button, so it rides on the context purely to reach the
 * client page — there is nothing here to dirty or reset.
 */
export interface ModuleTextureChoice {
  source: ModuleTextureSource;
  textureId?: number;
  hasOwnImage: boolean;
}

export interface ModuleSettingDraft {
  key: string;
  value: string;
  description?: string;
}

interface AdminContextValue {
  modules: ModuleDraft[];
  applicationName: string;
  colorThemeId: string;
  iconSetId: string;
  /** The chrome bevel draft — commits with the shell's Save button. */
  chromeStyle: ChromeStyle;
  /** The Daily Quote's script face draft — commits with the shell's Save button. */
  dailyQuoteFont: ScriptFontId;
  /** The Journal handwriting sheet's script face draft — same Save button. */
  journalHandwritingFont: ScriptFontId;
  /** The three border-weight drafts — commit with the shell's Save button. */
  borderWidths: BorderWidths;
  moduleSettings: Record<string, ModuleSettingDraft[]>;
  /** The app texture library, for the per-module background picker. */
  textureLibrary: DashboardTextureItem[];
  /** Each module's current background choice, keyed by slug. */
  moduleTextureChoices: Record<string, ModuleTextureChoice>;
  isDirty: boolean;
  isSaving: boolean;
  updateModuleField: (slug: string, field: keyof ModuleDraft, value: string | boolean) => void;
  moveModule: (slug: string, direction: "up" | "down") => void;
  setApplicationName: (value: string) => void;
  setColorThemeId: (id: string) => void;
  setIconSetId: (id: string) => void;
  setChromeStyle: (id: ChromeStyle) => void;
  setDailyQuoteFont: (id: ScriptFontId) => void;
  setJournalHandwritingFont: (id: ScriptFontId) => void;
  setBorderWidth: (axis: keyof BorderWidths, value: number) => void;
  addModuleSetting: (slug: string) => void;
  updateModuleSetting: (
    slug: string,
    index: number,
    field: keyof ModuleSettingDraft,
    value: string,
  ) => void;
  removeModuleSetting: (slug: string, index: number) => void;
  save: () => Promise<void>;
  reset: () => Promise<void>;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdminSettings(): AdminContextValue {
  const context = useContext(AdminContext);
  if (!context) {
    throw new Error("useAdminSettings must be used within the administration section");
  }
  return context;
}

function toDraft(module: Module): ModuleDraft {
  return {
    id: module.id,
    slug: module.slug,
    shortName: module.shortName,
    longName: module.longName,
    description: module.description,
    isVisible: module.isVisible,
    icon: module.icon,
    hasCarouselImage: module.hasCarouselImage,
    hasCustomIcon: module.hasCustomIcon,
    customIconKind: module.customIconKind,
    updatedAt: module.updatedAt,
  };
}

function toSettingDraft(setting: ModuleSetting): ModuleSettingDraft {
  return { key: setting.key, value: setting.value, description: setting.description };
}

function groupSettingsBySlug(
  modules: Module[],
  settings: ModuleSetting[],
): Record<string, ModuleSettingDraft[]> {
  const grouped: Record<string, ModuleSettingDraft[]> = {};
  for (const appModule of modules) {
    grouped[appModule.slug] = settings
      .filter((setting) => setting.moduleId === appModule.id)
      .map(toSettingDraft);
  }
  return grouped;
}

export function AdminShell({
  children,
  initialModules,
  initialSettings,
  initialModuleSettings,
  textureLibrary,
  moduleTextureChoices,
  menuItems,
  menuGroups,
  tabRoutes,
  heroSummary,
  currentUser,
  utilityActions,
  logoutAction,
  viewportPinned,
}: {
  children: ReactNode;
  initialModules: Module[];
  initialSettings: Setting[];
  initialModuleSettings: ModuleSetting[];
  /**
   * The texture library and each module's choice, loaded by the layout for the
   * same reason `railLinks` is — this is a client component.
   */
  textureLibrary: DashboardTextureItem[];
  moduleTextureChoices: Record<string, ModuleTextureChoice>;
  /**
   * The one-screen menu (`adminNav` through `splitMenuNodes`) and every route a tab
   * can stand for, built by the layout: plain data, so this client component needs
   * no server reads.
   */
  menuItems: ModuleMenuItem[];
  menuGroups: ModuleMenuGroup[];
  tabRoutes: ModuleTabRoute[];
  /** The hero's at-a-glance line, worded by `describeAdminGlance`. */
  heroSummary: string;
  /**
   * The floating cluster's whole-app actions: the message bell. A slot because its
   * host is a server component that reads the unread count.
   */
  utilityActions?: ReactNode;
  currentUser: { id: number; fullName: string; avatarMimeType?: string; updatedAt?: string };
  logoutAction: () => Promise<void>;
  viewportPinned: boolean;
}) {
  const router = useRouter();
  // The drafts below live in the admin layout, which stays mounted while the reader
  // moves between tabs: an unsaved change survives a tab switch, and the hero's Save
  // commits every screen's draft at once.
  const [modules, setModules] = useState<ModuleDraft[]>(() => initialModules.map(toDraft));
  const [applicationName, setApplicationNameState] = useState(
    () => initialSettings.find((setting) => setting.key === "application_name")?.value ?? "",
  );
  const [colorThemeId, setColorThemeIdState] = useState(
    () => initialSettings.find((setting) => setting.key === "color_theme")?.value ?? DEFAULT_COLOR_THEME_ID,
  );
  const [iconSetId, setIconSetIdState] = useState(
    () => initialSettings.find((setting) => setting.key === "icon_set")?.value ?? DEFAULT_ICON_SET_ID,
  );
  // Resolved rather than cast: the stored value reaches the draft as a plain
  // string, and a garbled row must land on the default instead of putting an id
  // no CSS rule matches into the picker and then saving it back.
  const [chromeStyle, setChromeStyleState] = useState<ChromeStyle>(() =>
    resolveChromeStyle(
      initialSettings.find((setting) => setting.key === "chrome_style")?.value,
    ),
  );
  // Resolved rather than cast, for the same reason as `chromeStyle` above: a
  // row naming a face that is no longer in the catalogue must land on Great
  // Vibes rather than putting an unselectable id into the picker and saving it
  // straight back.
  const [dailyQuoteFont, setDailyQuoteFontState] = useState<ScriptFontId>(() =>
    resolveScriptFont(
      initialSettings.find((setting) => setting.key === SCRIPT_FONT_SETTING_KEYS.dailyQuote)
        ?.value,
    ),
  );
  const [journalHandwritingFont, setJournalHandwritingFontState] = useState<ScriptFontId>(() =>
    resolveScriptFont(
      initialSettings.find(
        (setting) => setting.key === SCRIPT_FONT_SETTING_KEYS.journalHandwriting,
      )?.value,
    ),
  );
  const [borderWidths, setBorderWidthsState] = useState<BorderWidths>(() =>
    resolveBorderWidths(
      initialSettings.find((setting) => setting.key === "border_widths")?.value,
    ),
  );
  const [moduleSettings, setModuleSettings] = useState<Record<string, ModuleSettingDraft[]>>(() =>
    groupSettingsBySlug(initialModules, initialModuleSettings),
  );
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  function updateModuleField(slug: string, field: keyof ModuleDraft, value: string | boolean) {
    setModules((current) =>
      current.map((module) => (module.slug === slug ? { ...module, [field]: value } : module)),
    );
    setIsDirty(true);
  }

  function moveModule(slug: string, direction: "up" | "down") {
    setModules((current) => {
      const index = current.findIndex((module) => module.slug === slug);
      const swapWith = direction === "up" ? index - 1 : index + 1;
      if (index === -1 || swapWith < 0 || swapWith >= current.length) return current;
      const next = [...current];
      [next[index], next[swapWith]] = [next[swapWith], next[index]];
      return next;
    });
    setIsDirty(true);
  }

  function setApplicationName(value: string) {
    setApplicationNameState(value);
    setIsDirty(true);
  }

  function setColorThemeId(id: string) {
    setColorThemeIdState(id);
    setIsDirty(true);
  }

  function setIconSetId(id: string) {
    setIconSetIdState(id);
    setIsDirty(true);
  }

  function setChromeStyle(id: ChromeStyle) {
    setChromeStyleState(id);
    setIsDirty(true);
  }

  function setDailyQuoteFont(id: ScriptFontId) {
    setDailyQuoteFontState(id);
    setIsDirty(true);
  }

  function setJournalHandwritingFont(id: ScriptFontId) {
    setJournalHandwritingFontState(id);
    setIsDirty(true);
  }

  // Clamped here as well as on save: the input is `type="number"`, and a browser
  // will happily hand over 40 from the keyboard even with `max` set.
  function setBorderWidth(axis: keyof BorderWidths, value: number) {
    setBorderWidthsState((current) => ({ ...current, [axis]: parseBorderWidth(value) }));
    setIsDirty(true);
  }

  function addModuleSetting(slug: string) {
    setModuleSettings((current) => ({
      ...current,
      [slug]: [...(current[slug] ?? []), { key: "", value: "" }],
    }));
    setIsDirty(true);
  }

  function updateModuleSetting(
    slug: string,
    index: number,
    field: keyof ModuleSettingDraft,
    value: string,
  ) {
    setModuleSettings((current) => ({
      ...current,
      [slug]: (current[slug] ?? []).map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, [field]: value } : entry,
      ),
    }));
    setIsDirty(true);
  }

  function removeModuleSetting(slug: string, index: number) {
    setModuleSettings((current) => ({
      ...current,
      [slug]: (current[slug] ?? []).filter((_, entryIndex) => entryIndex !== index),
    }));
    setIsDirty(true);
  }

  async function save() {
    setIsSaving(true);
    try {
      const moduleSettingsPayload = modules.map((module) => ({
        moduleId: module.id,
        entries: (moduleSettings[module.slug] ?? []).filter(
          (entry) => entry.key.trim() !== "" && entry.value.trim() !== "",
        ),
      }));
      await saveAdminSettingsAction({
        modules,
        applicationName,
        colorThemeId,
        iconSetId,
        chromeStyle,
        dailyQuoteFont,
        journalHandwritingFont,
        borderWidths,
        moduleSettings: moduleSettingsPayload,
      });
      setIsDirty(false);
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  async function reset() {
    const confirmed = window.confirm(
      "Reset all administration settings to their default seeded values? This cannot be undone.",
    );
    if (!confirmed) return;

    setIsSaving(true);
    try {
      const result = await resetAdminSettingsAction();
      setModules(result.modules.map(toDraft));
      setApplicationNameState(
        result.settings.find((setting) => setting.key === "application_name")?.value ?? "",
      );
      setColorThemeIdState(
        result.settings.find((setting) => setting.key === "color_theme")?.value ??
          DEFAULT_COLOR_THEME_ID,
      );
      setIconSetIdState(
        result.settings.find((setting) => setting.key === "icon_set")?.value ?? DEFAULT_ICON_SET_ID,
      );
      setChromeStyleState(
        resolveChromeStyle(
          result.settings.find((setting) => setting.key === "chrome_style")?.value,
        ),
      );
      setDailyQuoteFontState(
        resolveScriptFont(
          result.settings.find((setting) => setting.key === SCRIPT_FONT_SETTING_KEYS.dailyQuote)
            ?.value,
        ),
      );
      setJournalHandwritingFontState(
        resolveScriptFont(
          result.settings.find(
            (setting) => setting.key === SCRIPT_FONT_SETTING_KEYS.journalHandwriting,
          )?.value,
        ),
      );
      setBorderWidthsState(
        resolveBorderWidths(
          result.settings.find((setting) => setting.key === "border_widths")?.value,
        ),
      );
      // Module settings are left alone by design (no seeded default to revert
      // to) — just re-key the draft against any new module ids from the reset.
      setModuleSettings((current) => {
        const bySlug: Record<string, ModuleSettingDraft[]> = {};
        for (const appModule of result.modules) {
          bySlug[appModule.slug] = current[appModule.slug] ?? [];
        }
        return bySlug;
      });
      setIsDirty(false);
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <AdminContext.Provider
      value={{
        modules,
        applicationName,
        colorThemeId,
        iconSetId,
        chromeStyle,
        dailyQuoteFont,
        journalHandwritingFont,
        borderWidths,
        moduleSettings,
        textureLibrary,
        moduleTextureChoices,
        isDirty,
        isSaving,
        updateModuleField,
        moveModule,
        setApplicationName,
        setColorThemeId,
        setIconSetId,
        setChromeStyle,
        setDailyQuoteFont,
        setJournalHandwritingFont,
        setBorderWidth,
        addModuleSetting,
        updateModuleSetting,
        removeModuleSetting,
        save,
        reset,
      }}
    >
      <OneScreenFrame
        // Administration isn't a module: no `sys_modules` row, no admin-editable
        // name. So, as for the one-screen home, these are constants. `shield` is
        // the glyph System Messages and the tree's Administration heading use.
        module={{ slug: "admin", name: "Administration", icon: "shield", description: ADMIN_DESCRIPTION }}
        iconNamespace="admin"
        homeHref="/"
        rootPath="/admin"
        menuItems={menuItems}
        menuGroups={menuGroups}
        // Four groups are too many for side-by-side columns on a phone
        // (docs/mockups/admin-one-screen-menu.html): one list, one group open.
        menuCompactLayout="accordion"
        tabRoutes={tabRoutes}
        currentUser={currentUser}
        // Always true: the layout redirects a non-admin before this renders.
        showAdmin
        logoutAction={logoutAction}
        viewportPinned={viewportPinned}
        utilityActions={utilityActions}
        heroSummary={heroSummary}
        // Save commits the drafts of the screens that use them (Application,
        // Modules, Icons, Themes, Border Weight, Chrome Style, Script Fonts); on
        // every other tab it simply stays disabled. Reset to Default lives on
        // Configuration → Application. Replaced a `fixed` Save/Reset bar.
        heroPrimaryAction={
          <Button
            variant="primary"
            size="sm"
            onClick={save}
            disabled={isSaving || !isDirty}
            title={isDirty ? "Save the changed settings" : "Nothing to save"}
            ariaLabel="Save settings"
          >
            <span aria-hidden>{isSaving ? "…" : "✓"}</span>
            <span className="max-lg:hidden">{isSaving ? "Saving…" : "Save settings"}</span>
          </Button>
        }
      >
        {children}
      </OneScreenFrame>
    </AdminContext.Provider>
  );
}
