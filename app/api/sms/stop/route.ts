import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { isStopMessage } from "@/lib/sms-compliance";

export const dynamic = "force-dynamic";

function digits(value: string) {
  return value.replace(/\D/g, "");
}

export async function POST(request: Request) {
  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "SMS stop handling is not configured." }, { status: 503 });

  const body = await request.json().catch(() => ({}));
  const phone = typeof body.phone === "string" ? body.phone.trim() : typeof body.From === "string" ? body.From.trim() : "";
  const text = typeof body.body === "string" ? body.body : typeof body.Body === "string" ? body.Body : "STOP";
  const clientId = typeof body.client_id === "string" ? body.client_id : "";
  const agentId = typeof body.agent_id === "string" ? body.agent_id : "";

  if (!isStopMessage(text) && text.trim().toUpperCase() !== "STOP") {
    return NextResponse.json({ error: "Only STOP is accepted on this endpoint." }, { status: 400 });
  }
  if (!phone && !clientId) {
    return NextResponse.json({ error: "Phone or client id is required." }, { status: 400 });
  }

  const now = new Date().toISOString();
  let query = service.from("text_consent").update({ opted_out_at: now }).is("opted_out_at", null);
  if (agentId) query = query.eq("agent_id", agentId);
  if (clientId) query = query.eq("client_id", clientId);

  const { data, error } = await query.select("id, phone, client_id, agent_id");
  if (error) return NextResponse.json({ error: "Unable to record the opt-out." }, { status: 500 });

  let updated = data ?? [];
  if (phone) {
    const needle = digits(phone);
    const { data: rows } = await service.from("text_consent").select("id, phone, client_id, agent_id, opted_out_at");
    const matches = (rows ?? []).filter((row) => digits(String(row.phone ?? "")) === needle && needle.length >= 7);
    for (const row of matches) {
      if (!row.opted_out_at) {
        await service.from("text_consent").update({ opted_out_at: now }).eq("id", row.id);
      }
    }
    updated = matches;
  }

  return NextResponse.json({ ok: true, opted_out_at: now, updated: updated.length });
}
