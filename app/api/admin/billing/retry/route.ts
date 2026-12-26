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
  const invoiceId = typeof body.invoiceId === "string" ? body.invoiceId : "";
  if (!invoiceId) return NextResponse.json({ error: "Invoice is required." }, { status: 400 });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });
  const { data: invoice } = await service.from("billing_invoices").select("*").eq("id", invoiceId).maybeSingle();
  if (!invoice) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  if (!invoice.stripe_invoice_id) return NextResponse.json({ error: "This invoice has no Stripe ID." }, { status: 400 });

  try {
    const stripe = getStripe();
    const paid = await stripe.invoices.pay(invoice.stripe_invoice_id);
    await service
      .from("billing_invoices")
      .update({
        status: paid.status === "paid" ? "paid" : invoice.status,
        failure_reason: paid.status === "paid" ? null : invoice.failure_reason,
      })
      .eq("id", invoiceId);

    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actorName(auth.profile, auth.user),
      targetId: invoice.user_id,
      targetName: invoice.stripe_invoice_id,
      action: "Payment retried",
      detail: `Retried ${invoice.stripe_invoice_id}`,
    });
    return NextResponse.json({ ok: true, status: paid.status });
  } catch (error) {
    const mapped = stripeErrorResponse(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
