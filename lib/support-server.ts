import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { evaluateTriage, mergeHandoffRules, ticketIsOverdue } from "@/lib/support-triage";
import {
  BOT_AUTHOR_NAME,
  CUSTOMER_VISIBLE_AUTHORS,
  DEFAULT_HANDOFF_RULES,
  DEFAULT_REPLY_TARGETS,
  DEFAULT_SAVED_REPLIES,
  DEFAULT_SUPPORT_EMAIL,
  NEEDS_HUMAN_TAG,
  customerTypeForRole,
  isCustomerVisible,
  type CustomerType,
  type HandoffRules,
  type ReplyTargets,
  type SavedReply,
  type SupportMessage,
  type SupportPriority,
  type SupportSettings,
  type SupportStatus,
  type SupportTag,
  type SupportTicket,
} from "@/lib/support-types";

type TicketRow = {
  id: string;
  number: number;
  user_id: string | null;
  guest_name: string | null;
  guest_email: string | null;
  customer_type: string;
  subject: string;
  topic: string;
  priority: SupportPriority;
  status: SupportStatus;
  assigned_to: string | null;
  needs_human: boolean;
  handoff_reason: string | null;
  screen: string | null;
  rating: string | null;
  unread_for_customer: boolean;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  close_reason: string | null;
};

type MessageRow = SupportMessage;

export function supportService(): SupabaseClient | null {
  return createServiceSupabase();
}

function asCustomerType(value: string | null | undefined): CustomerType {
  if (value === "Agent" || value === "Lender" || value === "Guest") return value;
  return "Homeowner";
}

function parseRules(value: unknown): HandoffRules {
  if (!value || typeof value !== "object") return { ...DEFAULT_HANDOFF_RULES };
  return mergeHandoffRules(value as Partial<HandoffRules>);
}

function parseTargets(value: unknown): ReplyTargets {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const high = Number(raw.High);
  const normal = Number(raw.Normal);
  const low = Number(raw.Low);
  return {
    High: Number.isFinite(high) && high > 0 ? high : DEFAULT_REPLY_TARGETS.High,
    Normal: Number.isFinite(normal) && normal > 0 ? normal : DEFAULT_REPLY_TARGETS.Normal,
    Low: Number.isFinite(low) && low > 0 ? low : DEFAULT_REPLY_TARGETS.Low,
  };
}

function parseSavedReplies(value: unknown): SavedReply[] {
  if (!Array.isArray(value)) return [...DEFAULT_SAVED_REPLIES];
  return value
    .map((item, index) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const title = typeof row.title === "string" ? row.title : "";
      const body = typeof row.body === "string" ? row.body : "";
      if (!title && !body) return null;
      return { id: typeof row.id === "string" ? row.id : `sr-${index + 1}`, title: title || "Saved reply", body };
    })
    .filter((item): item is SavedReply => Boolean(item));
}

export function mapSettings(row: Record<string, unknown> | null): SupportSettings {
  return {
    id: "default",
    bot_on: Boolean(row?.bot_on),
    handoff_rules: parseRules(row?.handoff_rules),
    support_email: typeof row?.support_email === "string" && row.support_email ? row.support_email : DEFAULT_SUPPORT_EMAIL,
    reply_targets: parseTargets(row?.reply_targets),
    saved_replies: parseSavedReplies(row?.saved_replies),
    updated_at: typeof row?.updated_at === "string" ? row.updated_at : new Date().toISOString(),
  };
}

export async function loadSupportSettings(service: SupabaseClient): Promise<SupportSettings> {
  const { data } = await service.from("support_settings").select("*").eq("id", "default").maybeSingle();
  if (!data) {
    await service.from("support_settings").upsert({ id: "default", bot_on: false });
    return mapSettings({ id: "default", bot_on: false });
  }
  return mapSettings(data as Record<string, unknown>);
}

export async function ensureNeedsHumanTag(service: SupabaseClient): Promise<SupportTag> {
  const { data } = await service.from("support_tags").select("*").eq("name", NEEDS_HUMAN_TAG).maybeSingle();
  if (data) return data as SupportTag;
  const inserted = await service.from("support_tags").insert({ name: NEEDS_HUMAN_TAG, color: "#C4694A" }).select("*").single();
  if (inserted.data) return inserted.data as SupportTag;
  const again = await service.from("support_tags").select("*").eq("name", NEEDS_HUMAN_TAG).maybeSingle();
  return (again.data as SupportTag) ?? { id: "needs-human", name: NEEDS_HUMAN_TAG, color: "#C4694A" };
}

