import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { categoryForDocumentName } from "@/lib/documents";
import {
  assertHomeDocumentAccess,
  deleteStoragePath,
  formatSizeLabel,
  jsonError,
  loadHomeDocuments,
  requireDocumentHousehold,
  revokeDocumentLinks,
  storeDocumentFile,
} from "@/lib/documents-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireDocumentHousehold(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);

  const url = new URL(request.url);
  const homeId = url.searchParams.get("home_id") || url.searchParams.get("homeId");
  if (!homeId) return jsonError("Home is required.", 400);

  const allowed = await assertHomeDocumentAccess(auth, homeId);
  if (!allowed) return jsonError("Documents are private to the household.", 403);

  try {
    const documents = await loadHomeDocuments(auth, homeId);
    return NextResponse.json({ documents });
  } catch {
    return jsonError("Unable to load documents.", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireDocumentHousehold(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);

  const form = await request.formData().catch(() => null);
  if (!form) return jsonError("A file is required.", 400);

  const homeId = String(form.get("home_id") ?? form.get("homeId") ?? "");
  if (!homeId) return jsonError("Home is required.", 400);

  const allowed = await assertHomeDocumentAccess(auth, homeId);
  if (!allowed) return jsonError("Documents are private to the household.", 403);

  const files = [...form.getAll("files"), ...form.getAll("file")].filter((item): item is File => item instanceof File);
  if (!files.length) return jsonError("A file is required.", 400);

  const slotName = String(form.get("name") ?? form.get("slot") ?? "").trim();
  const saved: Record<string, unknown>[] = [];

  for (const file of files) {
    const documentId = randomUUID();
    const stored = await storeDocumentFile(auth, homeId, documentId, file);
    if ("error" in stored) return jsonError(stored.error, 400);

    const useSlot = Boolean(slotName) && saved.length === 0;
    const finalName = useSlot ? slotName : file.name.replace(/\.[^.]+$/, "") || slotName || "Document";
    const now = new Date().toISOString();

    if (useSlot) {
      const { data: existing } = await auth.supabase
        .from("home_documents")
        .select("*")
        .eq("home_id", homeId)
        .eq("name", slotName)
        .maybeSingle();
      if (existing) {
        await revokeDocumentLinks(existing.id as string, auth);
        if (existing.storage_path) await deleteStoragePath(existing.storage_path as string, auth);
        const { data, error } = await auth.supabase
          .from("home_documents")
          .update({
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
          await auth.supabase.storage.from("home-documents").remove([stored.storagePath]);
          return jsonError(`${file.name} could not be saved.`, 500);
        }
        saved.push(data);
        continue;
      }
    }

    const row = {
      id: documentId,
      home_id: homeId,
      name: finalName,
      category: categoryForDocumentName(slotName && useSlot ? slotName : finalName),
      file_name: stored.fileName,
      file_size: formatSizeLabel(stored.size),
      mime_type: stored.mime,
      size_bytes: stored.size,
      storage_path: stored.storagePath,
      uploaded_at: now,
      updated_at: now,
      notes: "Just uploaded",
    };

    const { data, error } = await auth.supabase.from("home_documents").insert(row).select("*").single();
    if (error || !data) {
      await auth.supabase.storage.from("home-documents").remove([stored.storagePath]);
      return jsonError(`${file.name} could not be saved.`, 500);
    }
    saved.push(data);
  }

  return NextResponse.json({ uploaded: saved, documents: saved });
}
