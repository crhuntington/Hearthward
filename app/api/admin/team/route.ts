import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { actorName, loadAuthUser, requestOrigin, writeAuditLog } from "@/lib/admin-server";
import { isValidEmail } from "@/lib/password";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

function teamRoleLabel(role: string | null | undefined) {
  return role === "cs_rep" ? "CS Rep" : "Super Admin";
}

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const { data: profiles, error } = await service.from("profiles").select("*").eq("role", "admin").is("deleted_at", null);
  if (error) return NextResponse.json({ error: "Unable to load the admin team." }, { status: 500 });

  const { data: roles } = await service.from("admin_roles").select("user_id, role");
  const roleMap = new Map((roles ?? []).map((row) => [String(row.user_id), String(row.role)]));

  const team = [];
  for (const profile of (profiles ?? []) as Profile[]) {
    const authUser = await loadAuthUser(profile.id);
    team.push({
      id: profile.id,
      name: profile.full_name || profile.email || "Admin",
      email: profile.email || "",
      role: teamRoleLabel(roleMap.get(profile.id)),
      adminRole: roleMap.get(profile.id) === "cs_rep" ? "cs_rep" : "super_admin",
      status: profile.status === "Suspended" ? "Suspended" : profile.status === "Setting Up" ? "Setting Up" : "Active",
      lastLogin: authUser?.last_sign_in_at
        ? new Date(authUser.last_sign_in_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })
        : "Never",
    });
  }

  return NextResponse.json({ team, adminRole: auth.adminRole, isSuperAdmin: auth.isSuperAdmin });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request, { requireSuperAdmin: true });
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const body = await request.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = body.role === "super_admin" || body.role === "Super Admin" ? "super_admin" : "cs_rep";
  if (!name) return NextResponse.json({ error: "Enter a name." }, { status: 400 });
  if (!isValidEmail(email)) return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });

  const origin = requestOrigin(request);
  const { data: invited, error: inviteError } = await service.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${origin}/create-password`,
    data: { full_name: name, role: "admin" },
  });
  if (inviteError || !invited.user) {
    return NextResponse.json({ error: inviteError?.message || "Unable to invite this admin." }, { status: 400 });
  }

  await service.from("profiles").upsert({
    id: invited.user.id,
    email,
    full_name: name,
    role: "admin",
    status: "Setting Up",
    setup_step: 1,
    onboarding_completed: true,
  });
  await service.from("admin_roles").upsert({
    user_id: invited.user.id,
    role,
    updated_at: new Date().toISOString(),
  });

  await writeAuditLog({
    actorId: auth.user.id,
    actorName: actorName(auth.profile, auth.user),
    targetId: invited.user.id,
    targetName: name,
    action: "Admin added",
    detail: `Admin invited: ${teamRoleLabel(role)}`,
  });

  return NextResponse.json({ ok: true });
}
