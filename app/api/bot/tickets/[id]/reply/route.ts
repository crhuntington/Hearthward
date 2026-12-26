import { NextResponse } from "next/server";
import { requireBot } from "@/lib/bot-auth";
import { BOT_AUTHOR_NAME, insertMessage, loadSupportSettings, loadTicket, supportService } from "@/lib/support-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = requireBot(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = supportService();
  if (!service) return NextResponse.json({ error: "Support is not configured." }, { status: 503 });

  const settings = await loadSupportSettings(service);
  const { id } = await context.params;
  const ticket = await loadTicket(service, id, { customerVisibleOnly: true });
  if (!ticket) return NextResponse.json({ error: "Ticket not found." }, { status: 404 });

  if (!settings.bot_on || ticket.needs_human) {
    return NextResponse.json({ error: "Bot replies are blocked while this ticket needs a person." }, { status: 403 });
  }
  if (ticket.status === "Closed") {
    return NextResponse.json({ error: "This ticket is closed." }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const message = typeof body.message === "string" ? body.message.trim() : typeof body.body === "string" ? body.body.trim() : "";
  if (!message) return NextResponse.json({ error: "Enter a reply." }, { status: 400 });

  await insertMessage(service, {
    ticketId: ticket.id,
    authorType: "bot",
    authorName: BOT_AUTHOR_NAME,
    body: message,
  });
  await service
    .from("support_tickets")
    .update({
      status: "Waiting on customer",
      unread_for_customer: true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", ticket.id);

  return NextResponse.json({ ticket: await loadTicket(service, ticket.id, { customerVisibleOnly: true }) });
}
