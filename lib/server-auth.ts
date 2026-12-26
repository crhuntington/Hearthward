import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { createServerSupabase } from "@/lib/supabase/server";
import { getSupabaseAnonKey, getSupabaseUrl, isSupabaseConfigured } from "@/lib/supabase/config";
import type { Profile } from "@/lib/types";

export type AdminAuthSuccess = {
  ok: true;
  user: User;
  profile: Profile;
};

export type AdminAuthFailure = {
  ok: false;
  status: 401 | 403;
  error: string;
};

export type AdminAuthResult = AdminAuthSuccess | AdminAuthFailure;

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

export async function requireAdmin(request?: Request): Promise<AdminAuthResult> {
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

  return { ok: true, user, profile: typed };
}
