import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabase } from "@/lib/supabase/server";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { getSupabaseAnonKey, getSupabaseUrl, isSupabaseConfigured } from "@/lib/supabase/config";
import { MIN_PASSWORD_LENGTH, passwordMeetsMinimum } from "@/lib/password";
import { writeAuditLog } from "@/lib/admin-server";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Sign in with a real account to change your password." }, { status: 401 });
  }

  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user?.email) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
  if (!currentPassword) return NextResponse.json({ error: "Enter your current password." }, { status: 400 });
  if (!passwordMeetsMinimum(newPassword) || newPassword.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json({ error: `Use at least ${MIN_PASSWORD_LENGTH} characters.` }, { status: 400 });
  }
  if (newPassword === currentPassword) {
    return NextResponse.json({ error: "Choose a different password." }, { status: 400 });
  }

  const url = getSupabaseUrl();
  const anon = getSupabaseAnonKey();
  if (!url || !anon) return NextResponse.json({ error: "Auth is not configured." }, { status: 503 });

  const verifier = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: verifyError } = await verifier.auth.signInWithPassword({
    email: authData.user.email,
    password: currentPassword,
  });
  if (verifyError) return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });

  const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 400 });

  try {
    await supabase.auth.signOut({ scope: "others" });
  } catch {
    // Other sessions may already be gone.
  }

  const service = createServiceSupabase();
  if (service) {
    await service.from("profiles").update({ must_change_password: false }).eq("id", authData.user.id);
  }

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", authData.user.id).maybeSingle();
  await writeAuditLog({
    actorId: authData.user.id,
    actorName: (profile as Profile | null)?.full_name || authData.user.email,
    targetId: authData.user.id,
    targetName: (profile as Profile | null)?.full_name || authData.user.email,
    action: "Password changed",
    detail: "Changed own password",
  });

  return NextResponse.json({ ok: true, message: "Password updated. Other devices signed out." });
}
