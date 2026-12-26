import { NextResponse } from "next/server";
import { loadAdminBillingPayload, requireBillingAdmin } from "@/lib/admin-billing";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const gate = await requireBillingAdmin(request);
  if (!gate.ok) return gate.response;
  const payload = await loadAdminBillingPayload();
  if ("error" in payload) return NextResponse.json({ error: payload.error }, { status: payload.status });
  return NextResponse.json({ ok: true, ...payload, isSuperAdmin: gate.auth.isSuperAdmin });
}
