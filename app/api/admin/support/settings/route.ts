import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { actorName, writeAuditLog } from "@/lib/admin-server";
import { loadSupportSettings, markNeedsHuman, supportService } from "@/lib/support-server";
import type { HandoffRules, ReplyTargets, SavedReply } from "@/lib/support-types";
import { isValidEmail } from "@/lib/password";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const service = supportService();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });
  return NextResponse.json({ settings: await loadSupportSettings(service) });
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const service = supportService();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const current = await loadSupportSettings(service);
  const body = await request.json().catch(() => ({}));
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (typeof body.bot_on === "boolean") patch.bot_on = body.bot_on;

  if (body.handoff_rules && typeof body.handoff_rules === "object") {
    const incoming = body.handoff_rules as Partial<HandoffRules>;
    patch.handoff_rules = {
      billing: incoming.billing ?? current.handoff_rules.billing,
      login: incoming.login ?? current.handoff_rules.login,
      upset: incoming.upset ?? current.handoff_rules.upset,
      deletion: incoming.deletion ?? current.handoff_rules.deletion,
      unsolved: incoming.unsolved ?? current.handoff_rules.unsolved,
      overdue: incoming.overdue ?? current.handoff_rules.overdue,
    };
  }

  if (typeof body.support_email === "string") {
    const email = body.support_email.trim();
    if (!isValidEmail(email)) return NextResponse.json({ error: "Enter a valid support email." }, { status: 400 });
    patch.support_email = email;
  }

  if (body.reply_targets && typeof body.reply_targets === "object") {
    const incoming = body.reply_targets as Partial<ReplyTargets>;
    const next = {
      High: Number(incoming.High ?? current.reply_targets.High),
      Normal: Number(incoming.Normal ?? current.reply_targets.Normal),
      Low: Number(incoming.Low ?? current.reply_targets.Low),
    };
    if (![next.High, next.Normal, next.Low].every((value) => Number.isFinite(value) && value > 0)) {
      return NextResponse.json({ error: "Reply targets must be hours greater than 0." }, { status: 400 });
    }
    patch.reply_targets = next;
  }

  if (Array.isArray(body.saved_replies)) {
    patch.saved_replies = (body.saved_replies as SavedReply[]).map((item, index) => ({
      id: item.id || `sr-${index + 1}`,
      title: item.title || "Saved reply",
      body: item.body || "",
    }));
  }

  const { error } = await service.from("support_settings").update(patch).eq("id", "default");
  if (error) {
    await service.from("support_settings").upsert({ id: "default", bot_on: false, ...patch });
  }

  if (body.bot_on === false) {
    const { data: open } = await service.from("support_tickets").select("id").neq("status", "Closed");
    for (const row of open ?? []) {
      await markNeedsHuman(service, String(row.id), "Support bot is off");
    }
  }

  await writeAuditLog({
    actorId: auth.user.id,
    actorName: actorName(auth.profile, auth.user),
    targetId: "support_settings",
    targetName: "Support settings",
    action: "Support settings updated",
    detail: typeof body.bot_on === "boolean" ? `bot_on=${body.bot_on}` : "Updated support settings",
  });

  return NextResponse.json({ settings: await loadSupportSettings(service) });
}
