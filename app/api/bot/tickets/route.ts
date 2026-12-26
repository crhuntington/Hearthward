import { NextResponse } from "next/server";
import { requireBot } from "@/lib/bot-auth";
import { applyOverdueHandoffs, hydrateTickets, loadSupportSettings, supportService } from "@/lib/support-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = requireBot(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = supportService();
  if (!service) return NextResponse.json({ error: "Support is not configured." }, { status: 503 });

  const settings = await loadSupportSettings(service);
  if (!settings.bot_on) return NextResponse.json({ tickets: [] });

  await applyOverdueHandoffs(service, settings);
  const { data, error } = await service
    .from("support_tickets")
    .select("*")
    .eq("needs_human", false)
    .neq("status", "Closed")
    .order("updated_at", { ascending: true });
  if (error) return NextResponse.json({ error: "Unable to load tickets." }, { status: 500 });

  const tickets = await hydrateTickets(service, data ?? [], { customerVisibleOnly: true, settings });
  return NextResponse.json({
    tickets: tickets.map((ticket) => ({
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
    })),
  });
}
