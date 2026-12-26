import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { actorName, writeAuditLog } from "@/lib/admin-server";
import {
  addTicketTag,
  insertMessage,
  loadSupportSettings,
  loadTicket,
  markNeedsHuman,
  removeTicketTag,
  supportService,
} from "@/lib/support-server";
import { NEEDS_HUMAN_TAG, type SupportPriority, type SupportStatus } from "@/lib/support-types";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = supportService();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const { id } = await context.params;
  const ticket = await loadTicket(service, id, { customerVisibleOnly: false });
  if (!ticket) return NextResponse.json({ error: "Ticket not found." }, { status: 404 });

  const body = await request.json().catch(() => ({}));
  const action = typeof body.action === "string" ? body.action : "";
  const actor = actorName(auth.profile, auth.user);
  const settings = await loadSupportSettings(service);
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  let auditAction = "Support ticket updated";
  let auditDetail = action || "Updated ticket";

  if (action === "assign" || typeof body.assigned_to === "string") {
    const assigned = typeof body.assigned_to === "string" ? body.assigned_to : actor;
    patch.assigned_to = assigned === "Unassigned" ? null : assigned;
    await markNeedsHuman(service, ticket.id, "Assigned to a person");
    auditAction = "Support ticket assigned";
    auditDetail = String(patch.assigned_to ?? "Unassigned");
  }

  if (action === "priority" || body.priority) {
    const priority = body.priority as SupportPriority;
    if (!["High", "Normal", "Low"].includes(priority)) {
      return NextResponse.json({ error: "Choose High, Normal, or Low." }, { status: 400 });
    }
    patch.priority = priority;
    auditAction = "Support priority changed";
    auditDetail = priority;
  }

  if (action === "topic" || typeof body.topic === "string") {
    patch.topic = String(body.topic).trim() || ticket.topic;
    auditAction = "Support topic changed";
    auditDetail = String(patch.topic);
  }

  if (action === "tags" && Array.isArray(body.tags)) {
    const nextTags = body.tags.map((item: unknown) => String(item).trim()).filter(Boolean);
    for (const existing of ticket.tags) {
      if (!nextTags.includes(existing) && existing !== NEEDS_HUMAN_TAG) {
        await removeTicketTag(service, ticket.id, existing);
      }
    }
    for (const tag of nextTags) {
      await addTicketTag(service, ticket.id, tag, tag === NEEDS_HUMAN_TAG ? "#C4694A" : "#3D4B5C");
    }
    if (nextTags.includes(NEEDS_HUMAN_TAG)) {
      await markNeedsHuman(service, ticket.id, ticket.handoff_reason || "Tagged Needs human");
    }
    auditAction = "Support tags updated";
    auditDetail = nextTags.join(", ");
  }

  if (action === "close") {
    const reason = typeof body.close_reason === "string" ? body.close_reason.trim() : typeof body.reason === "string" ? body.reason.trim() : "";
    if (!reason) return NextResponse.json({ error: "Enter a close reason." }, { status: 400 });
    patch.status = "Closed" satisfies SupportStatus;
    patch.closed_at = new Date().toISOString();
    patch.close_reason = reason;
    await insertMessage(service, { ticketId: ticket.id, authorType: "event", authorName: actor, body: `Closed: ${reason}` });
    auditAction = "Support ticket closed";
    auditDetail = reason;
  }

  if (action === "reopen") {
    patch.status = "Open";
    patch.closed_at = null;
    patch.close_reason = null;
    await insertMessage(service, { ticketId: ticket.id, authorType: "event", authorName: actor, body: "Ticket reopened" });
    auditAction = "Support ticket reopened";
  }

  if (action === "waiting") {
    patch.status = "Waiting on customer";
    auditAction = "Support ticket waiting on customer";
  }

  if (action === "take_over") {
    patch.assigned_to = actor;
    await markNeedsHuman(service, ticket.id, "Admin took over", { assigned_to: actor });
    auditAction = "Support ticket taken over";
    auditDetail = actor;
  }

  if (action === "give_to_bot") {
    if (!settings.bot_on) {
      return NextResponse.json({ error: "Turn the support bot on before giving a ticket to the bot." }, { status: 400 });
    }
    patch.needs_human = false;
    patch.handoff_reason = null;
    await removeTicketTag(service, ticket.id, NEEDS_HUMAN_TAG);
    await insertMessage(service, { ticketId: ticket.id, authorType: "event", authorName: actor, body: "Given to bot" });
    auditAction = "Support ticket given to bot";
  }

  const { error } = await service.from("support_tickets").update(patch).eq("id", ticket.id);
  if (error) return NextResponse.json({ error: "Unable to update ticket." }, { status: 500 });

  await writeAuditLog({
    actorId: auth.user.id,
    actorName: actor,
    targetId: ticket.id,
    targetName: ticket.subject,
    action: auditAction,
    detail: auditDetail,
  });

  return NextResponse.json({ ticket: await loadTicket(service, ticket.id, { customerVisibleOnly: false }) });
}
