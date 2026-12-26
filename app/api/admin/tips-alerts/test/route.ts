import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { auditTipsChange, canWriteTipsAlerts, sendAdminTest } from "@/lib/tips-alerts-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!canWriteTipsAlerts(auth)) return NextResponse.json({ error: "Read-only staff cannot send tests." }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const text = typeof body.body === "string" ? body.body.trim() : "";
  if (!title || !text) return NextResponse.json({ error: "Title and body are required." }, { status: 400 });
  const result = await sendAdminTest(auth, {
    title,
    body: text,
    system_key: typeof body.system_key === "string" ? body.system_key : null,
    send_push: body.send_push !== false,
    send_email: Boolean(body.send_email),
  });
  await auditTipsChange(auth, "Tip test sent", title);
  return NextResponse.json({ ok: true, to: auth.user.email, result });
}
