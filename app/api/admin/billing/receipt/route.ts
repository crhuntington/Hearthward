import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { actorName, writeAuditLog } from "@/lib/admin-server";
import { getStripe, stripeErrorResponse, stripeSandboxStatus } from "@/lib/stripe-server";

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

  try {
    let url = invoice.hosted_invoice_url as string | null;
    const sandbox = stripeSandboxStatus();
    if (!url && invoice.stripe_invoice_id && sandbox.configured) {
      const stripe = getStripe();
      const stripeInvoice = await stripe.invoices.retrieve(invoice.stripe_invoice_id);
      url = stripeInvoice.hosted_invoice_url ?? null;
      if (url) {
        await service.from("billing_invoices").update({ hosted_invoice_url: url }).eq("id", invoiceId);
      }
    }
    if (!url) return NextResponse.json({ error: "No receipt is available for this invoice." }, { status: 400 });

    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actorName(auth.profile, auth.user),
      targetId: invoice.user_id,
      targetName: invoice.stripe_invoice_id,
      action: "Receipt sent",
      detail: `Receipt URL for ${invoice.stripe_invoice_id}`,
    });
    return NextResponse.json({ ok: true, url });
  } catch (error) {
    const mapped = stripeErrorResponse(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
