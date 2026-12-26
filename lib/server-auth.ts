import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { createServerSupabase } from "@/lib/supabase/server";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { getSupabaseAnonKey, getSupabaseUrl, isSupabaseConfigured } from "@/lib/supabase/config";
import type { Profile } from "@/lib/types";

export type AdminTeamRole = "super_admin" | "cs_rep";

export type AdminAuthSuccess = {
  ok: true;
  user: User;
  profile: Profile;
  adminRole: AdminTeamRole;
  isSuperAdmin: boolean;
};

export type AdminAuthFailure = {
  ok: false;
  status: 401 | 403;
  error: string;
};

export type AdminAuthResult = AdminAuthSuccess | AdminAuthFailure;

export type RequireAdminOptions = {
  requireSuperAdmin?: boolean;
};

export type UserAuthSuccess = {
  ok: true;
  user: User;
  profile: Profile;
  supabase: SupabaseClient | NonNullable<Awaited<ReturnType<typeof createServerSupabase>>>;
};

export type UserAuthResult = UserAuthSuccess | AdminAuthFailure;

function bearerToken(request?: Request): string | null {
  const header = request?.headers.get("authorization") ?? request?.headers.get("Authorization");
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

async function clientFromBearer(token: string): Promise<{ user: User; supabase: SupabaseClient } | null> {
  const url = getSupabaseUrl();
  const anon = getSupabaseAnonKey();
  if (!url || !anon) return null;

  const supabase = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return { user: data.user, supabase };
}

async function resolveAdminRole(userId: string, userClient: SupabaseClient): Promise<AdminTeamRole> {
  const service = createServiceSupabase();
  const reader = service ?? userClient;
  const { data } = await reader.from("admin_roles").select("role").eq("user_id", userId).maybeSingle();
  if (data?.role === "cs_rep") return "cs_rep";
  return "super_admin";
}

export async function requireUser(request?: Request): Promise<UserAuthResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, status: 401, error: "Not signed in." };
  }

  const token = bearerToken(request);
  let user: User | null = null;
  let supabase: SupabaseClient | Awaited<ReturnType<typeof createServerSupabase>> = null;

  if (token) {
    const bearer = await clientFromBearer(token);
    if (!bearer) return { ok: false, status: 401, error: "Not signed in." };
    user = bearer.user;
    supabase = bearer.supabase;
  } else {
    supabase = await createServerSupabase();
    if (!supabase) return { ok: false, status: 401, error: "Not signed in." };
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return { ok: false, status: 401, error: "Not signed in." };
    user = data.user;
  }

  const { data: profile, error: profileError } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (profileError || !profile) {
    return { ok: false, status: 403, error: "Account profile required." };
  }

  const typed = profile as Profile;
  if (typed.deleted_at) {
    return { ok: false, status: 403, error: "Account profile required." };
  }

  return { ok: true, user, profile: typed, supabase };
}

export async function requireRole(request: Request | undefined, role: Profile["role"]): Promise<UserAuthResult> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth;
  if (auth.profile.role !== role) {
    return { ok: false, status: 403, error: `${role[0].toUpperCase()}${role.slice(1)} access required.` };
  }
  return auth;
}

export async function requireAgent(request?: Request): Promise<UserAuthResult> {
  return requireRole(request, "agent");
}

export async function requireHomeowner(request?: Request): Promise<UserAuthResult> {
  return requireRole(request, "homeowner");
}

export async function requireAdmin(request?: Request, options?: RequireAdminOptions): Promise<AdminAuthResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, status: 401, error: "Not signed in." };
  }

  const token = bearerToken(request);
  let user: User | null = null;
  let supabase: SupabaseClient | Awaited<ReturnType<typeof createServerSupabase>> = null;

  if (token) {
    const bearer = await clientFromBearer(token);
    if (!bearer) return { ok: false, status: 401, error: "Not signed in." };
    user = bearer.user;
    supabase = bearer.supabase;
  } else {
    supabase = await createServerSupabase();
    if (!supabase) return { ok: false, status: 401, error: "Not signed in." };
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return { ok: false, status: 401, error: "Not signed in." };
    user = data.user;
  }

  const { data: profile, error: profileError } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();

  if (profileError || !profile) {
    return { ok: false, status: 403, error: "Admin access required." };
  }

  const typed = profile as Profile;
  if (typed.role !== "admin") {
    return { ok: false, status: 403, error: "Admin access required." };
  }

  if (typed.deleted_at) {
    return { ok: false, status: 403, error: "Admin access required." };
  }

  const adminRole = await resolveAdminRole(user.id, supabase);
  const isSuperAdmin = adminRole === "super_admin";

  if (options?.requireSuperAdmin && !isSuperAdmin) {
    return { ok: false, status: 403, error: "Super Admin access required." };
  }

  return { ok: true, user, profile: typed, adminRole, isSuperAdmin };
}
