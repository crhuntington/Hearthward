import { NextResponse } from "next/server";
import { requireUser } from "@/lib/server-auth";
import { createCustomerTicket, hydrateTickets, loadSupportSettings, supportService } from "@/lib/support-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = supportService();
  if (!service) return NextResponse.json({ error: "Support is not configured." }, { status: 503 });

  const { data, error } = await service
    .from("support_tickets")
    .select("*")
    .eq("user_id", auth.user.id)
    .order("updated_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Unable to load tickets." }, { status: 500 });

  const tickets = await hydrateTickets(service, data ?? [], { customerVisibleOnly: true });
  const unread = tickets.filter((ticket) => ticket.unread_for_customer).length;
  return NextResponse.json({ tickets, unread });
}

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = supportService();
  if (!service) return NextResponse.json({ error: "Support is not configured." }, { status: 503 });

  const body = await request.json().catch(() => ({}));
  const topic = typeof body.topic === "string" ? body.topic.trim() : "";
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!topic || !subject || !message) {
    return NextResponse.json({ error: "Topic, subject, and message are required." }, { status: 400 });
  }

  try {
    await loadSupportSettings(service);
    const ticket = await createCustomerTicket(service, {
      userId: auth.user.id,
      role: auth.profile.role,
      name: auth.profile.full_name || auth.user.email || "Customer",
      topic,
      subject,
      message,
      attachmentPath: typeof body.attachment_path === "string" ? body.attachment_path : null,
      screen: typeof body.screen === "string" ? body.screen : null,
      preferHuman: Boolean(body.prefer_human),
    });
    return NextResponse.json({ ticket });
  } catch {
    return NextResponse.json({ error: "Unable to create ticket." }, { status: 500 });
  }
}
