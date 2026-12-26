import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { actorName, writeAuditLog } from "@/lib/admin-server";
import { loadTicket, supportService } from "@/lib/support-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = supportService();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const grade = body.grade === "good" || body.bot_grade === "good" ? "good" : body.grade === "needs_work" || body.bot_grade === "needs_work" ? "needs_work" : null;
  if (!grade) return NextResponse.json({ error: "Choose Good answer or Needs work." }, { status: 400 });

  const { data: message } = await service.from("support_messages").select("*").eq("id", id).maybeSingle();
  if (!message || message.author_type !== "bot") {
    return NextResponse.json({ error: "Bot message not found." }, { status: 404 });
  }

  await service.from("support_messages").update({ bot_grade: grade }).eq("id", id);
  await writeAuditLog({
    actorId: auth.user.id,
    actorName: actorName(auth.profile, auth.user),
    targetId: message.ticket_id,
    targetName: message.ticket_id,
    action: grade === "good" ? "Bot answer graded good" : "Bot answer graded needs work",
    detail: grade,
  });
  return NextResponse.json({ ticket: await loadTicket(service, message.ticket_id, { customerVisibleOnly: false }) });
}