export async function addTicketTag(service: SupabaseClient, ticketId: string, tagName: string, color?: string) {
  let tag = (await service.from("support_tags").select("*").eq("name", tagName).maybeSingle()).data as SupportTag | null;
  if (!tag) {
    const created = await service.from("support_tags").insert({ name: tagName, color: color ?? "#3D4B5C" }).select("*").maybeSingle();
    tag = (created.data as SupportTag | null) ?? ((await service.from("support_tags").select("*").eq("name", tagName).maybeSingle()).data as SupportTag | null);
  }
  if (!tag) return;
  await service.from("support_ticket_tags").upsert({ ticket_id: ticketId, tag_id: tag.id });
}

export async function removeTicketTag(service: SupabaseClient, ticketId: string, tagName: string) {
  const { data: tag } = await service.from("support_tags").select("id").eq("name", tagName).maybeSingle();
  if (!tag?.id) return;
  await service.from("support_ticket_tags").delete().eq("ticket_id", ticketId).eq("tag_id", tag.id);
}

export async function markNeedsHuman(
  service: SupabaseClient,
  ticketId: string,
  reason: string,
  extra?: Record<string, unknown>,
) {
  await ensureNeedsHumanTag(service);
  await service
    .from("support_tickets")
    .update({
      needs_human: true,
      handoff_reason: reason,
      updated_at: new Date().toISOString(),
      ...(extra ?? {}),
    })
    .eq("id", ticketId);
  await addTicketTag(service, ticketId, NEEDS_HUMAN_TAG, "#C4694A");
  await insertMessage(service, {
    ticketId,
    authorType: "event",
    authorName: "System",
    body: `Needs human: ${reason}`,
  });
}

