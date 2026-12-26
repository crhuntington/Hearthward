import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { AUTO_MESSAGE_IDS, auditTipsChange, canWriteTipsAlerts, loadMessageSettings, tipsService } from "@/lib/tips-alerts-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return NextResponse.json({ settings: await loadMessageSettings(), canWrite: canWriteTipsAlerts(auth) });
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!canWriteTipsAlerts(auth)) return NextResponse.json({ error: "Read-only staff cannot change settings." }, { status: 403 });
  const service = tipsService();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const current = await loadMessageSettings();
  const weekly = body.weekly_limit === undefined ? current.weekly_limit : Number(body.weekly_limit);
  if (!Number.isFinite(weekly) || weekly < 0 || weekly > 14) {
    return NextResponse.json({ error: "Weekly limit must be between 0 and 14." }, { status: 400 });
  }
  const patch = {
    id: "default",
    weekly_limit: weekly,
    auto_monthly_report: typeof body.auto_monthly_report === "boolean" ? body.auto_monthly_report : current.auto_monthly_report,
    auto_log_cost: typeof body.auto_log_cost === "boolean" ? body.auto_log_cost : current.auto_log_cost,
    auto_we_miss_you: typeof body.auto_we_miss_you === "boolean" ? body.auto_we_miss_you : current.auto_we_miss_you,
    updated_at: new Date().toISOString(),
  };
  const { error } = await service.from("message_settings").upsert(patch);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await service.from("scheduled_messages").update({ status: patch.auto_monthly_report ? "scheduled" : "paused" }).eq("id", AUTO_MESSAGE_IDS.monthly);
  await service.from("scheduled_messages").update({ status: patch.auto_log_cost ? "scheduled" : "paused" }).eq("id", AUTO_MESSAGE_IDS.logCost);
  await service.from("scheduled_messages").update({ status: patch.auto_we_miss_you ? "scheduled" : "paused" }).eq("id", AUTO_MESSAGE_IDS.missYou);
  await auditTipsChange(auth, "Tips settings changed", JSON.stringify(patch));
  return NextResponse.json({ settings: patch });
}
