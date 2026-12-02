// Mounts the message queue into a shell's `headerActions` slot.
//
// A server component, so it can read the unread count from `deps` and hand the
// client component a first paint that already has the right badge — a count
// that appears a frame after hydration reads as a glitch on every page load.
//
// This exists so each module shell adds **one line** rather than repeating the
// action wiring ten times. The actions object is built here, at the one place
// the app layer and the component layer meet: a file under `src/components/`
// must not import from `src/app/`, which is why `MessageQueue` takes them as a
// prop at all.

import { cookies } from "next/headers";
import { MessageQueue, type MessageQueueActions } from "@/components/message-queue";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { countMessages } from "@/lib/messages";
import { isAdmin } from "@/lib/user";
import { deps } from "@/lib/wiring";
import {
  loadMessageQueueAction,
  markAllMessagesReadAction,
  markMessagesReadAction,
} from "./messages-actions";

// Every value is the action **itself**, never an arrow around it. A wrapper
// closure compiles, typechecks and lints, then fails at request time with
// "Functions cannot be passed directly to Client Components" — the mistake
// `(protected)/layout.tsx` documents at length for the floating layer's props.
const messageQueueActions: MessageQueueActions = {
  load: loadMessageQueueAction,
  markRead: markMessagesReadAction,
  markAllRead: markAllMessagesReadAction,
};

export async function MessageQueueHost() {
  // Admins only (security audit 2026-12-01). The queue is one household-wide list —
  // job failures, backup results, security alerts — and every action behind it now
  // requires an admin, so a regular reader gets no bell rather than a bell that errors.
  // Async is safe: every call site is a server component.
  const sessionId = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  if (!currentUser || !isAdmin(currentUser)) return null;

  // Counted rather than listed: the header needs one number, and reading both
  // halves of a year-old queue to render a badge would be the expensive way to
  // get it. The lists load when the window actually opens.
  const { unread } = countMessages(deps.messageRepo);

  return <MessageQueue initialUnreadCount={unread} actions={messageQueueActions} />;
}
