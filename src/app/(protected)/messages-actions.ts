"use server";

// The message queue's web adapters.
//
// Thin, per ARCHITECTURE.md: authorise, call a `lib` use-case, return its
// result. The queue's behaviour lives in `src/lib/messages` and is driven
// identically by `npm run cli -- messages`.

import {
  countMessages,
  getMessageQueue,
  markAllMessagesRead,
  markMessagesRead,
  type SystemMessage,
} from "@/lib/messages";
import { deps } from "@/lib/wiring";
import { requireAdmin } from "./require-access";

/**
 * `requireAdmin` (security audit 2026-12-01). The queue belongs to no module and
 * is one household-wide list — job failures, backup results, security alerts —
 * so reading it, or marking it read for everyone, is an administrator's job.
 * `MessageQueueHost` hides the bell from everyone else to match.
 *
 * Guarded here regardless of the bell: an action is its own POST endpoint, so
 * hiding the button does not stand between a caller and this function.
 *
 * Not covered: the home screen's monitor popups (`monitor-popup-actions.ts`) read
 * and dismiss the same records for investments readers, and keep their own rule.
 */

export async function loadMessageQueueAction(): Promise<{
  unread: SystemMessage[];
  read: SystemMessage[];
}> {
  await requireAdmin();
  const queue = getMessageQueue(deps.messageRepo);
  return { unread: queue.unread, read: queue.read };
}

/** Just the badge's number, for a caller that isn't opening the window. */
export async function countUnreadMessagesAction(): Promise<number> {
  await requireAdmin();
  return countMessages(deps.messageRepo).unread;
}

/** Returns how many rows actually changed — an already-read id counts 0. */
export async function markMessagesReadAction(messageIds: number[]): Promise<number> {
  await requireAdmin();
  return markMessagesRead(deps.messageRepo, messageIds);
}

export async function markAllMessagesReadAction(): Promise<number> {
  await requireAdmin();
  return markAllMessagesRead(deps.messageRepo);
}
