import { NextResponse } from "next/server";
import {
  assertHomeServiceAccess,
  deleteStoragePaths,
  jsonError,
  loadEntriesForHomes,
  parseEntryInput,
  requireServiceHousehold,
} from "@/lib/service-log-server";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireServiceHousehold(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);

  const { id } = await context.params;
  const { data: existing, error: loadError } = await auth.supabase.from("service_entries").select("*").eq("id", id).maybeSingle();
  if (loadError) return jsonError("Unable to load the service entry.", 500);
  if (!existing) return jsonError("Service entry not found.", 404);

  const allowed = await assertHomeServiceAccess(auth, existing.home_id as string);
  if (!allowed) return jsonError("Service logs are private to the household.", 403);

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const parsed = parseEntryInput(body, true);
  if (!parsed.ok) return jsonError(parsed.error, 400);

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (parsed.value.title !== undefined) patch.title = parsed.value.title;
  if (parsed.value.service_date !== undefined) patch.service_date = parsed.value.service_date;
  if (parsed.value.cost_cents !== undefined) patch.cost_cents = parsed.value.cost_cents;
  if (parsed.value.provider !== undefined) patch.provider = parsed.value.provider;
  if (parsed.value.notes !== undefined) patch.notes = parsed.value.notes;
  if (parsed.value.type !== undefined) patch.type = parsed.value.type;
  if (parsed.value.system_key !== undefined) patch.system_key = parsed.value.system_key;
  if (parsed.value.custom_appliance_id !== undefined) patch.custom_appliance_id = parsed.value.custom_appliance_id;

  const { error } = await auth.supabase.from("service_entries").update(patch).eq("id", id);
  if (error) return jsonError("Unable to update the service entry.", 500);

  const entries = await loadEntriesForHomes(auth, [existing.home_id as string]);
  return NextResponse.json({ entry: entries.find((item) => item.id === id) ?? null });
}

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await requireServiceHousehold(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);

  const { id } = await context.params;
  const { data: existing, error: loadError } = await auth.supabase.from("service_entries").select("*").eq("id", id).maybeSingle();
  if (loadError) return jsonError("Unable to load the service entry.", 500);
  if (!existing) return jsonError("Service entry not found.", 404);

  const allowed = await assertHomeServiceAccess(auth, existing.home_id as string);
  if (!allowed) return jsonError("Service logs are private to the household.", 403);

  const { data: files } = await auth.supabase.from("service_files").select("storage_path").eq("entry_id", id);
  await deleteStoragePaths(
    auth,
    (files ?? []).map((file) => file.storage_path as string),
  );

  const { error } = await auth.supabase.from("service_entries").delete().eq("id", id);
  if (error) return jsonError("Unable to delete the service entry.", 500);
  return NextResponse.json({ ok: true });
}
