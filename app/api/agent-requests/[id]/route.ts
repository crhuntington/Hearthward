import { NextResponse } from "next/server";
import { requireAdmin, requireUser } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { actorName, writeAuditLog } from "@/lib/admin-server";
import { listEligibleAgents, withAgentNames } from "@/lib/agent-requests-server";
import { reconcileHomeownerCoverage } from "@/lib/coverage-server";
import type { AgentRequest } from "@/lib/coverage";
import type { Home } from "@/lib/types";

export const dynamic = "force-dynamic";

function appendPassed(current: string[] | null | undefined, agentId: string | null): string[] {
  const next = [...(current ?? [])];
  if (agentId && !next.includes(agentId)) next.push(agentId);
  return next;
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = typeof body.action === "string" ? body.action : "";
  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Request service is not configured." }, { status: 503 });

  const { data } = await service.from("agent_requests").select("*").eq("id", id).maybeSingle();
  const row = (data as AgentRequest | null) ?? null;
  if (!row) return NextResponse.json({ error: "Request not found." }, { status: 404 });

  if (action === "match") {
    const auth = await requireAdmin(request);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    if (row.status !== "new") return NextResponse.json({ error: "Only new requests can be matched." }, { status: 400 });
    const agentId = typeof body.agent_id === "string" ? body.agent_id : typeof body.agentId === "string" ? body.agentId : "";
    if (!agentId) return NextResponse.json({ error: "Choose an eligible agent." }, { status: 400 });
    if ((row.passed_agent_ids ?? []).includes(agentId)) {
      return NextResponse.json({ error: "That agent already passed or was declined." }, { status: 400 });
    }
    const eligible = await listEligibleAgents(service, row.passed_agent_ids ?? []);
    if (!eligible.some((agent) => agent.id === agentId)) {
      return NextResponse.json({ error: "That agent is not eligible right now." }, { status: 400 });
    }
    const { data: updated, error } = await service
      .from("agent_requests")
      .update({ agent_id: agentId, status: "matched" })
      .eq("id", id)
      .select("*")
      .single();
    if (error || !updated) return NextResponse.json({ error: "Unable to match this request." }, { status: 500 });
    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actorName(auth.profile, auth.user),
      targetId: id,
      targetName: row.name,
      action: "Agent request matched",
      detail: agentId,
    });
    const [named] = await withAgentNames(service, [updated as AgentRequest]);
    return NextResponse.json({ ok: true, request: named });
  }

  const auth = await requireUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (auth.profile.role === "homeowner" && row.homeowner_id === auth.user.id) {
    if (action === "cancel") {
      if (row.status !== "new" && row.status !== "matched") {
        return NextResponse.json({ error: "This request can no longer be cancelled." }, { status: 400 });
      }
      const { data: updated } = await service.from("agent_requests").update({ status: "cancelled", agent_id: null }).eq("id", id).select("*").single();
      return NextResponse.json({ ok: true, request: updated });
    }
    if (action === "decline") {
      if (row.status !== "invited" || !row.agent_id) {
        return NextResponse.json({ error: "You can decline only after an agent invites you." }, { status: 400 });
      }
      const { data: updated } = await service
        .from("agent_requests")
        .update({
          status: "new",
          passed_agent_ids: appendPassed(row.passed_agent_ids, row.agent_id),
          agent_id: null,
        })
        .eq("id", id)
        .select("*")
        .single();
      const [named] = await withAgentNames(service, [updated as AgentRequest]);
      return NextResponse.json({ ok: true, request: named });
    }
    if (action === "accept") {
      if (row.status !== "invited" || !row.agent_id) {
        return NextResponse.json({ error: "Wait for a connect invite before connecting." }, { status: 400 });
      }
      let home: Home | null = null;
      if (row.home_id) {
        const { data: found } = await service.from("homes").select("*").eq("id", row.home_id).eq("owner_id", auth.user.id).maybeSingle();
        home = (found as Home | null) ?? null;
      }
      if (!home) {
        const { data: found } = await service.from("homes").select("*").eq("owner_id", auth.user.id).order("created_at", { ascending: true }).limit(1).maybeSingle();
        home = (found as Home | null) ?? null;
      }
      if (!home) return NextResponse.json({ error: "Home not found." }, { status: 404 });
      await service.from("homes").update({ agent_id: row.agent_id, agent_connected: true }).eq("id", home.id);
      const { data: updated } = await service.from("agent_requests").update({ status: "connected" }).eq("id", id).select("*").single();
      const coverage = await reconcileHomeownerCoverage(service, auth.user.id, home.id);
      const [named] = await withAgentNames(service, [updated as AgentRequest]);
      return NextResponse.json({ ok: true, request: named, coverage });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }

  if (auth.profile.role === "agent" && row.agent_id === auth.user.id) {
    if (row.status !== "matched" && row.status !== "invited") {
      return NextResponse.json({ error: "This request is not assigned to you." }, { status: 403 });
    }
    if (action === "invite") {
      if (row.status !== "matched") return NextResponse.json({ error: "Send a connect invite from a matched request." }, { status: 400 });
      const { data: updated } = await service.from("agent_requests").update({ status: "invited" }).eq("id", id).select("*").single();
      const [named] = await withAgentNames(service, [updated as AgentRequest]);
      return NextResponse.json({ ok: true, request: named });
    }
    if (action === "pass") {
      const { data: updated } = await service
        .from("agent_requests")
        .update({
          status: "new",
          passed_agent_ids: appendPassed(row.passed_agent_ids, auth.user.id),
          agent_id: null,
        })
        .eq("id", id)
        .select("*")
        .single();
      return NextResponse.json({ ok: true, request: updated });
    }
    if (action === "accept" || action === "connect") {
      return NextResponse.json({ error: "Connecting always requires the homeowner's tap." }, { status: 403 });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }

  return NextResponse.json({ error: "You cannot update this request." }, { status: 403 });
}
