import { NextResponse } from "next/server";
import { isValidEmail } from "@/lib/password";
import { allowGuestTicket, clientIp } from "@/lib/support-rate-limit";
import { addTicketTag, insertMessage, loadSupportSettings, supportService } from "@/lib/support-server";
import { NEEDS_HUMAN_TAG } from "@/lib/support-types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const honeypot = typeof body.company_website === "string" ? body.company_website.trim() : typeof body.website === "string" ? body.website.trim() : "";
  if (honeypot) {
    return NextResponse.json({ ok: true });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const message = typeof body.message === "string" ? body.message.trim() : typeof body.what_happened === "string" ? body.what_happened.trim() : "";
  if (!name) return NextResponse.json({ error: "Enter your name." }, { status: 400 });
  if (!isValidEmail(email)) return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });
  if (!message) return NextResponse.json({ error: "Tell us what happened." }, { status: 400 });

  if (!allowGuestTicket(clientIp(request), email)) {
    return NextResponse.json({ error: "Too many requests. Please wait and try again." }, { status: 429 });
  }

  const service = supportService();
  if (!service) return NextResponse.json({ error: "Support is not configured." }, { status: 503 });

  await loadSupportSettings(service);
  const { data, error } = await service
    .from("support_tickets")
    .insert({
      user_id: null,
      guest_name: name,
      guest_email: email,
      customer_type: "Guest",
      subject: "Need help logging in",
      topic: "Login",
      priority: "High",
      status: "Open",
      needs_human: true,
      handoff_reason: "Login or security",
    })
    .select("*")
    .single();
  if (error || !data) return NextResponse.json({ error: "Unable to create ticket." }, { status: 500 });

  await insertMessage(service, {
    ticketId: data.id,
    authorType: "customer",
    authorName: name,
    body: message,
  });
  await addTicketTag(service, data.id, NEEDS_HUMAN_TAG, "#C4694A");
  await insertMessage(service, {
    ticketId: data.id,
    authorType: "event",
    authorName: "System",
    body: "Needs human: Login or security",
  });

  return NextResponse.json({ ok: true, number: data.number });
}
