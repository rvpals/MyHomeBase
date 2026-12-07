import { NextResponse } from "next/server";
import { routeModuleAccess } from "@/app/api/route-access";
import { getDocumentComboGroupIcon } from "@/lib/documents";
import { deps } from "@/lib/wiring";
import { documentIconResponse } from "../../../icon-response";

// Serves a Document Library combo group's icon (migration 0199) — the only read of those
// bytes. Keyed by id, because a group's name is editable. Holding the module is required,
// the same gate the category-icon routes use.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await routeModuleAccess("documents");
  if (access instanceof NextResponse) return access;

  const { id } = await params;
  const groupId = Number(id);
  if (!Number.isInteger(groupId) || groupId <= 0) return new NextResponse(null, { status: 400 });

  const icon = getDocumentComboGroupIcon(deps.documentsRepo, groupId);
  if (!icon) return new NextResponse(null, { status: 404 });
  return documentIconResponse(icon);
}
