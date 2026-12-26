import { NextResponse } from "next/server";
import { requireHomeowner } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { reconcileHomeownerCoverage } from "@/lib/coverage-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireHomeowner(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Coverage service is not configured." }, { status: 503 });
  const homeId = new URL(request.url).searchParams.get("home_id");
  const coverage = await reconcileHomeownerCoverage(service, auth.user.id, homeId);
  return NextResponse.json({ ok: true, coverage, sandbox: true });
}
