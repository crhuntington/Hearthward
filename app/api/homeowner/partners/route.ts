import { NextResponse } from "next/server";
import { requireHomeowner, type UserAuthSuccess } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

function asText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

async function ownedHomeIds(auth: UserAuthSuccess, homeId?: string | null) {
  const { data } = homeId
    ? await auth.supabase.from("homes").select("id").eq("owner_id", auth.user.id).eq("id", homeId)
    : await auth.supabase.from("homes").select("id").eq("owner_id", auth.user.id);
  return ((data ?? []) as Array<{ id: string }>).map((row) => row.id);
}

export async function GET(request: Request) {
  const auth = await requireHomeowner(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const url = new URL(request.url);
  const homeId = url.searchParams.get("home_id");
  const homeIds = await ownedHomeIds(auth, homeId);
  if (!homeIds.length) return NextResponse.json({ partners: [] });

  const { data, error } = await auth.supabase.from("home_partners").select("*").in("home_id", homeIds).order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Unable to load partners." }, { status: 500 });
  return NextResponse.json({ partners: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireHomeowner(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const homeId = asText(body.home_id) || asText(body.homeId);
  const name = asText(body.name);
  const category = asText(body.category) || "Other";
  if (!homeId || !name) return NextResponse.json({ error: "Home and business name are required." }, { status: 400 });

  const homeIds = await ownedHomeIds(auth, homeId);
  if (!homeIds.includes(homeId)) return NextResponse.json({ error: "Home not found." }, { status: 404 });

  const googlePlaceId = asText(body.google_place_id) || asText(body.googlePlaceId);
  const row = {
    home_id: homeId,
    name,
    category,
    phone: asText(body.phone),
    notes: asText(body.notes),
    google_place_id: googlePlaceId,
    google_place_id_checked_at: googlePlaceId ? new Date().toISOString() : null,
  };

  const { data, error } = await auth.supabase.from("home_partners").insert(row).select("*").single();
  if (error) {
    const fallback = await auth.supabase
      .from("home_partners")
      .insert({ home_id: homeId, name, category, phone: row.phone, notes: row.notes })
      .select("*")
      .single();
    if (fallback.error) return NextResponse.json({ error: "Unable to save the partner." }, { status: 500 });
    return NextResponse.json({ partner: fallback.data });
  }
  return NextResponse.json({ partner: data });
}

export async function PATCH(request: Request) {
  const auth = await requireHomeowner(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const id = asText(body.id);
  if (!id) return NextResponse.json({ error: "Partner id is required." }, { status: 400 });

  const { data: existing } = await auth.supabase.from("home_partners").select("*").eq("id", id).maybeSingle();
  if (!existing) return NextResponse.json({ error: "Partner not found." }, { status: 404 });
  const homeIds = await ownedHomeIds(auth, existing.home_id as string);
  if (!homeIds.includes(existing.home_id as string)) return NextResponse.json({ error: "Partner not found." }, { status: 404 });

  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string") patch.name = body.name.trim();
  if (typeof body.category === "string") patch.category = body.category.trim();
  if (body.phone !== undefined) patch.phone = asText(body.phone);
  if (body.notes !== undefined) patch.notes = asText(body.notes);
  if (body.google_place_id !== undefined || body.googlePlaceId !== undefined) {
    const googlePlaceId = asText(body.google_place_id) ?? asText(body.googlePlaceId);
    patch.google_place_id = googlePlaceId;
    patch.google_place_id_checked_at = googlePlaceId ? new Date().toISOString() : null;
  } else if (body.google_place_id_checked_at || body.googlePlaceIdCheckedAt) {
    patch.google_place_id_checked_at = asText(body.google_place_id_checked_at) || asText(body.googlePlaceIdCheckedAt);
  }

  const { data, error } = await auth.supabase.from("home_partners").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) return NextResponse.json({ error: "Unable to update the partner." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Partner not found." }, { status: 404 });
  return NextResponse.json({ partner: data });
}

export async function DELETE(request: Request) {
  const auth = await requireHomeowner(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const url = new URL(request.url);
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const id = asText(body.id) || url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Partner id is required." }, { status: 400 });

  const { data: existing } = await auth.supabase.from("home_partners").select("id, home_id").eq("id", id).maybeSingle();
  if (!existing) return NextResponse.json({ error: "Partner not found." }, { status: 404 });
  const homeIds = await ownedHomeIds(auth, existing.home_id as string);
  if (!homeIds.includes(existing.home_id as string)) return NextResponse.json({ error: "Partner not found." }, { status: 404 });

  const { error } = await auth.supabase.from("home_partners").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Unable to remove the partner." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
