import { NextResponse } from "next/server";
import { requireBot } from "@/lib/bot-auth";
import { botCanAccess, loadSupportSettings, loadTicket, supportService } from "@/lib/support-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = requireBot(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = supportService();
  if (!service) return NextResponse.json({ error: "Support is not configured." }, { status: 503 });

  const settings = await loadSupportSettings(service);
  const { id } = await context.params;
  const ticket = await loadTicket(service, id, { customerVisibleOnly: true });
  if (!ticket) return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
  if (!botCanAccess(ticket, settings.bot_on)) {
    return NextResponse.json({ error: "This ticket is not available to the bot." }, { status: 403 });
  }

  return NextResponse.json({
    ticket: {
      id: ticket.id,
      number: ticket.number,
      subject: ticket.subject,
      topic: ticket.topic,
      priority: ticket.priority,
      status: ticket.status,
      customer_type: ticket.customer_type,
      screen: ticket.screen,
      created_at: ticket.created_at,
      updated_at: ticket.updated_at,
      messages: ticket.messages.map((message) => ({
        id: message.id,
        author_type: message.author_type,
        author_name: message.author_name,
        body: message.body,
        created_at: message.created_at,
      })),
    },
  });
}
