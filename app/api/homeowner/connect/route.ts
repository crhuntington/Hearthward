import { NextResponse } from "next/server";
import { requireHomeowner } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { connectCodeError, isValidConnectCode, normalizeConnectCode } from "@/lib/connect-code";
import { reconcileHomeownerCoverage } from "@/lib/coverage-server";
import type { Home, Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireHomeowner(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Connect service is not configured." }, { status: 503 });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const kind = body.kind === "lender" ? "lender" : "agent";
  const connected = body.connected !== false;
  const homeId = typeof body.home_id === "string" ? body.home_id : typeof body.homeId === "string" ? body.homeId : null;

  let homeQuery = service.from("homes").select("*").eq("owner_id", auth.user.id);
  if (homeId) homeQuery = homeQuery.eq("id", homeId);
  const { data: homes } = await homeQuery.order("created_at", { ascending: true });
  const home = ((homes ?? []) as Home[])[0];
  if (!home) return NextResponse.json({ error: "Home not found." }, { status: 404 });

  if (!connected) {
    if (kind === "agent") {
      await service.from("homes").update({ agent_connected: false, agent_id: null }).eq("id", home.id);
    } else {
      await service.from("homes").update({ lender_connected: false }).eq("id", home.id);
    }
    const coverage = await reconcileHomeownerCoverage(service, auth.user.id, home.id);
    return NextResponse.json({ ok: true, coverage });
  }

  const code = normalizeConnectCode(typeof body.code === "string" ? body.code : "");
  if (!isValidConnectCode(code, kind)) {
    return NextResponse.json({ error: connectCodeError(kind) }, { status: 400 });
  }

  const { data: match } = await service
    .from("profiles")
    .select("*")
    .eq("role", kind)
    .eq("account_code", code)
    .is("deleted_at", null)
    .maybeSingle();
  const partner = (match as Profile | null) ?? null;
  if (!partner) {
    return NextResponse.json({ error: `No ${kind} found for that Toft ID.` }, { status: 404 });
  }

  if (kind === "agent") {
    await service.from("homes").update({ agent_connected: true, agent_id: partner.id }).eq("id", home.id);
  } else {
    await service
      .from("homes")
      .update({
        lender_connected: true,
        lender_toft_id: code,
        lender_name: partner.company || partner.full_name || home.lender_name,
      })
      .eq("id", home.id);
  }

  const coverage = await reconcileHomeownerCoverage(service, auth.user.id, home.id);
  return NextResponse.json({ ok: true, coverage, partner: { id: partner.id, name: partner.full_name, code } });
}
