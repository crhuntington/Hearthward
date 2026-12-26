import { NextResponse } from "next/server";
import { requireUser } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { requestOrigin } from "@/lib/admin-server";
import { getStripe, requireCheckoutPlan, stripeErrorResponse } from "@/lib/stripe-server";
import { upsertBillingCustomer } from "@/lib/billing-sync";
import type { BillingRole } from "@/lib/billing-plans";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const role = auth.profile.role;
  if (role !== "homeowner" && role !== "agent" && role !== "lender") {
    return NextResponse.json({ error: "Billing is available for homeowner, agent, and lender accounts." }, { status: 403 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const plan = requireCheckoutPlan(body.plan);
    if (plan.role !== (role as BillingRole)) {
      return NextResponse.json({ error: "That plan is not available for this account." }, { status: 400 });
    }

    const stripe = getStripe();
    const service = createServiceSupabase();
    if (!service) return NextResponse.json({ error: "Billing service is not configured." }, { status: 503 });

    const { data: existing } = await service.from("billing_customers").select("*").eq("user_id", auth.user.id).maybeSingle();
    let customerId = existing?.stripe_customer_id as string | undefined;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: auth.profile.email || auth.user.email || undefined,
        name: auth.profile.full_name || undefined,
        metadata: { user_id: auth.user.id },
      });
      customerId = customer.id;
      await upsertBillingCustomer(service, {
        userId: auth.user.id,
        stripeCustomerId: customerId,
        plan: plan.key,
        status: existing?.status || "inactive",
      });
    }

    const origin = requestOrigin(request);
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price: plan.priceId!, quantity: 1 }],
      success_url: `${origin}/dashboard?billing=success`,
      cancel_url: `${origin}/dashboard?billing=cancel`,
      client_reference_id: auth.user.id,
      metadata: { user_id: auth.user.id, plan: plan.key },
      subscription_data: {
        metadata: { user_id: auth.user.id, plan: plan.key },
        ...(plan.trialDays > 0 ? { trial_period_days: plan.trialDays } : {}),
      },
    });

    if (!session.url) return NextResponse.json({ error: "Unable to start checkout." }, { status: 500 });
    return NextResponse.json({ ok: true, url: session.url });
  } catch (error) {
    const mapped = stripeErrorResponse(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
