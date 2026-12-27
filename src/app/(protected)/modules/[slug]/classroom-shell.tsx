// Classroom on the ONE-SCREEN shell (new_module_ui.md), converted 2026-12-25.
//
// One screen: the module name with the spin-out menu beside it, the description, and
// every section opening as a closable tab. No navigation tree and no compact bottom
// bar for this module. The `SECTION_BUILDERS` entry in `module-sections.ts` stays,
// because the tree on OTHER screens still lists these sections.
//
// Grouped, no lead: `main` is the only ungrouped section and it is the pinned tab, so
// the menu is two columns with their headings on the first row, Attendance (6) and
// Exam (3). The heading ids are the ones the tree already used, so their icon slots
// (`classroom_section_attendance_group`, `classroom_section_exam_group`) carry over.
//
// No editor or record routes: Exam Maker's `?edit=` is a query string on a section,
// which the tab remembers, and the roster import and student record live inside
// Rosters. The old shell was hand-built over `TwoTierShell`; the reader, texture and
// module reads it did are `OneScreenShell`'s now.
//
// Was `attendance-shell.tsx` until migration 0143, which renamed the module to
// Classroom and made Attendance one of its two section groups.
//
// The hero row (2026-12-26, new_module_ui.md §1c): only the summary, "6 classes · 84
// students · 12 exams". No search (nothing here searches text) and no primary action
// (Min): taking attendance is the home tab's register.

import type { ReactNode } from "react";
import type { SectionNode } from "@/components/section-panel";
import { describeClassroomGlance, getClassroomGlance } from "@/lib/attendance";
import { deps } from "@/lib/wiring";
import { OneScreenShell } from "../../one-screen-shell";
import {
  CLASSROOM_ATTENDANCE_SECTIONS,
  CLASSROOM_EXAM_SECTIONS,
  CLASSROOM_GROUPS,
  CLASSROOM_SECTIONS,
  CLASSROOM_SECTION_ICONS,
  CLASSROOM_SECTION_INFO,
  classroomSectionHref,
  type ClassroomSection,
} from "./classroom-sections";

const CLASSROOM_MODULE_SLUG = "classroom";

function toNode(section: ClassroomSection): SectionNode {
  return {
    id: section,
    label: CLASSROOM_SECTION_INFO[section].label,
    href: classroomSectionHref(section),
    hint: CLASSROOM_SECTION_INFO[section].description,
    icon: CLASSROOM_SECTION_ICONS[section],
  };
}

/**
 * `main` first (the pinned tab, so the menu leaves it out), then the two headings.
 * Neither heading carries an `href`: a heading is a label, not a destination.
 * Configuration sits inside Attendance because every preference it holds configures
 * attendance specifically.
 */
function classroomSectionNodes(): SectionNode[] {
  const grouped = new Set<string>([...CLASSROOM_ATTENDANCE_SECTIONS, ...CLASSROOM_EXAM_SECTIONS]);
  return [
    ...CLASSROOM_SECTIONS.filter((section) => !grouped.has(section)).map(toNode),
    { ...CLASSROOM_GROUPS.attendance, children: CLASSROOM_ATTENDANCE_SECTIONS.map(toNode) },
    { ...CLASSROOM_GROUPS.exam, children: CLASSROOM_EXAM_SECTIONS.map(toNode) },
  ];
}

export function ClassroomShell({ children }: { children: ReactNode }) {
  const glance = getClassroomGlance(deps.attendanceRepo, deps.examRepo);
  return (
    <OneScreenShell
      slug={CLASSROOM_MODULE_SLUG}
      fallbackName="Classroom"
      // `roster`, a class register. There is no `classroom` MODULE icon, and adding
      // one would mean naming it in all eleven icon sets. See 0143's log.
      fallbackIcon="roster"
      iconNamespace="classroom"
      sections={classroomSectionNodes}
      heroSummary={describeClassroomGlance(glance)}
    >
      {children}
    </OneScreenShell>
  );
}
