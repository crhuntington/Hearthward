import { isDemoSession, readDemoState } from "@/lib/demo-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  AGENT_REQUEST_CONSENT,
  buildCoverageSnapshot,
  type AgentRequest,
  type CoverageSnapshot,
  type EligibleAgent,
} from "@/lib/coverage";
import {
  demoEligibleAgents,
  mutateDemoAgentRequests,
  newDemoRequestId,
  openDemoRequestFor,
  readDemoAgentRequests,
  readDemoCoverage,
  readDemoGraceDays,
  writeDemoCoverage,
  writeDemoGraceDays,
} from "@/lib/agent-requests-demo";

export function canCallCoverageApi(): boolean {
  return typeof window !== "undefined" && !isDemoSession() && isSupabaseConfigured();
}

async function apiFetch(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function demoSnapshot(): CoverageSnapshot {
  const demo = readDemoState();
  const stored = readDemoCoverage();
  const agentConnected = demo?.agentConnected ?? stored.agentConnected;
  const lenderConnected = demo?.lenderConnected ?? stored.lenderConnected;
  return buildCoverageSnapshot({
    agentConnected,
    lenderConnected,
    agentName: demo?.agent?.full_name ?? "Rylar Masco",
    lenderName: demo?.lender?.name ?? "Rachel Barnes",
    agentPaid: true,
    lenderPaid: true,
    ownPlanActive: stored.ownPlanActive,
    graceEndsAt: stored.graceEndsAt,
    graceDays: readDemoGraceDays(),
  });
}

export function syncDemoCoverageFromConnections() {
  if (!isDemoSession()) return;
  const demo = readDemoState();
  const stored = readDemoCoverage();
  const agentConnected = Boolean(demo?.agentConnected);
  const lenderConnected = Boolean(demo?.lenderConnected);
  const covered = agentConnected || lenderConnected;
  let graceEndsAt = stored.graceEndsAt;
  let ownPlanActive = stored.ownPlanActive;
  if (covered) {
    ownPlanActive = false;
    graceEndsAt = null;
  } else if (!ownPlanActive && !graceEndsAt && (stored.agentConnected || stored.lenderConnected)) {
    graceEndsAt = new Date(Date.now() + readDemoGraceDays() * 86_400_000).toISOString();
  }
  writeDemoCoverage({ agentConnected, lenderConnected, ownPlanActive, graceEndsAt });
}

export async function fetchCoverage(homeId?: string | null): Promise<CoverageSnapshot> {
  if (!canCallCoverageApi()) {
    syncDemoCoverageFromConnections();
    return demoSnapshot();
  }
  const query = homeId ? `?home_id=${encodeURIComponent(homeId)}` : "";
  const data = await apiFetch(`/api/homeowner/coverage${query}`);
  return data.coverage as CoverageSnapshot;
}

export async function connectPartner(kind: "agent" | "lender", code: string, homeId?: string | null) {
  if (!canCallCoverageApi()) return null;
  return apiFetch("/api/homeowner/connect", {
    method: "POST",
    body: JSON.stringify({ kind, code, connected: true, home_id: homeId }),
  });
}

export async function disconnectPartner(kind: "agent" | "lender", homeId?: string | null) {
  if (!canCallCoverageApi()) {
    syncDemoCoverageFromConnections();
    return demoSnapshot();
  }
  const data = await apiFetch("/api/homeowner/connect", {
    method: "POST",
    body: JSON.stringify({ kind, connected: false, home_id: homeId }),
  });
  return data.coverage as CoverageSnapshot;
}

export async function fetchHomeownerAgentRequest(): Promise<AgentRequest | null> {
  if (!canCallCoverageApi()) {
    const demo = readDemoState();
    return openDemoRequestFor(demo?.profile.id || "demo-homeowner");
  }
  const data = await apiFetch("/api/agent-requests");
  return (data.open as AgentRequest | null) ?? null;
}

export async function createHomeownerAgentRequest(input: {
  name: string;
  phone: string;
  email: string;
  area: string;
  contact_method: "Text" | "Call" | "Email";
  best_time: string;
  reason: string;
  consent: boolean;
  home_id?: string | null;
}): Promise<AgentRequest> {
  if (!input.consent) throw new Error("Please agree before sending your request.");
  if (!canCallCoverageApi()) {
    const demo = readDemoState();
    const homeownerId = demo?.profile.id || "demo-homeowner";
    if (openDemoRequestFor(homeownerId)) throw new Error("You already have an open agent request.");
    const now = new Date().toISOString();
    const row: AgentRequest = {
      id: newDemoRequestId(),
      homeowner_id: homeownerId,
      home_id: demo?.home?.id ?? null,
      name: input.name,
      phone: input.phone || null,
      email: input.email,
      area: input.area,
      contact_method: input.contact_method,
      best_time: input.best_time || null,
      reason: input.reason || null,
      status: "new",
      agent_id: null,
      agent_name: null,
      passed_agent_ids: [],
      consent_text: AGENT_REQUEST_CONSENT,
      consent_at: now,
      created_at: now,
      updated_at: now,
    };
    mutateDemoAgentRequests((rows) => [row, ...rows]);
    return row;
  }
  const data = await apiFetch("/api/agent-requests", {
    method: "POST",
    body: JSON.stringify({ ...input, consent_text: AGENT_REQUEST_CONSENT }),
  });
  return data.request as AgentRequest;
}

export async function patchAgentRequest(id: string, action: string, extra?: Record<string, unknown>): Promise<AgentRequest> {
  if (!canCallCoverageApi()) {
    const demo = readDemoState();
    let updated: AgentRequest | null = null;
    mutateDemoAgentRequests((rows) =>
      rows.map((row) => {
        if (row.id !== id) return row;
        const now = new Date().toISOString();
        if (action === "cancel" && (row.status === "new" || row.status === "matched")) {
          updated = { ...row, status: "cancelled", agent_id: null, agent_name: null, updated_at: now };
          return updated;
        }
        if (action === "match") {
          const agentId = String(extra?.agent_id || extra?.agentId || "");
          const agent = demoEligibleAgents().find((item) => item.id === agentId);
          if (!agent || row.passed_agent_ids.includes(agentId) || row.status !== "new") return row;
          updated = { ...row, status: "matched", agent_id: agent.id, agent_name: agent.name, updated_at: now };
          return updated;
        }
        if (action === "invite" && row.status === "matched") {
          updated = { ...row, status: "invited", updated_at: now };
          return updated;
        }
        if (action === "pass" && row.agent_id) {
          updated = {
            ...row,
            status: "new",
            passed_agent_ids: row.passed_agent_ids.includes(row.agent_id) ? row.passed_agent_ids : [...row.passed_agent_ids, row.agent_id],
            agent_id: null,
            agent_name: null,
            updated_at: now,
          };
          return updated;
        }
        if (action === "decline" && row.status === "invited" && row.agent_id) {
          updated = {
            ...row,
            status: "new",
            passed_agent_ids: row.passed_agent_ids.includes(row.agent_id) ? row.passed_agent_ids : [...row.passed_agent_ids, row.agent_id],
            agent_id: null,
            agent_name: null,
            updated_at: now,
          };
          return updated;
        }
        if (action === "accept" && row.status === "invited") {
          updated = { ...row, status: "connected", updated_at: now };
          return updated;
        }
        return row;
      }),
    );
    if (!updated) throw new Error("Unable to update this request.");
    void demo;
    return updated;
  }
  const data = await apiFetch(`/api/agent-requests/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ action, ...extra }),
  });
  return data.request as AgentRequest;
}

export async function fetchAgentAssignedRequests(): Promise<AgentRequest[]> {
  if (!canCallCoverageApi()) {
    return readDemoAgentRequests().filter((row) => row.agent_id === "demo-agent" && (row.status === "matched" || row.status === "invited"));
  }
  const data = await apiFetch("/api/agent-requests");
  return (data.requests ?? []) as AgentRequest[];
}

export async function fetchAdminAgentRequests(): Promise<{ requests: AgentRequest[]; eligibleAgents: EligibleAgent[] }> {
  if (!canCallCoverageApi()) {
    return {
      requests: readDemoAgentRequests().filter((row) => row.status === "new" || row.status === "matched" || row.status === "invited"),
      eligibleAgents: demoEligibleAgents(),
    };
  }
  const data = await apiFetch("/api/agent-requests?scope=admin");
  return {
    requests: (data.requests ?? []) as AgentRequest[],
    eligibleAgents: (data.eligibleAgents ?? []) as EligibleAgent[],
  };
}

export async function fetchCoverageGraceDays(): Promise<number> {
  if (!canCallCoverageApi()) return readDemoGraceDays();
  const data = await apiFetch("/api/admin/app-settings");
  return Number(data.coverage_grace_days) || 7;
}

export async function saveCoverageGraceDays(days: number): Promise<number> {
  if (!canCallCoverageApi()) {
    writeDemoGraceDays(days);
    return readDemoGraceDays();
  }
  const data = await apiFetch("/api/admin/app-settings", {
    method: "PATCH",
    body: JSON.stringify({ coverage_grace_days: days }),
  });
  return Number(data.coverage_grace_days) || days;
}

export async function markDemoOwnPlan() {
  if (!isDemoSession()) return;
  const stored = readDemoCoverage();
  writeDemoCoverage({ ...stored, ownPlanActive: true, graceEndsAt: null });
}
