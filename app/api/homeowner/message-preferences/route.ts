import { NextResponse } from "next/server";
import { requireHomeowner } from "@/lib/server-auth";
import { loadPreferences, upsertPreferences } from "@/lib/tips-alerts-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireHomeowner(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const prefs = await loadPreferences(auth.user.id);
  await upsertPreferences(auth.user.id, { record_open: true });
  return NextResponse.json({
    preferences: prefs,
    vapidPublicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null,
  });
}

export async function PUT(request: Request) {
  const auth = await requireHomeowner(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json().catch(() => ({}));
  const prefs = await upsertPreferences(auth.user.id, {
    push_tips: typeof body.push_tips === "boolean" ? body.push_tips : undefined,
    email_tips: typeof body.email_tips === "boolean" ? body.email_tips : undefined,
    push_tasks: typeof body.push_tasks === "boolean" ? body.push_tasks : undefined,
    email_report: typeof body.email_report === "boolean" ? body.email_report : undefined,
    timezone: typeof body.timezone === "string" ? body.timezone : undefined,
    tip_of_week_hidden_until:
      body.tip_of_week_hidden_until === null || typeof body.tip_of_week_hidden_until === "string"
        ? body.tip_of_week_hidden_until
        : undefined,
    unsubscribed_at: body.email_tips === true || body.email_report === true ? null : undefined,
    record_open: true,
  });
  return NextResponse.json({ preferences: prefs });
}
