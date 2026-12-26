import { NextResponse } from "next/server";
import { assertHomeServiceAccess, deleteStoragePaths, jsonError, requireServiceHousehold } from "@/lib/service-log-server";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await requireServiceHousehold(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);

  const { id } = await context.params;
  const { data: file, error: loadError } = await auth.supabase.from("service_files").select("*").eq("id", id).maybeSingle();
  if (loadError) return jsonError("Unable to load the file.", 500);
  if (!file) return jsonError("File not found.", 404);

  const allowed = await assertHomeServiceAccess(auth, file.home_id as string);
  if (!allowed) return jsonError("Service logs are private to the household.", 403);

  await deleteStoragePaths(auth, [file.storage_path as string]);
  const { error } = await auth.supabase.from("service_files").delete().eq("id", id);
  if (error) return jsonError("Unable to delete the file.", 500);
  return NextResponse.json({ ok: true });
}
