import { BILLING_PLANS, displayPlanName, formatUsdFromCents, isBillingPlanKey, type BillingPlanKey } from "@/lib/billing-plans";
import type { AdminInvoice } from "@/lib/admin-store";
import type { Profile } from "@/lib/types";

export type BillingCustomerRow = {
  user_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  plan: string | null;
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  card_brand: string | null;
  card_last4: string | null;
  updated_at: string;
};

export type BillingInvoiceRow = {
  id: string;
  stripe_invoice_id: string;
  stripe_charge_id: string | null;
  stripe_payment_intent_id: string | null;
  user_id: string | null;
  plan: string | null;
  amount_cents: number;
  amount_refunded_cents: number;
  status: string;
  card_brand: string | null;
  card_last4: string | null;
  failure_reason: string | null;
  hosted_invoice_url: string | null;
  created_at: string;
};

export function invoiceStatusLabel(status: string, amountRefunded: number, amount: number): AdminInvoice["status"] {
  const value = status.toLowerCase();
  if (value === "refunded" || (amount > 0 && amountRefunded >= amount)) return "Refunded";
  if (value === "failed" || value === "open" || value === "uncollectible") return "Failed";
  if (value === "paid") return "Paid";
  if (value === "retrying") return "Retrying";
  if (value === "credited") return "Credited";
  return status === "Paid" || status === "Failed" || status === "Refunded" ? status : "Paid";
}

export function roleType(role: string | null | undefined): AdminInvoice["type"] {
  if (role === "agent") return "Agent";
  if (role === "lender") return "Lender";
  return "Homeowner";
}

export function planLabel(plan: string | null | undefined): string {
  if (!plan) return "—";
  if (isBillingPlanKey(plan)) return BILLING_PLANS[plan].label;
  return plan;
}

export function mapInvoiceRow(
  row: BillingInvoiceRow,
  profile: Pick<Profile, "full_name" | "email" | "role"> | null,
): AdminInvoice {
  const created = new Date(row.created_at);
  const date = Number.isFinite(created.getTime())
    ? created.toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : "—";
  const card = row.card_brand && row.card_last4 ? `${row.card_brand} ···· ${row.card_last4}` : row.card_last4 ? `···· ${row.card_last4}` : "";
  return {
    id: row.id,
    date,
    customer: profile?.full_name || profile?.email || "Customer",
    email: profile?.email || "",
    customerId: row.user_id || undefined,
    type: roleType(profile?.role),
    plan: planLabel(row.plan),
    amount: formatUsdFromCents(row.amount_cents),
    amountCents: row.amount_cents,
    amountRefundedCents: row.amount_refunded_cents,
    status: invoiceStatusLabel(row.status, row.amount_refunded_cents, row.amount_cents),
    stripeId: row.stripe_invoice_id,
    card,
    cardBrand: row.card_brand || undefined,
    cardLast4: row.card_last4 || undefined,
    createdAt: row.created_at,
    failureReason: row.failure_reason || undefined,
    hostedInvoiceUrl: row.hosted_invoice_url || undefined,
    chargeId: row.stripe_charge_id || undefined,
    paymentIntentId: row.stripe_payment_intent_id || undefined,
  };
}

export function profilePlanFromKey(planKey: string | null | undefined): string | null {
  if (!planKey || !isBillingPlanKey(planKey)) return planKey ?? null;
  return displayPlanName(BILLING_PLANS[planKey as BillingPlanKey]);
}

export function profileStatusFromStripe(status: string | null | undefined): string {
  const value = (status || "").toLowerCase();
  if (value === "trialing" || value === "trial") return "Trial";
  if (value === "active") return "Active";
  if (value === "past_due" || value === "unpaid" || value === "incomplete") return "Past Due";
  if (value === "canceled" || value === "cancelled" || value === "incomplete_expired") return "Cancelled";
  if (value === "paused") return "Suspended";
  return "Active";
}
