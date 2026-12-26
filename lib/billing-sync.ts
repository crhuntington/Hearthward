import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { profilePlanFromKey, profileStatusFromStripe } from "@/lib/billing-map";
import { planKeyFromPriceId } from "@/lib/stripe-server";

function asId(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

function cardFromUnknown(source: unknown): { brand: string | null; last4: string | null } {
  if (!source || typeof source !== "object") return { brand: null, last4: null };
  const record = source as Record<string, unknown>;
  const card = (record.card && typeof record.card === "object" ? record.card : record) as Record<string, unknown>;
  const brand = typeof card.brand === "string" ? card.brand : null;
  const last4 = typeof card.last4 === "string" ? card.last4 : null;
  return { brand, last4 };
}

export async function findUserIdForCustomer(
  service: SupabaseClient,
  customerId: string | null,
  fallbackUserId?: string | null,
): Promise<string | null> {
  if (fallbackUserId) return fallbackUserId;
  if (!customerId) return null;
  const { data } = await service.from("billing_customers").select("user_id").eq("stripe_customer_id", customerId).maybeSingle();
  return data?.user_id ?? null;
}

export async function upsertBillingCustomer(
  service: SupabaseClient,
  input: {
    userId: string;
    stripeCustomerId?: string | null;
    stripeSubscriptionId?: string | null;
    plan?: string | null;
    status?: string | null;
    currentPeriodEnd?: string | null;
    cancelAtPeriodEnd?: boolean;
    cardBrand?: string | null;
    cardLast4?: string | null;
  },
) {
  const patch: Record<string, unknown> = {
    user_id: input.userId,
    updated_at: new Date().toISOString(),
  };
  if (input.stripeCustomerId !== undefined) patch.stripe_customer_id = input.stripeCustomerId;
  if (input.stripeSubscriptionId !== undefined) patch.stripe_subscription_id = input.stripeSubscriptionId;
  if (input.plan !== undefined) patch.plan = input.plan;
  if (input.status !== undefined) patch.status = input.status;
  if (input.currentPeriodEnd !== undefined) patch.current_period_end = input.currentPeriodEnd;
  if (input.cancelAtPeriodEnd !== undefined) patch.cancel_at_period_end = input.cancelAtPeriodEnd;
  if (input.cardBrand !== undefined) patch.card_brand = input.cardBrand;
  if (input.cardLast4 !== undefined) patch.card_last4 = input.cardLast4;

  const { error } = await service.from("billing_customers").upsert(patch, { onConflict: "user_id" });
  if (error) throw error;
}

export async function updateProfileBilling(
  service: SupabaseClient,
  userId: string,
  planKey: string | null | undefined,
  stripeStatus: string | null | undefined,
) {
  const patch: Record<string, unknown> = {};
  const plan = profilePlanFromKey(planKey);
  if (plan) patch.plan = plan;
  if (stripeStatus) patch.status = profileStatusFromStripe(stripeStatus);
  if (!Object.keys(patch).length) return;
  const { error } = await service.from("profiles").update(patch).eq("id", userId);
  if (error) throw error;
}

export function planKeyFromSubscription(subscription: Stripe.Subscription): string | null {
  const meta = subscription.metadata?.plan;
  if (meta) return meta;
  const priceId = subscription.items.data[0]?.price?.id;
  return planKeyFromPriceId(priceId);
}

export async function syncSubscription(
  service: SupabaseClient,
  subscription: Stripe.Subscription,
  fallbackUserId?: string | null,
) {
  const customerId = asId(subscription.customer);
  const userId = await findUserIdForCustomer(service, customerId, fallbackUserId || subscription.metadata?.user_id || null);
  if (!userId) return;
  const planKey = planKeyFromSubscription(subscription);
  const periodEnd = subscription.items.data[0]?.current_period_end ?? (subscription as unknown as { current_period_end?: number }).current_period_end;
  await upsertBillingCustomer(service, {
    userId,
    stripeCustomerId: customerId,
    stripeSubscriptionId: subscription.id,
    plan: planKey,
    status: subscription.status,
    currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
  });
  await updateProfileBilling(service, userId, planKey, subscription.status);
}

export async function upsertInvoiceFromStripe(
  service: SupabaseClient,
  invoice: Stripe.Invoice,
  extras?: { status?: string; failureReason?: string | null; cardBrand?: string | null; cardLast4?: string | null },
) {
  const customerId = asId(invoice.customer);
  const userId = await findUserIdForCustomer(
    service,
    customerId,
    invoice.metadata?.user_id || invoice.parent?.subscription_details?.metadata?.user_id || null,
  );
  const chargeId = asId((invoice as unknown as { charge?: string | { id: string } | null }).charge);
  const paymentIntentId = asId((invoice as unknown as { payment_intent?: string | { id: string } | null }).payment_intent);
  const priceId = invoice.lines?.data[0]?.pricing?.price_details?.price
    ? String(invoice.lines.data[0].pricing.price_details.price)
    : null;
  const planKey =
    invoice.metadata?.plan ||
    invoice.parent?.subscription_details?.metadata?.plan ||
    planKeyFromPriceId(priceId) ||
    null;
  const amount = invoice.amount_paid || invoice.amount_due || invoice.total || 0;
  const refunded = (invoice as unknown as { amount_refunded?: number }).amount_refunded ?? 0;
  const status = extras?.status || (invoice.status === "paid" ? "paid" : invoice.status === "open" ? "failed" : invoice.status || "open");

  const row = {
    stripe_invoice_id: invoice.id,
    stripe_charge_id: chargeId,
    stripe_payment_intent_id: paymentIntentId,
    user_id: userId,
    plan: planKey,
    amount_cents: amount,
    amount_refunded_cents: refunded,
    status,
    card_brand: extras?.cardBrand ?? null,
    card_last4: extras?.cardLast4 ?? null,
    failure_reason: extras?.failureReason ?? null,
    hosted_invoice_url: invoice.hosted_invoice_url ?? null,
  };

  const { error } = await service.from("billing_invoices").upsert(row, { onConflict: "stripe_invoice_id" });
  if (error) throw error;

  if (userId && (extras?.cardBrand || extras?.cardLast4)) {
    await upsertBillingCustomer(service, {
      userId,
      stripeCustomerId: customerId,
      cardBrand: extras.cardBrand ?? null,
      cardLast4: extras.cardLast4 ?? null,
    });
  }

  return { userId, customerId };
}

export async function cardFromCharge(stripe: Stripe, chargeId: string | null): Promise<{ brand: string | null; last4: string | null }> {
  if (!chargeId) return { brand: null, last4: null };
  try {
    const charge = await stripe.charges.retrieve(chargeId);
    return cardFromUnknown(charge.payment_method_details);
  } catch {
    return { brand: null, last4: null };
  }
}

export async function applyChargeRefund(service: SupabaseClient, charge: Stripe.Charge) {
  const invoiceId = asId((charge as unknown as { invoice?: string | { id: string } | null }).invoice);
  const refunded = charge.amount_refunded ?? 0;
  if (invoiceId) {
    const { data } = await service.from("billing_invoices").select("*").eq("stripe_invoice_id", invoiceId).maybeSingle();
    if (data) {
      const fully = refunded >= (data.amount_cents ?? charge.amount ?? 0);
      await service
        .from("billing_invoices")
        .update({
          amount_refunded_cents: refunded,
          status: fully ? "refunded" : data.status,
          stripe_charge_id: charge.id,
        })
        .eq("id", data.id);
      return;
    }
  }
  if (charge.id) {
    const { data } = await service.from("billing_invoices").select("*").eq("stripe_charge_id", charge.id).maybeSingle();
    if (data) {
      const fully = refunded >= (data.amount_cents ?? charge.amount ?? 0);
      await service
        .from("billing_invoices")
        .update({
          amount_refunded_cents: refunded,
          status: fully ? "refunded" : data.status,
        })
        .eq("id", data.id);
    }
  }
}
