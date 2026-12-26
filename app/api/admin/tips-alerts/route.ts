import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { auditTipsChange, canWriteTipsAlerts, loadAdminTipsDashboard, tipsService } from "@/lib/tips-alerts-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const dashboard = await loadAdminTipsDashboard();
  return NextResponse.json({ ...dashboard, canWrite: canWriteTipsAlerts(auth) });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!canWriteTipsAlerts(auth)) return NextResponse.json({ error: "Read-only staff cannot schedule tips." }, { status: 403 });
  const service = tipsService();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const text = typeof body.body === "string" ? body.body.trim() : "";
  const sendDate = typeof body.send_date === "string" ? body.send_date : "";
  if (!title || !text || !sendDate) return NextResponse.json({ error: "Title, body, and date are required." }, { status: 400 });
  const audience = ["has", "all", "agent", "noagent", "away"].includes(body.audience) ? body.audience : "has";
  const row = {
    system_key: typeof body.system_key === "string" ? body.system_key : null,
    tip_key: typeof body.tip_key === "string" ? body.tip_key : null,
    title,
    body: text,
    audience,
    send_push: body.send_push !== false,
    send_email: Boolean(body.send_email),
    send_date: sendDate,
    send_time: typeof body.send_time === "string" ? body.send_time : "09:00",
    repeat_yearly: Boolean(body.repeat_yearly),
    status: "scheduled",
    created_by: auth.user.id,
  };
  const { data, error } = await service.from("scheduled_messages").insert(row).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await auditTipsChange(auth, "Tip scheduled", title, data.id);
  return NextResponse.json({ message: data });
}
