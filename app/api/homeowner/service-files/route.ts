import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import {
  SERVICE_FILES_BUCKET,
  SERVICE_FILE_MAX_COUNT,
  assertHomeServiceAccess,
  convertHeicIfNeeded,
  countEntryFiles,
  jsonError,
  readUploadFile,
  requireServiceHousehold,
  withSignedFiles,
} from "@/lib/service-log-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireServiceHousehold(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);

  const form = await request.formData().catch(() => null);
  if (!form) return jsonError("A file is required.", 400);
  const entryId = String(form.get("entry_id") ?? form.get("entryId") ?? "");
  const file = form.get("file");
  if (!entryId) return jsonError("Service entry is required.", 400);
  if (!(file instanceof File)) return jsonError("A file is required.", 400);

  const { data: entry, error: entryError } = await auth.supabase.from("service_entries").select("*").eq("id", entryId).maybeSingle();
  if (entryError) return jsonError("Unable to load the service entry.", 500);
  if (!entry) return jsonError("Service entry not found.", 404);

  const allowed = await assertHomeServiceAccess(auth, entry.home_id as string);
  if (!allowed) return jsonError("Service logs are private to the household.", 403);

  const existingCount = await countEntryFiles(auth, entryId);
  if (existingCount >= SERVICE_FILE_MAX_COUNT) {
    return jsonError(`${file.name} was not added: 10 files is the limit.`, 400);
  }

  const uploaded = await readUploadFile(file);
  if (uploaded.error) return jsonError(uploaded.error, 400);

  let converted;
  try {
    converted = await convertHeicIfNeeded(file, uploaded.bytes);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : `${file.name} could not be converted from HEIC. Try a JPEG or PNG instead.`, 400);
  }

  const storagePath = `${entry.home_id}/${entryId}/${randomUUID()}.${converted.ext || "bin"}`;
  const { error: uploadError } = await auth.supabase.storage.from(SERVICE_FILES_BUCKET).upload(storagePath, converted.bytes, {
    contentType: converted.mime,
    upsert: false,
  });
  if (uploadError) return jsonError(`${file.name} could not be uploaded.`, 500);

  const { data: saved, error: insertError } = await auth.supabase
    .from("service_files")
    .insert({
      entry_id: entryId,
      home_id: entry.home_id,
      storage_path: storagePath,
      file_name: converted.fileName,
      mime_type: converted.mime,
      size_bytes: converted.bytes.length,
    })
    .select("*")
    .single();
  if (insertError || !saved) {
    await auth.supabase.storage.from(SERVICE_FILES_BUCKET).remove([storagePath]);
    return jsonError(`${file.name} could not be saved.`, 500);
  }

  const [withUrl] = await withSignedFiles(auth, [saved]);
  return NextResponse.json({ file: withUrl });
}