export async function insertMessage(
  service: SupabaseClient,
  input: {
    ticketId: string;
    authorType: SupportMessage["author_type"];
    authorId?: string | null;
    authorName?: string | null;
    body: string;
    attachmentPath?: string | null;
  },
) {
  const { data, error } = await service
    .from("support_messages")
    .insert({
      ticket_id: input.ticketId,
      author_type: input.authorType,
      author_id: input.authorId ?? null,
      author_name: input.authorName ?? null,
      body: input.body,
      attachment_path: input.attachmentPath ?? null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as MessageRow;
}

async function loadProfiles(service: SupabaseClient, userIds: string[]) {
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  if (!ids.length) return new Map<string, { full_name: string | null; email: string | null; role: string | null }>();
  const { data } = await service.from("profiles").select("id, full_name, email, role").in("id", ids);
  return new Map((data ?? []).map((row) => [String(row.id), { full_name: row.full_name, email: row.email, role: row.role }]));
}

async function loadTagsForTickets(service: SupabaseClient, ticketIds: string[]) {
  const map = new Map<string, string[]>();
  if (!ticketIds.length) return map;
  const { data: links } = await service.from("support_ticket_tags").select("ticket_id, tag_id").in("ticket_id", ticketIds);
  const tagIds = Array.from(new Set((links ?? []).map((row) => String(row.tag_id))));
  const { data: tags } = tagIds.length ? await service.from("support_tags").select("id, name").in("id", tagIds) : { data: [] };
  const names = new Map((tags ?? []).map((row) => [String(row.id), String(row.name)]));
  for (const link of links ?? []) {
    const ticketId = String(link.ticket_id);
    const name = names.get(String(link.tag_id));
    if (!name) continue;
    map.set(ticketId, [...(map.get(ticketId) ?? []), name]);
  }
  return map;
}

async function loadMessages(service: SupabaseClient, ticketIds: string[], customerVisibleOnly: boolean) {
  const map = new Map<string, SupportMessage[]>();
  if (!ticketIds.length) return map;
  let query = service.from("support_messages").select("*").in("ticket_id", ticketIds).order("created_at", { ascending: true });
  if (customerVisibleOnly) query = query.in("author_type", [...CUSTOMER_VISIBLE_AUTHORS]);
  const { data } = await query;
  for (const row of (data ?? []) as MessageRow[]) {
    if (customerVisibleOnly && !isCustomerVisible(row.author_type)) continue;
    map.set(row.ticket_id, [...(map.get(row.ticket_id) ?? []), row]);
  }
  return map;
}

function decorateTicket(
  row: TicketRow,
  messages: SupportMessage[],
  tags: string[],
  profile: { full_name: string | null; email: string | null; role: string | null } | undefined,
  settings: SupportSettings,
): SupportTicket {
  const lastVisible = [...messages].reverse().find((item) => isCustomerVisible(item.author_type));
  const overdue = ticketIsOverdue({
    status: row.status,
    priority: row.priority,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
    lastAuthorType: lastVisible?.author_type ?? "customer",
    targets: settings.reply_targets,
  });
  return {
    ...row,
    customer_type: asCustomerType(row.customer_type),
    customer_name: row.guest_name || profile?.full_name || profile?.email || "Customer",
    customer_email: row.guest_email || profile?.email || null,
    tags,
    messages,
    overdue,
  };
}

export async function hydrateTickets(
  service: SupabaseClient,
  rows: TicketRow[],
  options: { customerVisibleOnly: boolean; settings?: SupportSettings },
): Promise<SupportTicket[]> {
  const settings = options.settings ?? (await loadSupportSettings(service));
  const ids = rows.map((row) => row.id);
  const [messages, tags, profiles] = await Promise.all([
    loadMessages(service, ids, options.customerVisibleOnly),
    loadTagsForTickets(service, ids),
    loadProfiles(service, rows.map((row) => row.user_id).filter((id): id is string => Boolean(id))),
  ]);
  return rows.map((row) =>
    decorateTicket(row, messages.get(row.id) ?? [], tags.get(row.id) ?? [], row.user_id ? profiles.get(row.user_id) : undefined, settings),
  );
}

export async function loadTicket(
  service: SupabaseClient,
  ticketId: string,
  options: { customerVisibleOnly: boolean },
): Promise<SupportTicket | null> {
  const { data } = await service.from("support_tickets").select("*").eq("id", ticketId).maybeSingle();
  if (!data) return null;
  const [ticket] = await hydrateTickets(service, [data as TicketRow], options);
  return ticket ?? null;
}

export async function applyOverdueHandoffs(service: SupabaseClient, settings: SupportSettings) {
  if (!settings.bot_on || !settings.handoff_rules.overdue) return;
  const { data } = await service.from("support_tickets").select("*").neq("status", "Closed").eq("needs_human", false);
  const tickets = await hydrateTickets(service, (data ?? []) as TicketRow[], { customerVisibleOnly: false, settings });
  for (const ticket of tickets) {
    if (ticket.overdue) {
      await markNeedsHuman(service, ticket.id, "Bot missed reply target");
    }
  }
}

export async function createCustomerTicket(
  service: SupabaseClient,
  input: {
    userId: string;
    role: string;
    name: string;
    topic: string;
    subject: string;
    message: string;
    attachmentPath?: string | null;
    screen?: string | null;
    preferHuman?: boolean;
  },
) {
  const settings = await loadSupportSettings(service);
  const triage = evaluateTriage({
    topic: input.topic,
    subject: input.subject,
    message: input.message,
    preferHuman: input.preferHuman,
    botOn: settings.bot_on,
    rules: settings.handoff_rules,
  });
  const { data, error } = await service
    .from("support_tickets")
    .insert({
      user_id: input.userId,
      customer_type: customerTypeForRole(input.role),
      subject: input.subject,
      topic: input.topic,
      priority: triage.priority ?? "Normal",
      status: "Open",
      needs_human: triage.needsHuman,
      handoff_reason: triage.handoffReason,
      screen: input.screen ?? null,
    })
    .select("*")
    .single();
  if (error || !data) throw error ?? new Error("Unable to create ticket.");
  await insertMessage(service, {
    ticketId: data.id,
    authorType: "customer",
    authorId: input.userId,
    authorName: input.name,
    body: input.message,
    attachmentPath: input.attachmentPath ?? null,
  });
  if (triage.needsHuman) {
    await addTicketTag(service, data.id, NEEDS_HUMAN_TAG, "#C4694A");
    await insertMessage(service, {
      ticketId: data.id,
      authorType: "event",
      authorName: "System",
      body: `Needs human: ${triage.handoffReason}`,
    });
  }
  return loadTicket(service, data.id, { customerVisibleOnly: true });
}

export function botCanAccess(ticket: { needs_human: boolean; status: string }, botOn: boolean): boolean {
  return botOn && !ticket.needs_human && ticket.status !== "Closed";
}

export { BOT_AUTHOR_NAME };
