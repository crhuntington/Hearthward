import { NextResponse } from "next/server";
import { requireAdmin, requireUser } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import {
  listEligibleAgents,
  loadOpenRequest,
  phoneHasSmsOptOut,
  validateCreateInput,
  withAgentNames,
} from "@/lib/agent-requests-server";
import type { AgentRequest } from "@/lib/coverage";
import type { Home } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const scope = url.searchParams.get("scope");

  if (scope === "admin") {
    const auth = await requireAdmin(request);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const service = createServiceSupabase();
    if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });
    const { data, error } = await service.from("agent_requests").select("*").in("status", ["new", "matched", "invited"]).order("created_at", { ascending: false });
    if (error) return NextResponse.json({ error: "Unable to load agent requests." }, { status: 500 });
    const requests = await withAgentNames(service, (data ?? []) as AgentRequest[]);
    const eligible = await listEligibleAgents(service);
    return NextResponse.json({ requests, eligibleAgents: eligible });
  }

  const auth = await requireUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const service = createServiceSupabase() ?? auth.supabase;

  if (auth.profile.role === "agent") {
    const { data, error } = await service
      .from("agent_requests")
      .select("*")
      .eq("agent_id", auth.user.id)
      .in("status", ["matched", "invited"])
      .order("created_at", { ascending: false });
    if (error) return NextResponse.json({ error: "Unable to load agent requests." }, { status: 500 });
    return NextResponse.json({ requests: await withAgentNames(service, (data ?? []) as AgentRequest[]) });
  }

  if (auth.profile.role !== "homeowner") {
    return NextResponse.json({ error: "Homeowner access required." }, { status: 403 });
  }

  const { data, error } = await service
    .from("agent_requests")
    .select("*")
    .eq("homeowner_id", auth.user.id)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Unable to load agent requests." }, { status: 500 });
  const requests = await withAgentNames(service, (data ?? []) as AgentRequest[]);
  return NextResponse.json({ requests, open: requests.find((row) => ["new", "matched", "invited"].includes(row.status)) ?? null });
}

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.profile.role !== "homeowner") {
    return NextResponse.json({ error: "Homeowner access required." }, { status: 403 });
  }
  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Request service is not configured." }, { status: 503 });

  const existing = await loadOpenRequest(service, auth.user.id);
  if (existing) return NextResponse.json({ error: "You already have an open agent request." }, { status: 409 });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const parsed = validateCreateInput(body);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  if (parsed.contact === "Text" && (await phoneHasSmsOptOut(service, parsed.phone))) {
    return NextResponse.json({ error: "This phone number opted out of texts. Choose Call or Email." }, { status: 400 });
  }

  const homeId = typeof body.home_id === "string" ? body.home_id : typeof body.homeId === "string" ? body.homeId : null;
  let home: Home | null = null;
  if (homeId) {
    const { data } = await service.from("homes").select("*").eq("id", homeId).eq("owner_id", auth.user.id).maybeSingle();
    home = (data as Home | null) ?? null;
  } else {
    const { data } = await service.from("homes").select("*").eq("owner_id", auth.user.id).order("created_at", { ascending: true }).limit(1).maybeSingle();
    home = (data as Home | null) ?? null;
  }

  const now = new Date().toISOString();
  const { data, error } = await service
    .from("agent_requests")
    .insert({
      homeowner_id: auth.user.id,
      home_id: home?.id ?? null,
      name: parsed.name,
      phone: parsed.phone,
      email: parsed.email,
      area: parsed.area,
      contact_method: parsed.contact,
      best_time: parsed.bestTime,
      reason: parsed.reason,
      status: "new",
      agent_id: null,
      passed_agent_ids: [],
      consent_text: parsed.consentText,
      consent_at: now,
    })
    .select("*")
    .single();

  if (error || !data) return NextResponse.json({ error: "Unable to send your request." }, { status: 500 });
  return NextResponse.json({ ok: true, request: data });
}
