export const AGENT_REQUEST_CONSENT =
  "Toft can share my name, contact details and area with one local agent, and that agent can call, text or email me.";

export const DEFAULT_COVERAGE_GRACE_DAYS = 7;

export type CoverageSource = "agent" | "lender" | "own" | "none" | "grace";

export type CoverageSnapshot = {
  source: CoverageSource;
  agentConnected: boolean;
  lenderConnected: boolean;
  agentName: string | null;
  lenderName: string | null;
  agentPaid: boolean;
  lenderPaid: boolean;
  ownPlanActive: boolean;
  graceEndsAt: string | null;
  graceDays: number;
  badge: string;
  boxTitle: string;
  boxBody: string;
  boxTone: "green" | "white" | "amber";
};

export type AgentRequestStatus = "new" | "matched" | "invited" | "connected" | "cancelled";
export type AgentRequestContact = "Text" | "Call" | "Email";

export type AgentRequest = {
  id: string;
  homeowner_id: string;
  home_id: string | null;
  name: string;
  phone: string | null;
  email: string;
  area: string;
  contact_method: AgentRequestContact;
  best_time: string | null;
  reason: string | null;
  status: AgentRequestStatus;
  agent_id: string | null;
  agent_name?: string | null;
  passed_agent_ids: string[];
  consent_text: string;
  consent_at: string;
  created_at: string;
  updated_at: string;
};

export type EligibleAgent = {
  id: string;
  name: string;
  accountCode: string | null;
  plan: string | null;
  clients: number;
  capacity: number | null;
};

export function isPaidPlanStatus(status: string | null | undefined): boolean {
  const value = (status || "").trim().toLowerCase();
  return value === "active" || value === "trialing" || value === "trial" || value === "covered";
}

export function coverageBadge(source: CoverageSource): string {
  if (source === "agent") return "Covered by agent · Free";
  if (source === "lender") return "Covered by lender · Free";
  if (source === "own") return "Homeowner · $15.99/mo";
  return "No plan yet";
}

export function coverageBoxCopy(input: {
  source: CoverageSource;
  agentName?: string | null;
  lenderName?: string | null;
}): { title: string; body: string; tone: "green" | "white" | "amber" } {
  if (input.source === "agent") {
    const name = input.agentName || "your agent";
    return {
      title: `Free. Covered by ${name}`,
      body: "Your agent's Toft plan pays for yours. You pay $0/mo as long as you stay connected.",
      tone: "green",
    };
  }
  if (input.source === "lender") {
    const name = input.lenderName || "your lender";
    return {
      title: `Free. Covered by ${name}`,
      body: "Your lender's Toft plan pays for yours. You pay $0/mo as long as you stay connected.",
      tone: "green",
    };
  }
  if (input.source === "own") {
    return {
      title: "Homeowner plan, $15.99/mo",
      body: "You pay for Toft yourself. Connect an agent or lender on Toft and it becomes free.",
      tone: "white",
    };
  }
  return {
    title: "Choose how to keep Toft",
    body: "No agent or lender is covering you. You won't be charged unless you pick the paid plan.",
    tone: "amber",
  };
}

export function pickCoverageSource(input: {
  agentConnected: boolean;
  agentPaid: boolean;
  lenderConnected: boolean;
  lenderPaid: boolean;
  ownPlanActive: boolean;
  graceEndsAt?: string | null;
  now?: Date;
}): CoverageSource {
  if (input.agentConnected && input.agentPaid) return "agent";
  if (input.lenderConnected && input.lenderPaid) return "lender";
  if (input.ownPlanActive) return "own";
  if (input.graceEndsAt) {
    const ends = new Date(input.graceEndsAt).getTime();
    const now = (input.now ?? new Date()).getTime();
    if (Number.isFinite(ends) && ends > now) return "grace";
  }
  return "none";
}

export function buildCoverageSnapshot(input: {
  agentConnected: boolean;
  lenderConnected: boolean;
  agentName?: string | null;
  lenderName?: string | null;
  agentPaid: boolean;
  lenderPaid: boolean;
  ownPlanActive: boolean;
  graceEndsAt?: string | null;
  graceDays?: number;
}): CoverageSnapshot {
  const source = pickCoverageSource(input);
  const copy = coverageBoxCopy({
    source: source === "grace" ? "none" : source,
    agentName: input.agentName,
    lenderName: input.lenderName,
  });
  return {
    source,
    agentConnected: input.agentConnected,
    lenderConnected: input.lenderConnected,
    agentName: input.agentName ?? null,
    lenderName: input.lenderName ?? null,
    agentPaid: input.agentPaid,
    lenderPaid: input.lenderPaid,
    ownPlanActive: input.ownPlanActive,
    graceEndsAt: input.graceEndsAt ?? null,
    graceDays: input.graceDays ?? DEFAULT_COVERAGE_GRACE_DAYS,
    badge: coverageBadge(source === "grace" ? "none" : source),
    boxTitle: copy.title,
    boxBody: copy.body,
    boxTone: copy.tone,
  };
}

export function removeCoverageExplanation(input: {
  kind: "agent" | "lender";
  agentConnected: boolean;
  lenderConnected: boolean;
  agentName?: string | null;
  lenderName?: string | null;
  graceDays: number;
}): string {
  if (input.kind === "agent") {
    if (input.lenderConnected) {
      const lender = input.lenderName || "your lender";
      return `If you remove ${input.agentName || "your agent"}, ${lender} is still connected, so Toft stays free. You will not be charged.`;
    }
    return `If you remove ${input.agentName || "your agent"}, no lender is covering you. Toft stays open for ${input.graceDays} days. You will not be charged unless you pick the paid plan.`;
  }
  if (input.agentConnected) {
    const agent = input.agentName || "your agent";
    return `If you remove ${input.lenderName || "your lender"}, ${agent} is still connected, so Toft stays free. You will not be charged.`;
  }
  return `If you remove ${input.lenderName || "your lender"}, no agent is covering you. Toft stays open for ${input.graceDays} days. You will not be charged unless you pick the paid plan.`;
}
