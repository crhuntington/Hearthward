import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { actorName, banUser, unbanUser, writeAuditLog } from "@/lib/admin-server";
import { isValidEmail } from "@/lib/password";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const body = await request.json().catch(() => ({}));
  const changingRole = typeof body.role === "string";
  const auth = await requireAdmin(request, { requireSuperAdmin: changingRole });
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const { id } = await context.params;
  const { data: profile } = await service.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!profile || (profile as Profile).role !== "admin") {
    return NextResponse.json({ error: "Admin user not found." }, { status: 404 });
  }
  const current = profile as Profile;
  const action = typeof body.action === "string" ? body.action : "";

  if (action === "suspend") {
    if (id === auth.user.id) return NextResponse.json({ error: "You cannot suspend your own account." }, { status: 400 });
    await banUser(id);
    await service.from("profiles").update({ status: "Suspended" }).eq("id", id);
    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actorName(auth.profile, auth.user),
      targetId: id,
      targetName: current.full_name,
      action: "Admin suspended",
      detail: "Admin user suspended",
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "reactivate") {
    await unbanUser(id);
    await service.from("profiles").update({ status: "Active" }).eq("id", id);
    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actorName(auth.profile, auth.user),
      targetId: id,
      targetName: current.full_name,
      action: "Admin reactivated",
      detail: "Admin user reactivated",
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "reset_password") {
    if (!current.email) return NextResponse.json({ error: "This admin has no email." }, { status: 400 });
    const { createClient } = await import("@supabase/supabase-js");
    const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
    const { error } = await anon.auth.resetPasswordForEmail(current.email, { redirectTo: `${origin.replace(/\/$/, "")}/create-password` });
    if (error) return NextResponse.json({ error: "Unable to send the reset link." }, { status: 400 });
    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actorName(auth.profile, auth.user),
      targetId: id,
      targetName: current.full_name,
      action: "Password reset",
      detail: `Reset link sent to ${current.email}`,
    });
    return NextResponse.json({ ok: true });
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) patch.full_name = body.name.trim();
  if (typeof body.email === "string") {
    const email = body.email.trim().toLowerCase();
    if (!isValidEmail(email)) return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });
    patch.email = email;
    if (email !== (current.email || "").toLowerCase()) {
      const { error } = await service.auth.admin.updateUserById(id, { email });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    }
  }
  if (Object.keys(patch).length) {
    const { error } = await service.from("profiles").update(patch).eq("id", id);
    if (error) return NextResponse.json({ error: "Unable to update this admin." }, { status: 500 });
  }

  if (changingRole) {
    const role = body.role === "super_admin" || body.role === "Super Admin" ? "super_admin" : "cs_rep";
    await service.from("admin_roles").upsert({ user_id: id, role, updated_at: new Date().toISOString() });
  }

  await writeAuditLog({
    actorId: auth.user.id,
    actorName: actorName(auth.profile, auth.user),
    targetId: id,
    targetName: (patch.full_name as string) || current.full_name,
    action: "Admin edited",
    detail: "Admin user updated",
  });

  return NextResponse.json({ ok: true });
}
