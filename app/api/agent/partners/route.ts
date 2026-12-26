import { NextResponse } from "next/server";
import { requireAgent } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAgent(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { data, error } = await auth.supabase
    .from("agent_partners")
    .select("*")
    .eq("agent_id", auth.user.id)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Unable to load partners." }, { status: 500 });
  return NextResponse.json({ partners: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireAgent(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  if (!name || !category) return NextResponse.json({ error: "Name and category are required." }, { status: 400 });

  const googlePlaceId =
    typeof body.google_place_id === "string"
      ? body.google_place_id.trim() || null
      : typeof body.googlePlaceId === "string"
        ? body.googlePlaceId.trim() || null
        : null;
  const insertRow = {
    agent_id: auth.user.id,
    name,
    category,
    phone: typeof body.phone === "string" ? body.phone : null,
    website: typeof body.website === "string" ? body.website : null,
    status: typeof body.status === "string" ? body.status : "Active",
    google_place_id: googlePlaceId,
    google_place_id_checked_at: googlePlaceId ? new Date().toISOString() : null,
  };

  const { data, error } = await auth.supabase.from("agent_partners").insert(insertRow).select("*").single();
  if (error) {
    const fallback = await auth.supabase
      .from("agent_partners")
      .insert({
        agent_id: auth.user.id,
        name,
        category,
        phone: insertRow.phone,
        website: insertRow.website,
        status: insertRow.status,
      })
      .select("*")
      .single();
    if (fallback.error) return NextResponse.json({ error: "Unable to save the partner." }, { status: 500 });
    return NextResponse.json({ partner: fallback.data });
  }
  return NextResponse.json({ partner: data });
}

export async function PATCH(request: Request) {
  const auth = await requireAgent(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => ({}));
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "Partner id is required." }, { status: 400 });

  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string") patch.name = body.name.trim();
  if (typeof body.category === "string") patch.category = body.category.trim();
  if (body.phone !== undefined) patch.phone = body.phone;
  if (body.website !== undefined) patch.website = body.website;
  if (typeof body.status === "string") patch.status = body.status;
  if (body.google_place_id !== undefined || body.googlePlaceId !== undefined) {
    const raw = typeof body.google_place_id === "string" ? body.google_place_id : typeof body.googlePlaceId === "string" ? body.googlePlaceId : "";
    const googlePlaceId = raw.trim() || null;
    patch.google_place_id = googlePlaceId;
    patch.google_place_id_checked_at = googlePlaceId ? new Date().toISOString() : null;
  } else if (typeof body.google_place_id_checked_at === "string" || typeof body.googlePlaceIdCheckedAt === "string") {
    patch.google_place_id_checked_at = (body.google_place_id_checked_at || body.googlePlaceIdCheckedAt) as string;
  }

  const { data, error } = await auth.supabase
    .from("agent_partners")
    .update(patch)
    .eq("id", id)
    .eq("agent_id", auth.user.id)
    .select("*")
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Unable to update the partner." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Partner not found." }, { status: 404 });
  return NextResponse.json({ partner: data });
}

export async function DELETE(request: Request) {
  const auth = await requireAgent(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const url = new URL(request.url);
  const body = await request.json().catch(() => ({}));
  const id = (typeof body.id === "string" && body.id) || url.searchParams.get("id") || "";
  if (!id) return NextResponse.json({ error: "Partner id is required." }, { status: 400 });

  const { data, error } = await auth.supabase
    .from("agent_partners")
    .delete()
    .eq("id", id)
    .eq("agent_id", auth.user.id)
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Unable to delete the partner." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Partner not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
