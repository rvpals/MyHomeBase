import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { fileProductDocument } from "@/lib/household";
import { getModuleBySlug } from "@/lib/modules";
import { userHasModuleAccess } from "@/lib/user";
import { deps } from "@/lib/wiring";
import {
  canUseDocuments,
  productDocumentLibrary,
} from "@/app/(protected)/modules/[slug]/household-product-documents-access";

// Files a new Document Library document from the product editor and links it to the
// product (migration 0216).
//
// A ROUTE HANDLER, NOT A SERVER ACTION, for the reason `api/documents/[id]/attachments`
// is one: a server action's body limit is 1 MB, and a manual is a 20 MB PDF.
//
// The reader must hold BOTH Household (the product) and the Document Library (where
// the file goes). Either one missing is a 404, so an ungranted module is
// indistinguishable from one that does not exist, the same choice the pages make.
//
// Form fields: `files` (one or more), `title`, and `categories` / `tags` (repeatable).
// No categories means Manuals, decided in the use-case.

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessionId = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  if (!currentUser) return NextResponse.json({ ok: false, error: "Not signed in." }, { status: 401 });

  const household = getModuleBySlug(deps.moduleRepo, "household");
  if (!household || !userHasModuleAccess(currentUser, household.id, deps.userRepo) || !canUseDocuments(currentUser)) {
    return NextResponse.json({ ok: false, error: "Not found." }, { status: 404 });
  }

  const { id } = await params;
  const productId = Number(id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return NextResponse.json({ ok: false, error: "Bad product id." }, { status: 400 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "That upload was not readable." }, { status: 400 });
  }

  const uploads = form.getAll("files").filter((entry): entry is File => entry instanceof File);
  const texts = (name: string) =>
    form.getAll(name).filter((entry): entry is string => typeof entry === "string");

  try {
    const result = await fileProductDocument(deps.productRepo, productDocumentLibrary(currentUser.id), {
      productId,
      title: texts("title")[0] ?? "",
      categories: texts("categories"),
      tags: texts("tags"),
      files: await Promise.all(
        uploads.map(async (file) => ({ name: file.name, data: Buffer.from(await file.arrayBuffer()) })),
      ),
    });
    // `ok` reports whether every file landed; the document exists either way.
    return NextResponse.json({ ok: result.failed.length === 0, ...result });
  } catch (error) {
    const message =
      error instanceof ZodError
        ? (error.issues[0]?.message ?? "That upload was not valid.")
        : error instanceof Error
          ? error.message
          : "Could not file that document.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
