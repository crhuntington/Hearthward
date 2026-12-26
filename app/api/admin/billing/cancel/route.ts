import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { actorName, writeAuditLog } from "@/lib/admin-server";
import { getStripe, stripeErrorResponse } from "@/lib/stripe-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => ({}));
  const userId = typeof body.userId === "string" ? body.userId : "";
  if (!userId) return NextResponse.json({ error: "Customer is required." }, { status: 400 });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });
  const { data: customer } = await service.from("billing_customers").select("*").eq("user_id", userId).maybeSingle();
  if (!customer?.stripe_subscription_id) {
    return NextResponse.json({ error: "This customer has no Stripe subscription." }, { status: 400 });
  }

  try {
    const stripe = getStripe();
    await stripe.subscriptions.update(customer.stripe_subscription_id, { cancel_at_period_end: true });
    await service
      .from("billing_customers")
      .update({ cancel_at_period_end: true, updated_at: new Date().toISOString() })
      .eq("user_id", userId);

    const { data: profile } = await service.from("profiles").select("full_name, email").eq("id", userId).maybeSingle();
    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actorName(auth.profile, auth.user),
      targetId: userId,
      targetName: profile?.full_name ?? profile?.email ?? userId,
      action: "Subscription cancel scheduled",
      detail: "cancel_at_period_end set to true",
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const mapped = stripeErrorResponse(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
