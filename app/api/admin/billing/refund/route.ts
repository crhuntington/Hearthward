import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { actorName, writeAuditLog } from "@/lib/admin-server";
import { getStripe, stripeErrorResponse } from "@/lib/stripe-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireAdmin(request, { requireSuperAdmin: true });
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => ({}));
  const invoiceId = typeof body.invoiceId === "string" ? body.invoiceId : "";
  const amountCents = Number(body.amount_cents);
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!invoiceId) return NextResponse.json({ error: "Invoice is required." }, { status: 400 });
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    return NextResponse.json({ error: "Refund amount must be greater than 0." }, { status: 400 });
  }
  if (!reason) return NextResponse.json({ error: "Add a refund reason." }, { status: 400 });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const { data: invoice } = await service.from("billing_invoices").select("*").eq("id", invoiceId).maybeSingle();
  if (!invoice) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });

  const remaining = Number(invoice.amount_cents) - Number(invoice.amount_refunded_cents || 0);
  if (amountCents > remaining) {
    return NextResponse.json({ error: "Refund cannot exceed the remaining refundable amount." }, { status: 400 });
  }

  try {
    const stripe = getStripe();
    let chargeId = invoice.stripe_charge_id as string | null;
    let paymentIntentId = invoice.stripe_payment_intent_id as string | null;
    if (!chargeId && !paymentIntentId && invoice.stripe_invoice_id) {
      const stripeInvoice = await stripe.invoices.retrieve(invoice.stripe_invoice_id);
      const raw = stripeInvoice as unknown as { charge?: string | { id: string } | null; payment_intent?: string | { id: string } | null };
      chargeId = typeof raw.charge === "string" ? raw.charge : raw.charge?.id ?? null;
      paymentIntentId = typeof raw.payment_intent === "string" ? raw.payment_intent : raw.payment_intent?.id ?? null;
    }
    if (!chargeId && !paymentIntentId) {
      return NextResponse.json({ error: "This invoice has no Stripe charge to refund." }, { status: 400 });
    }

    const idempotencyKey = `refund_${invoiceId}_${amountCents}_${invoice.amount_refunded_cents || 0}`;
    await stripe.refunds.create(
      {
        amount: amountCents,
        reason: "requested_by_customer",
        metadata: { invoice_id: invoiceId, admin_reason: reason },
        ...(chargeId ? { charge: chargeId } : { payment_intent: paymentIntentId! }),
      },
      { idempotencyKey },
    );

    const nextRefunded = Number(invoice.amount_refunded_cents || 0) + amountCents;
    const fully = nextRefunded >= Number(invoice.amount_cents);
    await service
      .from("billing_invoices")
      .update({
        amount_refunded_cents: nextRefunded,
        status: fully ? "refunded" : invoice.status,
        stripe_charge_id: chargeId,
        stripe_payment_intent_id: paymentIntentId,
      })
      .eq("id", invoiceId);

    const { data: profile } = invoice.user_id
      ? await service.from("profiles").select("full_name").eq("id", invoice.user_id).maybeSingle()
      : { data: null };

    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actorName(auth.profile, auth.user),
      targetId: invoice.user_id,
      targetName: profile?.full_name ?? invoice.stripe_invoice_id,
      action: "Refund",
      detail: `Refunded ${amountCents} cents on ${invoice.stripe_invoice_id}. Reason: ${reason}`,
    });

    return NextResponse.json({ ok: true, amount_refunded_cents: nextRefunded, status: fully ? "refunded" : invoice.status });
  } catch (error) {
    const mapped = stripeErrorResponse(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
