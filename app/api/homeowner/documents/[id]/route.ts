import { NextResponse } from "next/server";
import { categoryForDocumentName } from "@/lib/documents";
import {
  deleteStoragePath,
  formatSizeLabel,
  jsonError,
  loadDocumentForUser,
  requireDocumentHousehold,
  revokeDocumentLinks,
  storeDocumentFile,
} from "@/lib/documents-server";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireDocumentHousehold(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);

  const { id } = await context.params;
  const existing = await loadDocumentForUser(auth, id);
  if (!existing) return jsonError("Document not found.", 404);

  const contentType = request.headers.get("content-type") || "";
  const now = new Date().toISOString();

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData().catch(() => null);
    if (!form) return jsonError("A file is required.", 400);
    const file = form.get("file");
    if (!(file instanceof File)) return jsonError("A file is required.", 400);

    const stored = await storeDocumentFile(auth, existing.home_id, existing.id, file);
    if ("error" in stored) return jsonError(stored.error, 400);

    await revokeDocumentLinks(existing.id, auth);
    if (existing.storage_path) await deleteStoragePath(existing.storage_path, auth);

    const nextName = String(form.get("name") ?? "").trim() || existing.name;
    const { data, error } = await auth.supabase
      .from("home_documents")
      .update({
        name: nextName,
        category: categoryForDocumentName(nextName),
        file_name: stored.fileName,
        file_size: formatSizeLabel(stored.size),
        mime_type: stored.mime,
        size_bytes: stored.size,
        storage_path: stored.storagePath,
        uploaded_at: now,
        updated_at: now,
        notes: "Just uploaded",
        file_data: null,
      })
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error || !data) {
      await deleteStoragePath(stored.storagePath, auth);
      return jsonError(`${file.name} could not be saved.`, 500);
    }
    const document = await loadDocumentForUser(auth, existing.id);
    return NextResponse.json({ document });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return jsonError("Add a document name.", 400);

  const { error } = await auth.supabase
    .from("home_documents")
    .update({
      name,
      category: categoryForDocumentName(name),
      updated_at: now,
    })
    .eq("id", existing.id);
  if (error) return jsonError("Unable to rename the document.", 500);

  const document = await loadDocumentForUser(auth, existing.id);
  return NextResponse.json({ document });
}

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await requireDocumentHousehold(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);

  const { id } = await context.params;
  const existing = await loadDocumentForUser(auth, id);
  if (!existing) return jsonError("Document not found.", 404);

  await revokeDocumentLinks(existing.id, auth);
  if (existing.storage_path) await deleteStoragePath(existing.storage_path, auth);

  const { error } = await auth.supabase.from("home_documents").delete().eq("id", existing.id);
  if (error) return jsonError("Unable to delete the document.", 500);

  return NextResponse.json({ ok: true });
}
