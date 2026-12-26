import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import {
  actorName,
  loadAuthUser,
  mapAccount,
  nextAccountCode,
  requestOrigin,
  validateAccountInput,
  writeAuditLog,
} from "@/lib/admin-server";
import { defaultPlanForRole } from "@/lib/admin-setup";
import type { Home, Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const includeDeleted = new URL(request.url).searchParams.get("include_deleted") === "1";
  let query = service.from("profiles").select("*").neq("role", "admin").order("created_at", { ascending: false });
  if (!includeDeleted) query = query.is("deleted_at", null);

  const { data: profiles, error } = await query;
  if (error) return NextResponse.json({ error: "Unable to load accounts." }, { status: 500 });

  const list = (profiles ?? []) as Profile[];
  const ids = list.map((item) => item.id);
  const { data: homes } = ids.length ? await service.from("homes").select("*").in("owner_id", ids) : { data: [] };
  const { data: invites } = ids.length ? await service.from("agent_invites").select("agent_id").in("agent_id", ids) : { data: [] };
  const homeRows = (homes ?? []) as Home[];
  const inviteCounts = new Map<string, number>();
  for (const invite of invites ?? []) {
    const agentId = String(invite.agent_id);
    inviteCounts.set(agentId, (inviteCounts.get(agentId) ?? 0) + 1);
  }
  const byId = new Map(list.map((item) => [item.id, item]));

  const accounts = [];
  for (const profile of list) {
    if (includeDeleted && !profile.deleted_at) continue;
    if (includeDeleted && profile.deleted_at) {
      const age = Date.now() - new Date(profile.deleted_at).getTime();
      if (age > 30 * 86_400_000) continue;
    }
    const home = homeRows.find((item) => item.owner_id === profile.id) ?? null;
    const agent = home?.agent_id ? byId.get(home.agent_id) : null;
    const authUser = await loadAuthUser(profile.id);
    const mapped = mapAccount({
      profile,
      authUser,
      home,
      inviteCount: inviteCounts.get(profile.id) ?? 0,
      agentName: agent?.full_name ?? null,
    });
    if (mapped) accounts.push(mapped);
  }

  return NextResponse.json({ accounts, adminRole: auth.adminRole, isSuperAdmin: auth.isSuperAdmin });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const body = await request.json().catch(() => ({}));
  const parsed = validateAccountInput(body);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const origin = requestOrigin(request);
  const { data: invited, error: inviteError } = await service.auth.admin.inviteUserByEmail(parsed.email, {
    redirectTo: `${origin}/create-password`,
    data: { full_name: parsed.name, role: parsed.role, phone: parsed.phone },
  });
  if (inviteError || !invited.user) {
    return NextResponse.json({ error: inviteError?.message || "Unable to send the invite." }, { status: 400 });
  }

  const accountCode = await nextAccountCode(parsed.role);
  const now = new Date().toISOString();
  const { error: upsertError } = await service.from("profiles").upsert({
    id: invited.user.id,
    email: parsed.email,
    full_name: parsed.name,
    role: parsed.role,
    phone: parsed.phone,
    status: "Setting Up",
    setup_step: 1,
    setup_updated_at: now,
    plan: defaultPlanForRole(parsed.role),
    account_code: accountCode,
    referrer: "Unattributed",
    must_change_password: false,
    onboarding_completed: false,
  });
  if (upsertError) return NextResponse.json({ error: "Invite sent, but the account record could not be saved." }, { status: 500 });

  await writeAuditLog({
    actorId: auth.user.id,
    actorName: actorName(auth.profile, auth.user),
    targetId: invited.user.id,
    targetName: parsed.name,
    action: "Account created",
    detail: `${parsed.role} account created, invite sent`,
  });

  const { data: profile } = await service.from("profiles").select("*").eq("id", invited.user.id).maybeSingle();
  const mapped = profile
    ? mapAccount({ profile: profile as Profile, authUser: invited.user, home: null, inviteCount: 0, agentName: null })
    : null;

  return NextResponse.json({ ok: true, account: mapped });
}
