import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { getStripe, getWebhookSecret, stripeErrorResponse, stripeSandboxStatus } from "@/lib/stripe-server";
import { reconcileHomeownerCoverage } from "@/lib/coverage-server";
import {
  applyChargeRefund,
  cardFromCharge,
  findUserIdForCustomer,
  syncSubscription,
  upsertBillingCustomer,
  upsertInvoiceFromStripe,
  updateProfileBilling,
} from "@/lib/billing-sync";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function asId(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

async function reconcileCoverageForBillingUser(
  service: NonNullable<ReturnType<typeof createServiceSupabase>>,
  userId: string,
) {
  const { data: profile } = await service.from("profiles").select("id, role, account_code").eq("id", userId).maybeSingle();
  if (!profile) return;
  if (profile.role === "homeowner") {
    await reconcileHomeownerCoverage(service, userId);
    return;
  }
  if (profile.role === "agent") {
    const { data: homes } = await service.from("homes").select("owner_id").eq("agent_id", userId);
    const ownerIds = [...new Set((homes ?? []).map((home) => String(home.owner_id)).filter(Boolean))];
    for (const ownerId of ownerIds) {
      await reconcileHomeownerCoverage(service, ownerId);
    }
    return;
  }
  if (profile.role === "lender" && profile.account_code) {
    const { data: homes } = await service.from("homes").select("owner_id").eq("lender_toft_id", profile.account_code).eq("lender_connected", true);
    const ownerIds = [...new Set((homes ?? []).map((home) => String(home.owner_id)).filter(Boolean))];
    for (const ownerId of ownerIds) {
      await reconcileHomeownerCoverage(service, ownerId);
    }
  }
}

export async function POST(request: Request) {
  const sandbox = stripeSandboxStatus();
  if (sandbox.liveKeyDetected) {
    return NextResponse.json({ error: sandbox.error }, { status: 400 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing stripe-signature header." }, { status: 400 });

  let event: Stripe.Event;
  try {
    const stripe = getStripe();
    event = stripe.webhooks.constructEvent(rawBody, signature, getWebhookSecret());
  } catch (error) {
    const mapped = stripeErrorResponse(error);
    const message = error instanceof Error && mapped.status === 500 ? "Invalid Stripe webhook signature." : mapped.message;
    return NextResponse.json({ error: message }, { status: mapped.status === 500 ? 400 : mapped.status });
  }

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Billing service is not configured." }, { status: 503 });

  const { data: existing } = await service.from("stripe_events").select("event_id").eq("event_id", event.id).maybeSingle();
  if (existing) return NextResponse.json({ ok: true, duplicate: true });

  const { error: insertError } = await service.from("stripe_events").insert({
    event_id: event.id,
    event_type: event.type,
  });
  if (insertError) {
    if (insertError.code === "23505") return NextResponse.json({ ok: true, duplicate: true });
    return NextResponse.json({ error: "Unable to record Stripe event." }, { status: 500 });
  }

  try {
    const stripe = getStripe();
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.metadata?.user_id || session.client_reference_id || null;
        const customerId = asId(session.customer);
        const subscriptionId = asId(session.subscription);
        if (userId) {
          await upsertBillingCustomer(service, {
            userId,
            stripeCustomerId: customerId,
            stripeSubscriptionId: subscriptionId,
            plan: session.metadata?.plan || null,
            status: "incomplete",
          });
        }
        if (subscriptionId) {
          const subscription = await stripe.subscriptions.retrieve(subscriptionId);
          await syncSubscription(service, subscription, userId);
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated": {
        const subscription = event.data.object as Stripe.Subscription;
        await syncSubscription(service, subscription);
        const userId = await findUserIdForCustomer(service, asId(subscription.customer), subscription.metadata?.user_id || null);
        if (userId) await reconcileCoverageForBillingUser(service, userId);
        break;
      }
      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        await syncSubscription(service, subscription);
        const userId = await findUserIdForCustomer(service, asId(subscription.customer), subscription.metadata?.user_id || null);
        if (userId) await updateProfileBilling(service, userId, subscription.metadata?.plan || null, "canceled");
        if (userId) await reconcileCoverageForBillingUser(service, userId);
        break;
      }
      case "invoice.paid": {
        const invoice = event.data.object as Stripe.Invoice;
        const chargeId = asId((invoice as unknown as { charge?: string | { id: string } | null }).charge);
        const card = await cardFromCharge(stripe, chargeId);
        const result = await upsertInvoiceFromStripe(service, invoice, {
          status: "paid",
          cardBrand: card.brand,
          cardLast4: card.last4,
        });
        if (result.userId) {
          await updateProfileBilling(service, result.userId, invoice.metadata?.plan || null, "active");
        }
        break;
      }
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const reason =
          invoice.last_finalization_error?.message ||
          (invoice as unknown as { last_payment_error?: { message?: string } }).last_payment_error?.message ||
          "Payment failed";
        const result = await upsertInvoiceFromStripe(service, invoice, {
          status: "failed",
          failureReason: reason,
        });
        if (result.userId) {
          await updateProfileBilling(service, result.userId, invoice.metadata?.plan || null, "past_due");
        }
        break;
      }
      case "charge.refunded": {
        await applyChargeRefund(service, event.data.object as Stripe.Charge);
        break;
      }
      default:
        break;
    }
  } catch {
    await service.from("stripe_events").delete().eq("event_id", event.id);
    return NextResponse.json({ error: "Unable to process Stripe event." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
