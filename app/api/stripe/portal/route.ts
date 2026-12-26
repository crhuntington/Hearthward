import { NextResponse } from "next/server";
import { requireUser } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { requestOrigin } from "@/lib/admin-server";
import { getStripe, stripeErrorResponse } from "@/lib/stripe-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const stripe = getStripe();
    const service = createServiceSupabase();
    if (!service) return NextResponse.json({ error: "Billing service is not configured." }, { status: 503 });

    const { data } = await service.from("billing_customers").select("stripe_customer_id").eq("user_id", auth.user.id).maybeSingle();
    const customerId = data?.stripe_customer_id as string | undefined;
    if (!customerId) {
      return NextResponse.json({ error: "No Stripe customer is on file yet. Start a plan first." }, { status: 400 });
    }

    const origin = requestOrigin(request);
    const portal = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${origin}/dashboard`,
    });
    return NextResponse.json({ ok: true, url: portal.url });
  } catch (error) {
    const mapped = stripeErrorResponse(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
