import { NextResponse } from "next/server";
import { requireUser } from "@/lib/server-auth";
import { insertMessage, loadSupportSettings, loadTicket, markNeedsHuman, supportService } from "@/lib/support-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = supportService();
  if (!service) return NextResponse.json({ error: "Support is not configured." }, { status: 503 });

  const { id } = await context.params;
  const ticket = await loadTicket(service, id, { customerVisibleOnly: false });
  if (!ticket || ticket.user_id !== auth.user.id) {
    return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
  }

  const body = await request.json().catch(() => ({}));
  const settings = await loadSupportSettings(service);

  if (body.action === "mark_read") {
    await service.from("support_tickets").update({ unread_for_customer: false }).eq("id", ticket.id);
    return NextResponse.json({ ticket: await loadTicket(service, ticket.id, { customerVisibleOnly: true }) });
  }

  if (body.action === "request_human") {
    await markNeedsHuman(service, ticket.id, "Customer asked for a person", { status: ticket.status === "Closed" ? "Open" : ticket.status });
    return NextResponse.json({ ticket: await loadTicket(service, ticket.id, { customerVisibleOnly: true }) });
  }

  if (body.action === "rate") {
    const rating = body.rating === "yes" || body.rating === "no" ? body.rating : null;
    if (!rating) return NextResponse.json({ error: "Choose yes or no." }, { status: 400 });
    await service.from("support_tickets").update({ rating, updated_at: new Date().toISOString() }).eq("id", ticket.id);
    if (rating === "no" && settings.handoff_rules.unsolved) {
      await markNeedsHuman(service, ticket.id, "Bot's answer didn't solve it", { status: "Open", closed_at: null, close_reason: null });
    }
    return NextResponse.json({ ticket: await loadTicket(service, ticket.id, { customerVisibleOnly: true }) });
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) return NextResponse.json({ error: "Enter a reply." }, { status: 400 });

  const reopen = ticket.status === "Closed";
  await insertMessage(service, {
    ticketId: ticket.id,
    authorType: "customer",
    authorId: auth.user.id,
    authorName: auth.profile.full_name || auth.user.email || "Customer",
    body: message,
    attachmentPath: typeof body.attachment_path === "string" ? body.attachment_path : null,
  });
  await service
    .from("support_tickets")
    .update({
      status: "Open",
      closed_at: reopen ? null : ticket.closed_at,
      close_reason: reopen ? null : ticket.close_reason,
      unread_for_customer: false,
      updated_at: new Date().toISOString(),
    })
    .eq("id", ticket.id);
  if (reopen) {
    await insertMessage(service, { ticketId: ticket.id, authorType: "event", authorName: "System", body: "Ticket reopened by customer reply" });
  }
  if (!settings.bot_on) {
    await markNeedsHuman(service, ticket.id, "Support bot is off");
  }
  return NextResponse.json({ ticket: await loadTicket(service, ticket.id, { customerVisibleOnly: true }) });
}
