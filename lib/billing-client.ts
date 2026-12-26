import { isDemoSession } from "@/lib/demo-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { BillingPlanKey } from "@/lib/billing-plans";
import type { AdminInvoice } from "@/lib/admin-store";

export function canCallBillingApi(): boolean {
  return typeof window !== "undefined" && !isDemoSession() && isSupabaseConfigured();
}

async function billingFetch(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export async function startCheckout(plan: BillingPlanKey): Promise<string> {
  if (!canCallBillingApi()) throw new Error("Demo Mode uses practice billing only.");
  const data = await billingFetch("/api/stripe/checkout", { method: "POST", body: JSON.stringify({ plan }) });
  if (!data.url) throw new Error("Unable to start checkout.");
  return data.url as string;
}

export async function openBillingPortal(): Promise<string> {
  if (!canCallBillingApi()) throw new Error("Demo Mode uses practice billing only.");
  const data = await billingFetch("/api/stripe/portal", { method: "POST", body: JSON.stringify({}) });
  if (!data.url) throw new Error("Unable to open the billing portal.");
  return data.url as string;
}

export async function fetchBillingStatus() {
  if (!canCallBillingApi()) return null;
  return billingFetch("/api/billing/status");
}

export async function fetchAdminBilling(): Promise<{
  invoices: AdminInvoice[];
  customers: Array<Record<string, unknown>>;
  stripeConfigured: boolean;
  sandboxError: string | null;
  isSuperAdmin: boolean;
} | null> {
  if (!canCallBillingApi()) return null;
  const data = await billingFetch("/api/admin/billing");
  return {
    invoices: (data.invoices ?? []) as AdminInvoice[],
    customers: (data.customers ?? []) as Array<Record<string, unknown>>,
    stripeConfigured: Boolean(data.stripeConfigured),
    sandboxError: data.sandboxError ?? null,
    isSuperAdmin: Boolean(data.isSuperAdmin),
  };
}

export async function adminBillingAction(path: string, body: Record<string, unknown>) {
  if (!canCallBillingApi()) throw new Error("Demo Mode uses practice billing only.");
  return billingFetch(path, { method: "POST", body: JSON.stringify(body) });
}
