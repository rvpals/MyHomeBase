"use server";

import { revalidatePath } from "next/cache";
import { dismissPopupMessages, pendingPopupIdsAmong } from "@/lib/messages";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "./require-access";

/**
 * The popups are ticker-monitor alerts, so they belong to Investments: only a reader
 * holding that grant sees them (`page.tsx` gates the render on the same slug) and only
 * such a reader may call these actions. Each action is its own POST endpoint, so the
 * page's gate does not protect it — hence the guard here too. Exact slug, per CLAUDE.md.
 *
 * Until the 2026-12-01 security audit these took a bare session, and the home page
 * showed the popups to every reader: any signed-in account saw the stock alerts, and
 * the dismiss action marked ANY message id read — so a regular reader could clear the
 * admin-only queue through it. Dismiss now only ever touches pending popups
 * (`dismissPopupMessages`).
 */
const INVESTMENTS_MODULE_SLUG = "investments";

export interface DismissMonitorPopupsResult {
  ok: boolean;
  error?: string;
}

/**
 * Which of these notices are still pending, asked at render time.
 *
 * The home screen's popups come from a **server render that may be cached**,
 * and the bell can mark the same messages read without revalidating `/` (see
 * `messages-actions.ts`, which deliberately stays cheap). So a reader who
 * clears the queue from the bell and then returns home could be shown a notice
 * they have already dealt with.
 *
 * The dialog therefore confirms before it draws. Checked rather than fixed by
 * revalidating `/` on every mark-read: the bell is the hot path and the home
 * screen is not, so the cost belongs on the rarer side.
 */
export async function pendingMonitorPopupIdsAction(
  messageIds: number[],
): Promise<number[]> {
  await requireModuleAccess(INVESTMENTS_MODULE_SLUG);
  return pendingPopupIdsAmong(deps.messageRepo, messageIds);
}

/**
 * Dismisses the monitor popups the home screen just showed, by marking those
 * messages read.
 *
 * **Marking them read IS the dismissal** — there is no separate dismissed
 * column (migrations/0149). So clicking OK also clears them from the bell
 * badge, which is the intended second effect: the popup and the queue entry are
 * one record, and a notice you have just read on screen should not still be
 * counted as unread behind the bell.
 *
 * Only ids that are still pending popups are marked; anything else in the list is
 * ignored (see `dismissPopupMessages`). Nothing left to dismiss is still `ok` — the
 * notice is gone either way.
 *
 * Dismissing is household-wide, like the monitors (0110) and the queue (0109):
 * whoever clicks OK clears it for everyone.
 */
export async function dismissMonitorPopupsAction(
  messageIds: number[],
): Promise<DismissMonitorPopupsResult> {
  try {
    await requireModuleAccess(INVESTMENTS_MODULE_SLUG);
    dismissPopupMessages(deps.messageRepo, messageIds);
    // Without this, navigating back to the home screen can replay a cached RSC
    // payload that still carries the dismissed popups — the same trap
    // `dismissStartupMessageAction` documents.
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to dismiss the notice.",
    };
  }
}
