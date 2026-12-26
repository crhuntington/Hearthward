import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { findOwnedClient, loadAgentOwnedClients, type AgentOwnedClient } from "@/lib/agent-clients";
import { requireAgent } from "@/lib/server-auth";
import { smsSkipReason, withSmsOptOut, type TextConsentRow } from "@/lib/sms-compliance";

export const dynamic = "force-dynamic";

type RecipientInput = { client_id: string; client_name?: string | null };

function asChannels(value: unknown): string[] {
  if (!Array.isArray(value) || !value.length) return ["in_app"];
  return value.map((item) => String(item)).filter(Boolean);
}

async function loadMessage(supabase: SupabaseClient, agentId: string, id: string) {
  const { data } = await supabase.from("bulk_messages").select("*").eq("id", id).eq("agent_id", agentId).maybeSingle();
  return data;
}

export async function GET(request: Request) {
  const auth = await requireAgent(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { data, error } = await auth.supabase
    .from("bulk_messages")
    .select("*")
    .eq("agent_id", auth.user.id)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Unable to load bulk messages." }, { status: 500 });

  const ids = (data ?? []).map((row) => row.id);
  const { data: recipients } = ids.length
    ? await auth.supabase.from("bulk_message_recipients").select("*").in("bulk_message_id", ids)
    : { data: [] };

  return NextResponse.json({ messages: data ?? [], recipients: recipients ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireAgent(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => ({}));
  const text = typeof body.body === "string" ? body.body.trim() : "";
  const audience = typeof body.audience === "string" ? body.audience.trim() : "";
  if (!text || !audience) return NextResponse.json({ error: "Message body and audience are required." }, { status: 400 });

  const idempotencyKey = typeof body.idempotency_key === "string" ? body.idempotency_key.trim() : "";
  if (idempotencyKey) {
    const { data: existing } = await auth.supabase
      .from("bulk_messages")
      .select("*")
      .eq("idempotency_key", idempotencyKey)
      .eq("agent_id", auth.user.id)
      .maybeSingle();
    if (existing) {
      const { data: recipients } = await auth.supabase.from("bulk_message_recipients").select("*").eq("bulk_message_id", existing.id);
      return NextResponse.json({ message: existing, recipients: recipients ?? [], deduped: true });
    }
  }

  const action = typeof body.action === "string" ? body.action : "draft";
  const channels = asChannels(body.channels);
  const recipients = Array.isArray(body.recipients) ? (body.recipients as RecipientInput[]) : [];
  const owned = await loadAgentOwnedClients(auth.supabase, auth.user.id);

  for (const recipient of recipients) {
    if (!recipient?.client_id || !findOwnedClient(owned, recipient.client_id)) {
      return NextResponse.json({ error: "Every recipient must belong to the signed-in agent." }, { status: 403 });
    }
  }

  const status = action === "schedule" ? "scheduled" : action === "send" ? "sending" : "draft";
  const { data: created, error } = await auth.supabase
    .from("bulk_messages")
    .insert({
      agent_id: auth.user.id,
      title: typeof body.title === "string" ? body.title : null,
      body: text,
      audience,
      channels,
      status,
      send_at: typeof body.send_at === "string" ? body.send_at : null,
      idempotency_key: idempotencyKey || null,
    })
    .select("*")
    .single();

  if (error) {
    if (idempotencyKey && /duplicate|unique/i.test(error.message)) {
      const { data: existing } = await auth.supabase
        .from("bulk_messages")
        .select("*")
        .eq("idempotency_key", idempotencyKey)
        .eq("agent_id", auth.user.id)
        .maybeSingle();
      if (existing) {
        const { data: existingRecipients } = await auth.supabase.from("bulk_message_recipients").select("*").eq("bulk_message_id", existing.id);
        return NextResponse.json({ message: existing, recipients: existingRecipients ?? [], deduped: true });
      }
    }
    return NextResponse.json({ error: "Unable to save the bulk message." }, { status: 500 });
  }

  if (action !== "send") {
    return NextResponse.json({ message: created, recipients: [] });
  }

  const result = await deliverBulkMessage(auth.supabase, auth.user.id, created, recipients, owned, channels, text);
  return NextResponse.json(result);
}

export async function PATCH(request: Request) {
  const auth = await requireAgent(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => ({}));
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "Bulk message id is required." }, { status: 400 });

  const current = await loadMessage(auth.supabase, auth.user.id, id);
  if (!current) return NextResponse.json({ error: "Bulk message not found." }, { status: 404 });

  const action = typeof body.action === "string" ? body.action : "update";
  if (action === "cancel") {
    if (current.status === "sent") return NextResponse.json({ error: "Sent messages cannot be cancelled." }, { status: 400 });
    const { data } = await auth.supabase
      .from("bulk_messages")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("agent_id", auth.user.id)
      .select("*")
      .single();
    return NextResponse.json({ message: data });
  }

  if (action === "send") {
    if (current.status === "sent" || current.status === "sending") {
      const { data: recipients } = await auth.supabase.from("bulk_message_recipients").select("*").eq("bulk_message_id", id);
      return NextResponse.json({ message: current, recipients: recipients ?? [], deduped: true });
    }
    const recipients = Array.isArray(body.recipients) ? (body.recipients as RecipientInput[]) : [];
    const owned = await loadAgentOwnedClients(auth.supabase, auth.user.id);
    for (const recipient of recipients) {
      if (!recipient?.client_id || !findOwnedClient(owned, recipient.client_id)) {
        return NextResponse.json({ error: "Every recipient must belong to the signed-in agent." }, { status: 403 });
      }
    }
    await auth.supabase.from("bulk_messages").update({ status: "sending", updated_at: new Date().toISOString() }).eq("id", id).eq("agent_id", auth.user.id);
    const result = await deliverBulkMessage(
      auth.supabase,
      auth.user.id,
      { ...current, status: "sending" },
      recipients,
      owned,
      asChannels(body.channels ?? current.channels),
      typeof body.body === "string" ? body.body : current.body,
    );
    return NextResponse.json(result);
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.title === "string") patch.title = body.title;
  if (typeof body.body === "string") patch.body = body.body;
  if (typeof body.audience === "string") patch.audience = body.audience;
  if (Array.isArray(body.channels)) patch.channels = asChannels(body.channels);
  if (typeof body.send_at === "string") patch.send_at = body.send_at;
  if (action === "schedule") patch.status = "scheduled";
  if (typeof body.status === "string" && ["draft", "scheduled", "cancelled"].includes(body.status)) patch.status = body.status;

  const { data, error } = await auth.supabase
    .from("bulk_messages")
    .update(patch)
    .eq("id", id)
    .eq("agent_id", auth.user.id)
    .select("*")
    .maybeSingle();
  if (error || !data) return NextResponse.json({ error: "Unable to update the bulk message." }, { status: 500 });
  return NextResponse.json({ message: data });
}

async function deliverBulkMessage(
  supabase: SupabaseClient,
  agentId: string,
  message: { id: string },
  recipients: RecipientInput[],
  owned: AgentOwnedClient[],
  channels: string[],
  body: string,
) {
  const clientIds = recipients.map((item) => item.client_id);
  const { data: consents } = clientIds.length
    ? await supabase.from("text_consent").select("*").eq("agent_id", agentId).in("client_id", clientIds)
    : { data: [] };
  const consentMap = new Map((consents ?? []).map((row) => [String(row.client_id), row as TextConsentRow]));
  const now = new Date();
  const rows: Record<string, unknown>[] = [];

  for (const recipient of recipients) {
    const ownedClient = findOwnedClient(owned, recipient.client_id);
    const clientName = recipient.client_name || ownedClient?.name || null;
    for (const channel of channels) {
      const normalized = channel.toLowerCase().replace("-", "_");
      if (normalized === "text" || normalized === "sms") {
        const skip = smsSkipReason(consentMap.get(recipient.client_id) ?? consentMap.get(ownedClient?.clientId ?? ""), now);
        if (skip) {
          rows.push({
            bulk_message_id: message.id,
            client_id: recipient.client_id,
            client_name: clientName,
            channel: "text",
            status: skip,
            error_reason: skip,
          });
          continue;
        }
        rows.push({
          bulk_message_id: message.id,
          client_id: recipient.client_id,
          client_name: clientName,
          channel: "text",
          status: "sent",
          sent_at: now.toISOString(),
          error_reason: null,
        });
        continue;
      }
      rows.push({
        bulk_message_id: message.id,
        client_id: recipient.client_id,
        client_name: clientName,
        channel: normalized === "email" ? "email" : "in_app",
        status: "sent",
        sent_at: now.toISOString(),
      });
    }
  }

  if (rows.length) {
    await supabase.from("bulk_message_recipients").insert(rows);
  }

  const { data: updated } = await supabase
    .from("bulk_messages")
    .update({ status: "sent", body: channels.some((item) => /text|sms/i.test(item)) ? withSmsOptOut(body) : body, updated_at: now.toISOString() })
    .eq("id", message.id)
    .eq("agent_id", agentId)
    .select("*")
    .single();

  const { data: saved } = await supabase.from("bulk_message_recipients").select("*").eq("bulk_message_id", message.id);
  return { message: updated, recipients: saved ?? [] };
}
