import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { actorName, banUser, loadAuthUser, mapAccount, unbanUser, writeAuditLog } from "@/lib/admin-server";
import { isValidEmail } from "@/lib/password";
import type { Home, Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

async function loadMapped(id: string) {
  const service = createServiceSupabase();
  if (!service) return null;
  const { data: profile } = await service.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!profile || (profile as Profile).role === "admin") return null;
  const typed = profile as Profile;
  const { data: home } = await service.from("homes").select("*").eq("owner_id", id).maybeSingle();
  const { count } = await service.from("agent_invites").select("id", { count: "exact", head: true }).eq("agent_id", id);
  let agentName: string | null = null;
  if (home && (home as Home).agent_id) {
    const { data: agent } = await service.from("profiles").select("full_name").eq("id", (home as Home).agent_id).maybeSingle();
    agentName = (agent?.full_name as string | null) ?? null;
  }
  return mapAccount({
    profile: typed,
    authUser: await loadAuthUser(id),
    home: (home as Home | null) ?? null,
    inviteCount: count ?? 0,
    agentName,
  });
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const { id } = await context.params;
  const { data: profile } = await service.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!profile || (profile as Profile).role === "admin") {
    return NextResponse.json({ error: "Account not found." }, { status: 404 });
  }
  const current = profile as Profile;
  const body = await request.json().catch(() => ({}));
  const action = typeof body.action === "string" ? body.action : "";

  if (action === "restore" || body.restore === true) {
    if (!current.deleted_at) return NextResponse.json({ error: "This account is not deleted." }, { status: 400 });
    const age = Date.now() - new Date(current.deleted_at).getTime();
    if (age > 30 * 86_400_000) return NextResponse.json({ error: "The 30-day restore window has ended." }, { status: 400 });
    await unbanUser(id);
    const { error } = await service.from("profiles").update({ deleted_at: null, status: current.onboarding_completed ? "Active" : "Setting Up" }).eq("id", id);
    if (error) return NextResponse.json({ error: "Unable to restore this account." }, { status: 500 });
    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actorName(auth.profile, auth.user),
      targetId: id,
      targetName: current.full_name,
      action: "Account restored",
      detail: "Account restored within the 30-day window",
    });
    return NextResponse.json({ ok: true, account: await loadMapped(id) });
  }

  if (action === "suspend") {
    await banUser(id);
    const { error } = await service.from("profiles").update({ status: "Suspended" }).eq("id", id);
    if (error) return NextResponse.json({ error: "Unable to suspend this account." }, { status: 500 });
    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actorName(auth.profile, auth.user),
      targetId: id,
      targetName: current.full_name,
      action: "Account suspended",
      detail: "Account suspended",
    });
    return NextResponse.json({ ok: true, account: await loadMapped(id) });
  }

  if (action === "reactivate") {
    await unbanUser(id);
    const nextStatus = current.onboarding_completed ? "Active" : "Setting Up";
    const { error } = await service.from("profiles").update({ status: nextStatus }).eq("id", id);
    if (error) return NextResponse.json({ error: "Unable to reactivate this account." }, { status: 500 });
    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actorName(auth.profile, auth.user),
      targetId: id,
      targetName: current.full_name,
      action: "Account reactivated",
      detail: "Account reactivated",
    });
    return NextResponse.json({ ok: true, account: await loadMapped(id) });
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string") {
    const name = body.name.trim();
    if (!name) return NextResponse.json({ error: "Enter a name." }, { status: 400 });
    patch.full_name = name;
  }
  if (typeof body.email === "string") {
    const email = body.email.trim().toLowerCase();
    if (!isValidEmail(email)) return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });
    patch.email = email;
    if (email !== (current.email || "").toLowerCase()) {
      const { error: emailError } = await service.auth.admin.updateUserById(id, { email });
      if (emailError) return NextResponse.json({ error: emailError.message }, { status: 400 });
    }
  }
  if (typeof body.phone === "string") patch.phone = body.phone.trim() || null;
  if (typeof body.plan === "string") patch.plan = body.plan.trim();
  if (typeof body.status === "string") patch.status = body.status.trim();
  if (typeof body.referrer === "string") patch.referrer = body.referrer.trim();

  if (!Object.keys(patch).length) return NextResponse.json({ error: "No changes to save." }, { status: 400 });

  const { error } = await service.from("profiles").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: "Unable to save account details." }, { status: 500 });

  await writeAuditLog({
    actorId: auth.user.id,
    actorName: actorName(auth.profile, auth.user),
    targetId: id,
    targetName: (patch.full_name as string) || current.full_name,
    action: "Account edited",
    detail: "Account details updated",
  });

  return NextResponse.json({ ok: true, account: await loadMapped(id) });
}

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  if (body.confirm !== "DELETE") {
    return NextResponse.json({ error: "Type DELETE to confirm." }, { status: 400 });
  }

  const { data: profile } = await service.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!profile || (profile as Profile).role === "admin") {
    return NextResponse.json({ error: "Account not found." }, { status: 404 });
  }

  await banUser(id);
  const { error } = await service.from("profiles").update({
    deleted_at: new Date().toISOString(),
    status: "Cancelled",
  }).eq("id", id);
  if (error) return NextResponse.json({ error: "Unable to delete this account." }, { status: 500 });

  await writeAuditLog({
    actorId: auth.user.id,
    actorName: actorName(auth.profile, auth.user),
    targetId: id,
    targetName: (profile as Profile).full_name,
    action: "Account deleted",
    detail: "Account deleted, restorable for 30 days",
  });

  return NextResponse.json({ ok: true });
}
