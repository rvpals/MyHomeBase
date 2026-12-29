// `/systems/<id>`: one system as a closable tab of the one-screen home (migration
// 0220's `one-screen` layout). Opened from the ≡ menu or a system tile on Today.
//
// Lists the system's modules this reader can open, each with its sections, taken from
// the same navigation tree the classic screen's tree column draws, so the two can
// never disagree about what exists or who may open it.
//
// Under the classic layout there are no system tabs: the route sends the reader home.
//
// Phone and desktop: the module cards are an auto-fill grid that drops to one column
// on a narrow screen; no breakpoint needed.

import { cookies } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ModuleIcon } from "@/components/module-icons";
import { SlotIcon } from "@/components/slot-icon";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { findHomeSystem, groupModulesBySystem } from "@/lib/home-systems";
import { getIconSlot } from "@/lib/icons";
import { listModules } from "@/lib/modules";
import { resolveHomeScreenLayout } from "@/lib/settings/home-screen-layout";
import { getAccessibleModules } from "@/lib/user";
import { deps } from "@/lib/wiring";
import { HomeOneScreenShell } from "../../home-one-screen-shell";
import { homeSystemSlotId } from "../../home-routes";
import { getNavTreeData } from "../../nav-tree-data";

export default async function SystemTabPage({ params }: { params: Promise<{ id: string }> }) {
  if (resolveHomeScreenLayout(deps.settingsRepo.listSettings()) !== "one-screen") {
    redirect("/?home=1");
  }

  const system = findHomeSystem((await params).id);
  if (!system) notFound();

  const sessionId = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  // The (protected) layout already redirected an unauthenticated reader.
  if (!currentUser) notFound();

  const modules = getAccessibleModules(currentUser, listModules(deps.moduleRepo), deps.userRepo);
  const card = groupModulesBySystem(modules).find((entry) => entry.system.id === system.id);
  // A system this reader has no module in is not on their menu either.
  if (!card) notFound();

  const treeModules = getNavTreeData(currentUser).tree.modules;
  const members = card.modules.map((appModule) => ({
    appModule,
    sections: treeModules.find((treeModule) => treeModule.slug === appModule.slug)?.sections ?? [],
  }));
  const slot = getIconSlot(homeSystemSlotId(system.id));

  return (
    <HomeOneScreenShell>
      <div className="mb-5 flex items-center gap-3">
        {slot && (
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brass-soft text-brass">
            <SlotIcon slot={slot} className="h-5 w-5" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-ink">{system.name}</h2>
          <p className="text-sm text-muted">{system.tagline}</p>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-4">
        {members.map(({ appModule, sections }) => (
          <section key={appModule.slug} className="rounded-2xl border border-line bg-paper-raised p-4">
            <Link
              href={`/modules/${appModule.slug}`}
              className="flex items-center gap-2 font-semibold text-ink hover:text-brass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
            >
              <ModuleIcon slug={appModule.slug} name={appModule.icon} className="h-5 w-5 shrink-0" />
              {appModule.shortName}
            </Link>
            {appModule.description && <p className="mt-1 text-xs text-muted">{appModule.description}</p>}
            {sections.length > 0 && (
              <ul className="mt-3 flex flex-col">
                {sections.map((section) => (
                  <li key={section.id}>
                    <Link
                      href={section.href}
                      title={section.hint}
                      className="block rounded-lg px-2 py-1.5 text-sm text-ink hover:bg-brass-soft focus-visible:bg-brass-soft focus-visible:outline-none"
                    >
                      <span aria-hidden="true" className="mr-1.5 text-muted">
                        ›
                      </span>
                      {section.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </HomeOneScreenShell>
  );
}
