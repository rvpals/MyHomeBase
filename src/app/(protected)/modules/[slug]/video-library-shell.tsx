// The Video Library on the ONE-SCREEN shell (new_module_ui.md), converted 2026-12-24.
//
// One screen: the module name with the spin-out menu beside it, the description, and
// every section opening as a closable tab. No navigation tree and no compact bottom
// bar for this module. The `SECTION_BUILDERS` entry in `module-sections.ts` stays,
// because the tree on OTHER modules still lists these sections.
//
// The first module with groups on this shell: Watch and Manage are heading nodes (no
// href), and the menu draws each as a column under its heading. `main` sits in Watch
// but is the pinned tab, so the menu leaves it out. Any section a group forgets still
// shows, ungrouped, rather than vanishing.
//
// The editor routes open as tabs too, and close back to the tab that opened them.

import type { ReactNode } from "react";
import type { SectionNode } from "@/components/section-panel";
import { OneScreenShell, type OneScreenEditorRoute } from "../../one-screen-shell";
import {
  VIDEO_LIBRARY_EDITOR_INFO,
  VIDEO_LIBRARY_GROUPS,
  VIDEO_LIBRARY_ICON_NAMESPACE,
  VIDEO_LIBRARY_SECTIONS,
  VIDEO_LIBRARY_SECTION_ICONS,
  VIDEO_LIBRARY_SECTION_INFO,
  videoLibrarySectionHref,
  type VideoLibrarySection,
} from "./video-library-sections";

const VIDEO_LIBRARY_MODULE_SLUG = "video-library";

/**
 * The editor's tabs. `edit` is keyed by `?edit=<id>`, so two videos can be open at
 * once. `new` is one tab whatever it files (`?file=`, `?folder=`, `?pick=`): the intake
 * queue walks it from one item to the next.
 */
const VIDEO_LIBRARY_EDITOR_TABS: OneScreenEditorRoute[] = [
  { id: "new", label: VIDEO_LIBRARY_EDITOR_INFO.new.label, path: "/modules/video-library/new", icon: "plus" },
  {
    id: "edit",
    label: VIDEO_LIBRARY_EDITOR_INFO.edit.label,
    path: "/modules/video-library/edit",
    keyParam: "edit",
    icon: "pencil",
  },
];

function toNode(section: VideoLibrarySection): SectionNode {
  return {
    id: section,
    label: VIDEO_LIBRARY_SECTION_INFO[section].label,
    href: videoLibrarySectionHref(section),
    hint: VIDEO_LIBRARY_SECTION_INFO[section].description,
    icon: VIDEO_LIBRARY_SECTION_ICONS[section],
  };
}

function videoLibrarySectionNodes(): SectionNode[] {
  const grouped = new Set<string>(VIDEO_LIBRARY_GROUPS.flatMap((group) => [...group.sections]));
  return [
    ...VIDEO_LIBRARY_GROUPS.map(
      (group): SectionNode => ({
        id: group.id,
        label: group.label,
        hint: group.hint,
        icon: group.icon,
        children: group.sections.map(toNode),
      }),
    ),
    ...VIDEO_LIBRARY_SECTIONS.filter((section) => !grouped.has(section)).map(toNode),
  ];
}

export function VideoLibraryShell({ children }: { children: ReactNode }) {
  return (
    <OneScreenShell
      slug={VIDEO_LIBRARY_MODULE_SLUG}
      fallbackName="Video Library"
      fallbackIcon="video"
      iconNamespace={VIDEO_LIBRARY_ICON_NAMESPACE}
      sections={videoLibrarySectionNodes}
      editorRoutes={VIDEO_LIBRARY_EDITOR_TABS}
    >
      {children}
    </OneScreenShell>
  );
}
