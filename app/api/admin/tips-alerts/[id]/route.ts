import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { auditTipsChange, canWriteTipsAlerts, tipsService } from "@/lib/tips-alerts-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const service = tipsService();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });
  const { id } = await context.params;
  const { data: message } = await service.from("scheduled_messages").select("*").eq("id", id).maybeSingle();
  if (!message) return NextResponse.json({ error: "Message not found." }, { status: 404 });
  const { data: sends } = await service.from("message_sends").select("*").eq("message_id", id);
  const delivered = (sends ?? []).filter((row) => !row.failed_reason).length;
  const opened = (sends ?? []).filter((row) => row.opened_at).length;
  const tapped = (sends ?? []).filter((row) => row.tapped_at).length;
  return NextResponse.json({
    message,
    stats: { delivered, opened, tapped, failed: (sends ?? []).length - delivered, total: (sends ?? []).length },
    canWrite: canWriteTipsAlerts(auth),
  });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!canWriteTipsAlerts(auth)) return NextResponse.json({ error: "Read-only staff cannot edit tips." }, { status: 403 });
  const service = tipsService();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });
  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  for (const key of ["title", "body", "audience", "send_push", "send_email", "send_date", "send_time", "repeat_yearly", "system_key", "tip_key", "status"]) {
    if (body[key] !== undefined) patch[key] = body[key];
  }
  if (body.action === "pause") patch.status = "paused";
  if (body.action === "resume") patch.status = "scheduled";
  if (body.action === "send_again") {
    const { data: current } = await service.from("scheduled_messages").select("*").eq("id", id).maybeSingle();
    if (!current) return NextResponse.json({ error: "Message not found." }, { status: 404 });
    const today = new Date().toISOString().slice(0, 10);
    const { data, error } = await service
      .from("scheduled_messages")
      .insert({
        system_key: current.system_key,
        tip_key: current.tip_key,
        title: current.title,
        body: current.body,
        audience: current.audience,
        send_push: current.send_push,
        send_email: current.send_email,
        send_date: today,
        send_time: current.send_time,
        repeat_yearly: false,
        status: "scheduled",
        created_by: auth.user.id,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await auditTipsChange(auth, "Tip send again", current.title, data.id);
    return NextResponse.json({ message: data });
  }
  const { data, error } = await service.from("scheduled_messages").update(patch).eq("id", id).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const action =
    body.action === "pause" ? "Tip paused" : body.action === "resume" ? "Tip resumed" : "Tip edited";
  await auditTipsChange(auth, action, data.title, id);
  return NextResponse.json({ message: data });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!canWriteTipsAlerts(auth)) return NextResponse.json({ error: "Read-only staff cannot delete tips." }, { status: 403 });
  const service = tipsService();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });
  const { id } = await context.params;
  const { data: current } = await service.from("scheduled_messages").select("title").eq("id", id).maybeSingle();
  const { error } = await service.from("scheduled_messages").update({ status: "cancelled" }).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await auditTipsChange(auth, "Tip deleted", current?.title ?? id, id);
  return NextResponse.json({ ok: true });
}
