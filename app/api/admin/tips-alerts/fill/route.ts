import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { auditTipsChange, canWriteTipsAlerts, fillScheduledCalendar } from "@/lib/tips-alerts-server";
import type { EmailCadence, FillCadence } from "@/lib/tips-schedule";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!canWriteTipsAlerts(auth)) return NextResponse.json({ error: "Read-only staff cannot fill the calendar." }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  const months = body.months === 3 || body.months === 6 || body.months === 12 ? body.months : 3;
  const cadence: FillCadence = body.cadence === "biweekly" ? "biweekly" : "weekly";
  const weekday = Number.isInteger(body.weekday) ? Number(body.weekday) : 2;
  const time = typeof body.time === "string" ? body.time : "09:00";
  const emailCadence: EmailCadence = ["every", "every_other", "monthly", "none"].includes(body.emailCadence)
    ? body.emailCadence
    : "none";
  try {
    const result = await fillScheduledCalendar({
      months,
      cadence,
      weekday,
      time,
      emailCadence,
      createdBy: auth.user.id,
    });
    await auditTipsChange(auth, "Fill the calendar", `${result.created} tips over ${months} months`);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to fill the calendar." }, { status: 400 });
  }
}
