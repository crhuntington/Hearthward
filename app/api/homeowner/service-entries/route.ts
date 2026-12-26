import { NextResponse } from "next/server";
import {
  accessibleHomeIds,
  assertHomeServiceAccess,
  jsonError,
  loadEntriesForHomes,
  parseEntryInput,
  requireServiceHousehold,
} from "@/lib/service-log-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireServiceHousehold(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);

  const url = new URL(request.url);
  const requestedHome = url.searchParams.get("home_id");
  const homeIds = requestedHome ? [requestedHome] : await accessibleHomeIds(auth);
  for (const homeId of homeIds) {
    const allowed = await assertHomeServiceAccess(auth, homeId);
    if (!allowed) return jsonError("Service logs are private to the household.", 403);
  }

  try {
    const entries = await loadEntriesForHomes(auth, homeIds);
    return NextResponse.json({ entries });
  } catch {
    return jsonError("Unable to load service entries.", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireServiceHousehold(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const parsed = parseEntryInput(body);
  if (!parsed.ok) return jsonError(parsed.error, 400);

  const homeId = parsed.value.home_id;
  if (!homeId) return jsonError("Home is required.", 400);
  const allowed = await assertHomeServiceAccess(auth, homeId);
  if (!allowed) return jsonError("Service logs are private to the household.", 403);

  const { data, error } = await auth.supabase
    .from("service_entries")
    .insert({
      home_id: homeId,
      system_key: parsed.value.system_key ?? null,
      custom_appliance_id: parsed.value.custom_appliance_id ?? null,
      title: parsed.value.title,
      service_date: parsed.value.service_date,
      cost_cents: parsed.value.cost_cents ?? null,
      provider: parsed.value.provider ?? null,
      notes: parsed.value.notes ?? null,
      type: parsed.value.type ?? "diy",
      created_by: auth.user.id,
    })
    .select("*")
    .single();
  if (error || !data) return jsonError("Unable to save the service entry.", 500);

  const entries = await loadEntriesForHomes(auth, [homeId]);
  const entry = entries.find((item) => item.id === data.id) ?? null;
  return NextResponse.json({ entry });
}
