import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { actorName, writeAuditLog } from "@/lib/admin-server";
import { getStripe, stripeErrorResponse, stripeSandboxStatus } from "@/lib/stripe-server";
import { mapInvoiceRow, type BillingCustomerRow, type BillingInvoiceRow } from "@/lib/billing-map";
import type { Profile } from "@/lib/types";

export async function loadAdminBillingPayload() {
  const service = createServiceSupabase();
  if (!service) return { error: "Admin service is not configured.", status: 503 as const };

  const [{ data: customers, error: customerError }, { data: invoices, error: invoiceError }, { data: profiles }] = await Promise.all([
    service.from("billing_customers").select("*"),
    service.from("billing_invoices").select("*").order("created_at", { ascending: false }),
    service.from("profiles").select("id, full_name, email, role, plan, status"),
  ]);

  if (customerError || invoiceError) {
    return { error: "Unable to load billing records.", status: 500 as const };
  }

  const profileMap = new Map((profiles ?? []).map((item) => [item.id, item as Profile]));
  const sandbox = stripeSandboxStatus();
  return {
    customers: ((customers ?? []) as BillingCustomerRow[]).map((row) => ({
      ...row,
      name: profileMap.get(row.user_id)?.full_name || profileMap.get(row.user_id)?.email || "Customer",
      email: profileMap.get(row.user_id)?.email || "",
      role: profileMap.get(row.user_id)?.role || "homeowner",
      profilePlan: profileMap.get(row.user_id)?.plan || row.plan,
      profileStatus: profileMap.get(row.user_id)?.status || row.status,
    })),
    invoices: ((invoices ?? []) as BillingInvoiceRow[]).map((row) =>
      mapInvoiceRow(row, row.user_id ? profileMap.get(row.user_id) ?? null : null),
    ),
    stripeConfigured: sandbox.configured,
    sandbox: true,
    liveKeyDetected: sandbox.liveKeyDetected,
    sandboxError: sandbox.error,
  };
}

export async function requireBillingAdmin(request: Request, superOnly = false) {
  const auth = await requireAdmin(request, { requireSuperAdmin: superOnly });
  if (!auth.ok) {
    return { ok: false as const, response: NextResponse.json({ error: auth.error }, { status: auth.status }) };
  }
  return { ok: true as const, auth };
}

export async function billingActionError(error: unknown) {
  const mapped = stripeErrorResponse(error);
  return NextResponse.json({ error: mapped.message }, { status: mapped.status });
}

export { actorName, writeAuditLog, getStripe, createServiceSupabase };
