import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { actorName, writeAuditLog } from "@/lib/admin-server";
import { isValidEmail } from "@/lib/password";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const { data, error } = await service.from("sales_reps").select("*").order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Unable to load sales reps." }, { status: 500 });
  return NextResponse.json({ reps: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const body = await request.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!name || !isValidEmail(email)) return NextResponse.json({ error: "Name and a valid email are required." }, { status: 400 });

  const { data, error } = await service
    .from("sales_reps")
    .insert({ name, email, status: typeof body.status === "string" ? body.status : "Active" })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: "Unable to add the sales rep." }, { status: 500 });

  await writeAuditLog({
    actorId: auth.user.id,
    actorName: actorName(auth.profile, auth.user),
    targetId: data.id,
    targetName: name,
    action: "Sales rep added",
    detail: email,
  });

  return NextResponse.json({ rep: data });
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const body = await request.json().catch(() => ({}));
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "Sales rep id is required." }, { status: 400 });

  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string") patch.name = body.name.trim();
  if (typeof body.email === "string") {
    const email = body.email.trim().toLowerCase();
    if (!isValidEmail(email)) return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });
    patch.email = email;
  }
  if (typeof body.status === "string") patch.status = body.status;

  const { data, error } = await service.from("sales_reps").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) return NextResponse.json({ error: "Unable to update the sales rep." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Sales rep not found." }, { status: 404 });

  await writeAuditLog({
    actorId: auth.user.id,
    actorName: actorName(auth.profile, auth.user),
    targetId: id,
    targetName: data.name,
    action: "Sales rep updated",
    detail: data.email,
  });

  return NextResponse.json({ rep: data });
}
