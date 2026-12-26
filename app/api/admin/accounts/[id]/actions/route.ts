import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { generateTempPassword } from "@/lib/admin-setup";
import { actorName, requestOrigin, signOutUserEverywhere, writeAuditLog } from "@/lib/admin-server";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const body = await request.json().catch(() => ({}));
  const action = typeof body.action === "string" ? body.action : "";
  const superOnly = action === "set_temp_password" || action === "reset_2fa";
  const auth = await requireAdmin(request, { requireSuperAdmin: superOnly });
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const { id } = await context.params;
  const { data: profile } = await service.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!profile) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  const current = profile as Profile;
  const email = current.email;
  if (!email) return NextResponse.json({ error: "This account has no email." }, { status: 400 });

  const origin = requestOrigin(request);
  const actor = actorName(auth.profile, auth.user);

  if (action === "resend_invite") {
    const { error } = await service.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${origin}/create-password`,
      data: { full_name: current.full_name, role: current.role, phone: current.phone },
    });
    if (error) {
      const { createClient } = await import("@supabase/supabase-js");
      const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error: resetError } = await anon.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/create-password` });
      if (resetError) return NextResponse.json({ error: "Unable to resend the invite." }, { status: 400 });
    }
    await service.from("profiles").update({ setup_updated_at: new Date().toISOString() }).eq("id", id);
    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actor,
      targetId: id,
      targetName: current.full_name,
      action: "Invite resent",
      detail: `Invite sent to ${email}`,
    });
    return NextResponse.json({ ok: true, message: `Invite sent to ${email}` });
  }

  if (action === "send_reset_link") {
    const { createClient } = await import("@supabase/supabase-js");
    const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await anon.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/create-password` });
    if (error) return NextResponse.json({ error: "Unable to send the reset link." }, { status: 400 });
    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actor,
      targetId: id,
      targetName: current.full_name,
      action: "Password reset",
      detail: `Reset link sent to ${email}`,
    });
    return NextResponse.json({ ok: true, message: `Reset link sent to ${email}` });
  }

  if (action === "set_temp_password") {
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (!reason) return NextResponse.json({ error: "Add a reason for the log." }, { status: 400 });
    const temporaryPassword = generateTempPassword();
    if (temporaryPassword.length < 12) {
      return NextResponse.json({ error: "Unable to generate a temporary password." }, { status: 500 });
    }
    const { error } = await service.auth.admin.updateUserById(id, { password: temporaryPassword });
    if (error) return NextResponse.json({ error: "Unable to set a temporary password." }, { status: 400 });
    await service.from("profiles").update({
      must_change_password: true,
      setup_step: Math.max(current.setup_step ?? 0, 3),
      setup_updated_at: new Date().toISOString(),
    }).eq("id", id);
    await signOutUserEverywhere(id);
    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actor,
      targetId: id,
      targetName: current.full_name,
      action: "Temporary password",
      detail: `Temporary password set. Reason: ${reason}`,
    });
    return NextResponse.json({ ok: true, temporaryPassword });
  }

  if (action === "sign_out_all") {
    await signOutUserEverywhere(id);
    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actor,
      targetId: id,
      targetName: current.full_name,
      action: "Signed out",
      detail: "All devices signed out",
    });
    return NextResponse.json({ ok: true, message: "All devices signed out" });
  }

  if (action === "reset_2fa") {
    const verification = typeof body.verification_method === "string" ? body.verification_method.trim() : "";
    if (!verification) return NextResponse.json({ error: "Add how you verified them." }, { status: 400 });
    try {
      const listed = await service.auth.admin.mfa.listFactors({ userId: id });
      const factors = listed.data?.factors ?? [];
      for (const factor of factors) {
        await service.auth.admin.mfa.deleteFactor({ userId: id, id: factor.id });
      }
    } catch {
      // MFA may be unused on this project; still record the reset.
    }
    await service.from("profiles").update({ two_factor_enabled: false }).eq("id", id);
    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actor,
      targetId: id,
      targetName: current.full_name,
      action: "2FA reset",
      detail: `2FA reset. Verified by: ${verification}`,
    });
    return NextResponse.json({ ok: true, message: "2FA reset" });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
