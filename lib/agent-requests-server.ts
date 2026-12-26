import type { SupabaseClient } from "@supabase/supabase-js";
import { AGENT_REQUEST_CONSENT, type AgentRequest, type AgentRequestContact, type EligibleAgent } from "@/lib/coverage";
import { agentHasCapacity } from "@/lib/coverage-server";
import { isValidEmail } from "@/lib/password";
import type { Profile } from "@/lib/types";

const OPEN = new Set(["new", "matched", "invited"]);

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function parseContactMethod(value: unknown): AgentRequestContact | null {
  if (value === "Text" || value === "Call" || value === "Email") return value;
  return null;
}

export async function phoneHasSmsOptOut(service: SupabaseClient, phone: string | null): Promise<boolean> {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.length < 7) return false;
  const { data } = await service.from("text_consent").select("phone, opted_out_at");
  return (data ?? []).some((row) => String(row.phone || "").replace(/\D/g, "") === digits && Boolean(row.opted_out_at));
}

export async function loadOpenRequest(service: SupabaseClient, homeownerId: string): Promise<AgentRequest | null> {
  const { data } = await service
    .from("agent_requests")
    .select("*")
    .eq("homeowner_id", homeownerId)
    .in("status", ["new", "matched", "invited"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as AgentRequest | null) ?? null;
}

export async function withAgentNames(service: SupabaseClient, rows: AgentRequest[]): Promise<AgentRequest[]> {
  const ids = [...new Set(rows.map((row) => row.agent_id).filter(Boolean))] as string[];
  if (!ids.length) return rows.map((row) => ({ ...row, agent_name: row.agent_name ?? null }));
  const { data } = await service.from("profiles").select("id, full_name").in("id", ids);
  const names = new Map((data ?? []).map((row) => [String(row.id), (row.full_name as string) || "Agent"]));
  return rows.map((row) => ({ ...row, agent_name: row.agent_id ? names.get(row.agent_id) ?? "Agent" : null }));
}

export async function listEligibleAgents(service: SupabaseClient, passed: string[] = []): Promise<EligibleAgent[]> {
  const blocked = new Set(passed);
  const { data } = await service.from("profiles").select("*").eq("role", "agent").is("deleted_at", null);
  const agents = (data ?? []) as Profile[];
  const eligible: EligibleAgent[] = [];
  for (const agent of agents) {
    if (blocked.has(agent.id)) continue;
    if (!(await agentHasCapacity(service, agent))) continue;
    const { count } = await service.from("homes").select("id", { count: "exact", head: true }).eq("agent_id", agent.id);
    eligible.push({
      id: agent.id,
      name: agent.full_name || agent.email || "Agent",
      accountCode: agent.account_code ?? null,
      plan: agent.plan ?? null,
      clients: count ?? 0,
      capacity: null,
    });
  }
  return eligible;
}

export function validateCreateInput(body: Record<string, unknown>) {
  const name = asText(body.name);
  const email = asText(body.email).toLowerCase();
  const phone = asText(body.phone) || null;
  const area = asText(body.area);
  const contact = parseContactMethod(body.contact_method ?? body.contactMethod);
  const bestTime = asText(body.best_time ?? body.bestTime) || null;
  const reason = asText(body.reason) || null;
  const consent = body.consent === true || body.consent === "true";
  const consentText = asText(body.consent_text ?? body.consentText) || AGENT_REQUEST_CONSENT;
  if (!name) return { error: "Enter your name." };
  if (!isValidEmail(email)) return { error: "Enter a valid email." };
  if (!area) return { error: "Enter a city or ZIP." };
  if (!contact) return { error: "Choose Text, Call, or Email." };
  if (!consent) return { error: "Please agree before sending your request." };
  if (consentText !== AGENT_REQUEST_CONSENT) return { error: "Consent text must match the required wording." };
  return { name, email, phone, area, contact, bestTime, reason, consentText };
}

export function isOpenStatus(status: string): boolean {
  return OPEN.has(status);
}
