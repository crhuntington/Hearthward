import { isDemoSession } from "@/lib/demo-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { AgentTask, BulkMessage, BulkRecipient } from "@/lib/phase5-types";
import type { PartnerRecord } from "@/lib/portal-store";

export function canCallAgentApi(): boolean {
  return typeof window !== "undefined" && !isDemoSession() && isSupabaseConfigured();
}

async function agentFetch(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export async function fetchAgentTasks(): Promise<AgentTask[]> {
  if (!canCallAgentApi()) return [];
  const data = await agentFetch("/api/agent/tasks");
  return (data.tasks ?? []) as AgentTask[];
}

export async function createAgentTask(input: { text: string; client_id?: string | null; client_name?: string | null; due_date?: string | null }) {
  return agentFetch("/api/agent/tasks", { method: "POST", body: JSON.stringify(input) });
}

export async function patchAgentTask(id: string, patch: Record<string, unknown>) {
  return agentFetch("/api/agent/tasks", { method: "PATCH", body: JSON.stringify({ id, ...patch }) });
}

export async function deleteAgentTask(id: string) {
  return agentFetch("/api/agent/tasks", { method: "DELETE", body: JSON.stringify({ id }) });
}

export async function fetchAgentPartners(): Promise<PartnerRecord[]> {
  if (!canCallAgentApi()) return [];
  const data = await agentFetch("/api/agent/partners");
  return ((data.partners ?? []) as Array<Record<string, string>>).map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    initials: row.name
      .split(" ")
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase(),
    phone: row.phone || "",
    website: row.website || "",
    rating: 0,
    reviews: 0,
    discount: null,
    meta: row.category,
    about: "",
    endorsement: null,
    assignedCount: 0,
    status: row.status === "Draft" ? "Draft" : "Active",
    googlePlaceId: row.google_place_id || null,
    googlePlaceIdCheckedAt: row.google_place_id_checked_at || null,
  }));
}

export async function createAgentPartner(input: {
  name: string;
  category: string;
  phone?: string;
  website?: string;
  status?: string;
  googlePlaceId?: string | null;
  google_place_id?: string | null;
}) {
  return agentFetch("/api/agent/partners", {
    method: "POST",
    body: JSON.stringify({ ...input, google_place_id: input.google_place_id ?? input.googlePlaceId ?? null }),
  });
}

export async function patchAgentPartner(id: string, patch: Record<string, unknown>) {
  return agentFetch("/api/agent/partners", { method: "PATCH", body: JSON.stringify({ id, ...patch }) });
}

export async function deleteAgentPartner(id: string) {
  return agentFetch("/api/agent/partners", { method: "DELETE", body: JSON.stringify({ id }) });
}

export async function fetchBulkMessages(): Promise<{ messages: BulkMessage[]; recipients: BulkRecipient[] }> {
  if (!canCallAgentApi()) return { messages: [], recipients: [] };
  const data = await agentFetch("/api/agent/bulk-messages");
  return { messages: (data.messages ?? []) as BulkMessage[], recipients: (data.recipients ?? []) as BulkRecipient[] };
}

export async function saveBulkMessage(body: Record<string, unknown>) {
  return agentFetch("/api/agent/bulk-messages", { method: "POST", body: JSON.stringify(body) });
}

export async function patchBulkMessage(body: Record<string, unknown>) {
  return agentFetch("/api/agent/bulk-messages", { method: "PATCH", body: JSON.stringify(body) });
}

export function canCallHomeownerApi(): boolean {
  return typeof window !== "undefined" && !isDemoSession() && isSupabaseConfigured();
}

export async function fetchHomeMembers() {
  if (!canCallHomeownerApi()) return [];
  const response = await fetch("/api/homeowner/members", { credentials: "include" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Unable to load members.");
  return data.members ?? [];
}

export async function inviteHomeMember(input: Record<string, unknown>) {
  const response = await fetch("/api/homeowner/members", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Unable to invite member.");
  return data.member;
}

export async function patchHomeMember(id: string, patch: Record<string, unknown>) {
  const response = await fetch("/api/homeowner/members", {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, ...patch }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Unable to update member.");
  return data.member;
}

export async function deleteHomeMember(id: string) {
  const response = await fetch("/api/homeowner/members", {
    method: "DELETE",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Unable to remove member.");
  return data;
}
