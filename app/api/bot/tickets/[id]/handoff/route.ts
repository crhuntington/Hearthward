import { NextResponse } from "next/server";
import { requireBot } from "@/lib/bot-auth";
import { loadSupportSettings, loadTicket, markNeedsHuman, supportService } from "@/lib/support-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = requireBot(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = supportService();
  if (!service) return NextResponse.json({ error: "Support is not configured." }, { status: 503 });

  await loadSupportSettings(service);
  const { id } = await context.params;
  const ticket = await loadTicket(service, id, { customerVisibleOnly: true });
  if (!ticket) return NextResponse.json({ error: "Ticket not found." }, { status: 404 });

  const body = await request.json().catch(() => ({}));
  const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : typeof body.handoff_reason === "string" && body.handoff_reason.trim() ? body.handoff_reason.trim() : "Bot handed off to a person";
  await markNeedsHuman(service, ticket.id, reason);
  return NextResponse.json({ ticket: await loadTicket(service, ticket.id, { customerVisibleOnly: true }) });
}
