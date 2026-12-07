import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { getTaxonomyComboGroupIcon } from "@/lib/journal";
import { deps } from "@/lib/wiring";
import { journalIconResponse } from "../../../icon-response";

// Serves a journal combo group's icon (migration 0197) — the only place those
// bytes are read, which keeps them out of every page payload. Keyed by id, like
// the prefill-template icon route, because a group's name is editable.
// Groups are household-wide, so the one question is: is the reader signed in?
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessionId = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  if (!currentUser) return new NextResponse(null, { status: 401 });

  const { id } = await params;
  const groupId = Number(id);
  if (!Number.isInteger(groupId) || groupId <= 0) {
    return new NextResponse(null, { status: 400 });
  }

  const icon = getTaxonomyComboGroupIcon(deps.journalRepo, groupId);
  if (!icon) return new NextResponse(null, { status: 404 });

  return journalIconResponse(icon);
}
