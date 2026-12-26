import { AGENT_REQUEST_CONSENT, type AgentRequest, type EligibleAgent } from "@/lib/coverage";
import { isDemoSession } from "@/lib/demo-store";
import { createId } from "@/lib/ids";

const REQUESTS_KEY = "toft.demo.agent-requests.v1";
const COVERAGE_KEY = "toft.demo.coverage.v1";
const GRACE_KEY = "toft.demo.coverage-grace-days";

export type DemoCoverageState = {
  agentConnected: boolean;
  lenderConnected: boolean;
  ownPlanActive: boolean;
  graceEndsAt: string | null;
};

function nowISO() {
  return new Date().toISOString();
}

export function seedDemoAgentRequests(): AgentRequest[] {
  const created = nowISO();
  return [
    {
      id: "demo-req-owen",
      homeowner_id: "demo-owen",
      home_id: null,
      name: "Owen Blake",
      phone: "801-555-0177",
      email: "owen.blake@email.com",
      area: "Murray, UT",
      contact_method: "Text",
      best_time: "Weekday evenings",
      reason: "Buying a first home this spring",
      status: "new",
      agent_id: null,
      agent_name: null,
      passed_agent_ids: [],
      consent_text: AGENT_REQUEST_CONSENT,
      consent_at: created,
      created_at: created,
      updated_at: created,
    },
    {
      id: "demo-req-paula",
      homeowner_id: "demo-paula",
      home_id: null,
      name: "Paula Reyes",
      phone: "801-555-0188",
      email: "paula.reyes@email.com",
      area: "South Jordan, UT",
      contact_method: "Call",
      best_time: "Mornings",
      reason: "Need help selling and finding the next home",
      status: "matched",
      agent_id: "demo-agent",
      agent_name: "Rylar Masco",
      passed_agent_ids: [],
      consent_text: AGENT_REQUEST_CONSENT,
      consent_at: created,
      created_at: created,
      updated_at: created,
    },
  ];
}

export function demoEligibleAgents(): EligibleAgent[] {
  return [
    {
      id: "demo-agent",
      name: "Rylar Masco",
      accountCode: "HW-AGT-4821",
      plan: "Agent Pro $149",
      clients: 15,
      capacity: 250,
    },
  ];
}

function readJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function readDemoAgentRequests(): AgentRequest[] {
  if (!isDemoSession()) return [];
  const stored = readJson<AgentRequest[]>(REQUESTS_KEY);
  if (stored?.length) return stored;
  const seeded = seedDemoAgentRequests();
  writeJson(REQUESTS_KEY, seeded);
  return seeded;
}

export function writeDemoAgentRequests(rows: AgentRequest[]) {
  writeJson(REQUESTS_KEY, rows);
}

export function mutateDemoAgentRequests(mutator: (rows: AgentRequest[]) => AgentRequest[]): AgentRequest[] {
  const next = mutator(readDemoAgentRequests());
  writeDemoAgentRequests(next);
  return next;
}

export function readDemoCoverage(): DemoCoverageState {
  const stored = readJson<DemoCoverageState>(COVERAGE_KEY);
  if (stored) return stored;
  return { agentConnected: true, lenderConnected: true, ownPlanActive: false, graceEndsAt: null };
}

export function writeDemoCoverage(state: DemoCoverageState) {
  writeJson(COVERAGE_KEY, state);
}

export function readDemoGraceDays(): number {
  const stored = readJson<number>(GRACE_KEY);
  return Number.isFinite(stored) && (stored as number) > 0 ? Math.floor(stored as number) : 7;
}

export function writeDemoGraceDays(days: number) {
  writeJson(GRACE_KEY, Math.max(1, Math.floor(days)));
}

export function newDemoRequestId() {
  return createId();
}

export function openDemoRequestFor(homeownerId: string): AgentRequest | null {
  return (
    readDemoAgentRequests().find(
      (row) => row.homeowner_id === homeownerId && (row.status === "new" || row.status === "matched" || row.status === "invited"),
    ) ?? null
  );
}
