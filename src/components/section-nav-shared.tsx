// What the desktop tree (`NavTree`) and the horizontal nav's section strip
// (`SectionStrip`) both need about a module's sections: the icon a section shows,
// and the sections split into runs by `group`. Each copied these; the two copies
// were the same code under different names.

import { getIconSlot, sectionSlotId } from "@/lib/icons";
import type { TreeSection } from "@/lib/navigation";
import { slotNamespaceFor } from "./nav-slot-namespaces";
import { SlotIcon } from "./slot-icon";
import { TreeIcon } from "./tree-icons";

/**
 * A section's icon: the admin's uploaded slot icon when there is one, else the
 * section's glyph. Slot ids use the module's icon namespace, which is not always
 * its slug (`slotNamespaceFor`).
 */
export function SectionIcon({
  moduleSlug,
  section,
  className,
}: {
  moduleSlug: string;
  section: TreeSection;
  className?: string;
}) {
  const slot = getIconSlot(sectionSlotId(slotNamespaceFor(moduleSlug), section.id));
  if (slot) return <SlotIcon slot={slot} className={className} />;
  return <TreeIcon name={section.icon} className={className} />;
}

/** A run of consecutive sections sharing one `group` (or none). */
export interface SectionRun {
  group?: string;
  groupHref?: string;
  groupIcon?: string;
  sections: TreeSection[];
}

/**
 * Splits a module's sections into consecutive runs by `group`.
 *
 * Adjacency is the rule, not identity: a group interrupted by another and resumed
 * later is two runs, so the order an author declared is the order drawn.
 */
export function groupSectionRuns(sections: TreeSection[]): SectionRun[] {
  const runs: SectionRun[] = [];
  for (const section of sections) {
    const current = runs[runs.length - 1];
    if (current && current.group === section.group) {
      current.sections.push(section);
      continue;
    }
    runs.push({
      group: section.group,
      groupHref: section.groupHref,
      groupIcon: section.groupIcon,
      sections: [section],
    });
  }
  return runs;
}
