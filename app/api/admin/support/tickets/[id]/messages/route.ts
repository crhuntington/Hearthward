import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { actorName, writeAuditLog } from "@/lib/admin-server";
import { insertMessage, loadTicket, markNeedsHuman, supportService } from "@/lib/support-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = supportService();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const { id } = await context.params;
  const ticket = await loadTicket(service, id, { customerVisibleOnly: false });
  if (!ticket) return NextResponse.json({ error: "Ticket not found." }, { status: 404 });

  const body = await request.json().catch(() => ({}));
  const text = typeof body.body === "string" ? body.body.trim() : typeof body.message === "string" ? body.message.trim() : "";
  if (!text) return NextResponse.json({ error: "Enter a message." }, { status: 400 });

  const actor = actorName(auth.profile, auth.user);
  const isNote = body.kind === "note" || body.author_type === "note" || body.internal === true;

  if (isNote) {
    await insertMessage(service, {
      ticketId: ticket.id,
      authorType: "note",
      authorId: auth.user.id,
      authorName: actor,
      body: text,
    });
    await writeAuditLog({
      actorId: auth.user.id,
      actorName: actor,
      targetId: ticket.id,
      targetName: ticket.subject,
      action: "Support internal note",
      detail: text,
    });
    return NextResponse.json({ ticket: await loadTicket(service, ticket.id, { customerVisibleOnly: false }) });
  }

  await insertMessage(service, {
    ticketId: ticket.id,
    authorType: "admin",
    authorId: auth.user.id,
    authorName: actor,
    body: text,
  });
  await markNeedsHuman(service, ticket.id, "Admin replied", {
    status: body.close ? "Closed" : "Waiting on customer",
    unread_for_customer: true,
    closed_at: body.close ? new Date().toISOString() : ticket.closed_at,
    close_reason: body.close ? (typeof body.close_reason === "string" && body.close_reason.trim() ? body.close_reason.trim() : "Closed after reply") : ticket.close_reason,
  });
  if (body.close) {
    await insertMessage(service, {
      ticketId: ticket.id,
      authorType: "event",
      authorName: actor,
      body: `Closed: ${typeof body.close_reason === "string" && body.close_reason.trim() ? body.close_reason.trim() : "Closed after reply"}`,
    });
  }
  await writeAuditLog({
    actorId: auth.user.id,
    actorName: actor,
    targetId: ticket.id,
    targetName: ticket.subject,
    action: body.close ? "Support reply and close" : "Support reply",
    detail: text,
  });
  return NextResponse.json({ ticket: await loadTicket(service, ticket.id, { customerVisibleOnly: false }) });
}
