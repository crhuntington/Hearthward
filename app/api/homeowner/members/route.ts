import { NextResponse } from "next/server";
import { requireHomeowner } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

const DEFAULT_TABS = ["Home", "Maintenance", "Value", "Partners", "Vault"];

export async function GET(request: Request) {
  const auth = await requireHomeowner(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { data, error } = await auth.supabase
    .from("home_members")
    .select("*")
    .eq("owner_id", auth.user.id)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Unable to load members." }, { status: 500 });
  return NextResponse.json({ members: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireHomeowner(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => ({}));
  const email = typeof body.email === "string" ? body.email.trim() : "";
  if (!email) return NextResponse.json({ error: "Email is required." }, { status: 400 });

  const { data, error } = await auth.supabase
    .from("home_members")
    .insert({
      owner_id: auth.user.id,
      property_id: typeof body.property_id === "string" ? body.property_id : null,
      email,
      name: typeof body.name === "string" ? body.name : null,
      role: typeof body.role === "string" ? body.role : "Co-owner",
      tab_access: Array.isArray(body.tab_access) ? body.tab_access : DEFAULT_TABS,
      status: "Invited",
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: "Unable to invite the member." }, { status: 500 });
  return NextResponse.json({ member: data });
}

export async function PATCH(request: Request) {
  const auth = await requireHomeowner(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => ({}));
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "Member id is required." }, { status: 400 });

  const patch: Record<string, unknown> = {};
  if (typeof body.email === "string") patch.email = body.email.trim();
  if (body.name !== undefined) patch.name = body.name;
  if (typeof body.role === "string") patch.role = body.role;
  if (Array.isArray(body.tab_access)) patch.tab_access = body.tab_access;
  if (typeof body.status === "string") patch.status = body.status;
  if (body.property_id !== undefined) patch.property_id = body.property_id;

  const { data, error } = await auth.supabase
    .from("home_members")
    .update(patch)
    .eq("id", id)
    .eq("owner_id", auth.user.id)
    .select("*")
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Unable to update the member." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Member not found." }, { status: 404 });
  return NextResponse.json({ member: data });
}

export async function DELETE(request: Request) {
  const auth = await requireHomeowner(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const url = new URL(request.url);
  const body = await request.json().catch(() => ({}));
  const id = (typeof body.id === "string" && body.id) || url.searchParams.get("id") || "";
  if (!id) return NextResponse.json({ error: "Member id is required." }, { status: 400 });

  const { data, error } = await auth.supabase
    .from("home_members")
    .delete()
    .eq("id", id)
    .eq("owner_id", auth.user.id)
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Unable to remove the member." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Member not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
