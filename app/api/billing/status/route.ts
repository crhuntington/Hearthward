import { NextResponse } from "next/server";
import { requireUser } from "@/lib/server-auth";
import { stripeSandboxStatus } from "@/lib/stripe-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const sandbox = stripeSandboxStatus();
  const [{ data: customer }, { data: invoices }] = await Promise.all([
    auth.supabase.from("billing_customers").select("*").eq("user_id", auth.user.id).maybeSingle(),
    auth.supabase.from("billing_invoices").select("*").eq("user_id", auth.user.id).order("created_at", { ascending: false }),
  ]);

  return NextResponse.json({
    ok: true,
    customer: customer ?? null,
    invoices: invoices ?? [],
    stripeConfigured: sandbox.configured,
    sandbox: true,
    liveKeyDetected: sandbox.liveKeyDetected,
    sandboxError: sandbox.error,
    plan: auth.profile.plan ?? null,
    status: auth.profile.status ?? null,
    role: auth.profile.role,
  });
}
