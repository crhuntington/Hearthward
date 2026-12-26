import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { actorName, writeAuditLog } from "@/lib/admin-server";
import {
  addTicketTag,
  applyOverdueHandoffs,
  hydrateTickets,
  insertMessage,
  loadSupportSettings,
  loadTicket,
  supportService,
} from "@/lib/support-server";
import { NEEDS_HUMAN_TAG, customerTypeForRole, type SupportPriority } from "@/lib/support-types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = supportService();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const settings = await loadSupportSettings(service);
  await applyOverdueHandoffs(service, settings);
  const { data, error } = await service.from("support_tickets").select("*").order("updated_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Unable to load tickets." }, { status: 500 });
  const tickets = await hydrateTickets(service, data ?? [], { customerVisibleOnly: false, settings });
  const { data: tags } = await service.from("support_tags").select("*").order("name");
  return NextResponse.json({ tickets, settings, tags: tags ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = supportService();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const body = await request.json().catch(() => ({}));
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const topic = typeof body.topic === "string" ? body.topic.trim() : "Account";
  const message = typeof body.message === "string" ? body.message.trim() : subject;
  const priority = (["High", "Normal", "Low"] as SupportPriority[]).includes(body.priority) ? body.priority : "Normal";
  if (!subject) return NextResponse.json({ error: "Enter a subject." }, { status: 400 });

  let userId: string | null = typeof body.user_id === "string" ? body.user_id : typeof body.customerId === "string" ? body.customerId : null;
  let customerType = typeof body.customer_type === "string" ? body.customer_type : "Homeowner";
  const guestName: string | null = typeof body.guest_name === "string" ? body.guest_name.trim() : null;
  const guestEmail: string | null = typeof body.guest_email === "string" ? body.guest_email.trim() : null;

  if (userId) {
    const { data: profile } = await service.from("profiles").select("id, role, full_name, email").eq("id", userId).maybeSingle();
    if (profile) customerType = customerTypeForRole(profile.role);
    else userId = null;
  }

  const settings = await loadSupportSettings(service);
  const needsHuman = true;
  const { data, error } = await service
    .from("support_tickets")
    .insert({
      user_id: userId,
      guest_name: guestName,
      guest_email: guestEmail,
      customer_type: customerType,
      subject,
      topic,
      priority,
      status: "Open",
      needs_human: needsHuman,
      handoff_reason: settings.bot_on ? "Created by admin" : "Support bot is off",
    })
    .select("*")
    .single();
  if (error || !data) return NextResponse.json({ error: "Unable to create ticket." }, { status: 500 });

  await insertMessage(service, {
    ticketId: data.id,
    authorType: "admin",
    authorId: auth.user.id,
    authorName: actorName(auth.profile, auth.user),
    body: message || subject,
  });
  await addTicketTag(service, data.id, NEEDS_HUMAN_TAG, "#C4694A");
  await writeAuditLog({
    actorId: auth.user.id,
    actorName: actorName(auth.profile, auth.user),
    targetId: data.id,
    targetName: subject,
    action: "Support ticket created",
    detail: subject,
  });

  return NextResponse.json({ ticket: await loadTicket(service, data.id, { customerVisibleOnly: false }) });
}
