import { isDemoSession } from "@/lib/demo-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  demoAdminCreateTicket,
  demoAdminMessage,
  demoCreateCustomerTicket,
  demoCreateGuestTicket,
  demoCustomerReply,
  demoCustomerTickets,
  demoGradeMessage,
  demoMarkRead,
  demoPatchTicket,
  demoRateTicket,
  demoRequestHuman,
  demoSaveSettings,
  demoSupportSettings,
  loadDemoSupport,
} from "@/lib/support-demo";
import type { CustomerType, SupportPriority, SupportSettings, SupportTicket } from "@/lib/support-types";

export function canCallSupportApi(): boolean {
  return typeof window !== "undefined" && !isDemoSession() && isSupabaseConfigured();
}

async function supportFetch(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export async function fetchCustomerTickets(userId: string, name: string): Promise<{ tickets: SupportTicket[]; unread: number }> {
  if (!canCallSupportApi()) return demoCustomerTickets(userId, name);
  return supportFetch("/api/support/tickets");
}

export async function createCustomerTicket(input: {
  userId: string;
  role: string;
  name: string;
  email?: string | null;
  topic: string;
  subject: string;
  message: string;
  attachment_path?: string | null;
  screen?: string | null;
  prefer_human?: boolean;
}): Promise<SupportTicket> {
  if (!canCallSupportApi()) {
    return demoCreateCustomerTicket({
      userId: input.userId,
      role: input.role,
      name: input.name,
      email: input.email,
      topic: input.topic,
      subject: input.subject,
      message: input.message,
      attachmentPath: input.attachment_path,
      screen: input.screen,
      preferHuman: input.prefer_human,
    });
  }
  const data = await supportFetch("/api/support/tickets", { method: "POST", body: JSON.stringify(input) });
  return data.ticket as SupportTicket;
}

export async function replyCustomerTicket(ticketId: string, userId: string, body: Record<string, unknown>): Promise<SupportTicket> {
  if (!canCallSupportApi()) {
    if (body.action === "request_human") return demoRequestHuman(ticketId, userId)!;
    if (body.action === "rate") return demoRateTicket(ticketId, userId, body.rating as "yes" | "no")!;
    if (body.action === "mark_read") {
      demoMarkRead(ticketId, userId);
      return demoCustomerTickets(userId, "").tickets.find((item) => item.id === ticketId)!;
    }
    return demoCustomerReply(ticketId, userId, String(body.message ?? ""))!;
  }
  const data = await supportFetch(`/api/support/tickets/${ticketId}/reply`, { method: "POST", body: JSON.stringify(body) });
  return data.ticket as SupportTicket;
}

export async function submitGuestTicket(input: { name: string; email: string; message: string; company_website?: string }) {
  if (typeof window !== "undefined" && (isDemoSession() || !isSupabaseConfigured())) {
    demoCreateGuestTicket(input);
    return { ok: true, demo: true };
  }
  return supportFetch("/api/support/guest", { method: "POST", body: JSON.stringify(input) });
}

export async function fetchAdminSupport(): Promise<{ tickets: SupportTicket[]; settings: SupportSettings; tags: { name: string }[] }> {
  if (!canCallSupportApi()) {
    const state = loadDemoSupport();
    return { tickets: state.tickets, settings: state.settings, tags: state.tags.map((name) => ({ name })) };
  }
  return supportFetch("/api/admin/support/tickets");
}

export async function createAdminTicket(input: {
  customerId?: string;
  customerName: string;
  customerType: CustomerType;
  subject: string;
  topic: string;
  message: string;
  priority: SupportPriority;
  adminName: string;
}) {
  if (!canCallSupportApi()) return demoAdminCreateTicket(input);
  const data = await supportFetch("/api/admin/support/tickets", {
    method: "POST",
    body: JSON.stringify({
      user_id: input.customerId,
      subject: input.subject,
      topic: input.topic,
      message: input.message,
      priority: input.priority,
      customer_type: input.customerType,
      guest_name: input.customerType === "Guest" ? input.customerName : undefined,
    }),
  });
  return data.ticket as SupportTicket;
}

export async function patchAdminTicket(ticketId: string, body: Record<string, unknown>) {
  if (!canCallSupportApi()) {
    const action = String(body.action ?? "");
    if (action === "assign") return demoPatchTicket(ticketId, { assigned_to: String(body.assigned_to ?? ""), tagNeedsHuman: "Assigned to a person" });
    if (action === "priority") return demoPatchTicket(ticketId, { priority: body.priority as SupportPriority });
    if (action === "topic") return demoPatchTicket(ticketId, { topic: String(body.topic ?? "") });
    if (action === "tags") {
      const tags = Array.isArray(body.tags) ? body.tags.map(String) : [];
      return demoPatchTicket(ticketId, { tags, tagNeedsHuman: tags.includes("Needs human") ? "Tagged Needs human" : undefined });
    }
    if (action === "close") return demoPatchTicket(ticketId, { status: "Closed", closed_at: new Date().toISOString(), close_reason: String(body.close_reason ?? body.reason ?? ""), event: `Closed: ${body.close_reason ?? body.reason ?? ""}` });
    if (action === "reopen") return demoPatchTicket(ticketId, { status: "Open", closed_at: null, close_reason: null, event: "Ticket reopened" });
    if (action === "waiting") return demoPatchTicket(ticketId, { status: "Waiting on customer" });
    if (action === "take_over") return demoPatchTicket(ticketId, { assigned_to: String(body.assigned_to ?? "Admin"), tagNeedsHuman: "Admin took over" });
    if (action === "give_to_bot") {
      if (!demoSupportSettings().bot_on) throw new Error("Turn the support bot on before giving a ticket to the bot.");
      return demoPatchTicket(ticketId, { removeNeedsHuman: true, event: "Given to bot" });
    }
    return demoPatchTicket(ticketId, body as Partial<SupportTicket>);
  }
  const data = await supportFetch(`/api/admin/support/tickets/${ticketId}`, { method: "PATCH", body: JSON.stringify(body) });
  return data.ticket as SupportTicket;
}

export async function postAdminTicketMessage(ticketId: string, body: Record<string, unknown>, adminName: string) {
  if (!canCallSupportApi()) {
    return demoAdminMessage(ticketId, {
      body: String(body.body ?? body.message ?? ""),
      adminName,
      note: body.kind === "note" || body.internal === true,
      close: Boolean(body.close),
      closeReason: typeof body.close_reason === "string" ? body.close_reason : undefined,
    });
  }
  const data = await supportFetch(`/api/admin/support/tickets/${ticketId}/messages`, { method: "POST", body: JSON.stringify(body) });
  return data.ticket as SupportTicket;
}

export async function gradeBotMessage(messageId: string, grade: "good" | "needs_work") {
  if (!canCallSupportApi()) return demoGradeMessage(messageId, grade);
  const data = await supportFetch(`/api/admin/support/messages/${messageId}/grade`, { method: "POST", body: JSON.stringify({ grade }) });
  return data.ticket as SupportTicket;
}

export async function fetchSupportSettings(): Promise<SupportSettings> {
  if (!canCallSupportApi()) return demoSupportSettings();
  const data = await supportFetch("/api/admin/support/settings");
  return data.settings as SupportSettings;
}

export async function patchSupportSettings(body: Record<string, unknown>): Promise<SupportSettings> {
  if (!canCallSupportApi()) return demoSaveSettings(body as Partial<SupportSettings>);
  const data = await supportFetch("/api/admin/support/settings", { method: "PATCH", body: JSON.stringify(body) });
  return data.settings as SupportSettings;
}
