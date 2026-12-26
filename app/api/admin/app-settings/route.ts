import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { actorName, writeAuditLog } from "@/lib/admin-server";
import { loadCoverageGraceDays } from "@/lib/coverage-server";
import { DEFAULT_COVERAGE_GRACE_DAYS } from "@/lib/coverage";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const service = createServiceSupabase();
  if (!service) {
    return NextResponse.json({ coverage_grace_days: DEFAULT_COVERAGE_GRACE_DAYS });
  }
  return NextResponse.json({ coverage_grace_days: await loadCoverageGraceDays(service) });
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const body = await request.json().catch(() => ({}));
  const days = Number(body.coverage_grace_days ?? body.coverageGraceDays);
  if (!Number.isFinite(days) || days < 1 || days > 90) {
    return NextResponse.json({ error: "Coverage grace period must be between 1 and 90 days." }, { status: 400 });
  }
  const coverage_grace_days = Math.floor(days);
  const updated_at = new Date().toISOString();

  const { error } = await service.from("app_settings").upsert({ id: "default", coverage_grace_days, updated_at });
  if (error) return NextResponse.json({ error: "Unable to save coverage grace period." }, { status: 500 });
  await service.from("support_settings").update({ coverage_grace_days, updated_at }).eq("id", "default");

  await writeAuditLog({
    actorId: auth.user.id,
    actorName: actorName(auth.profile, auth.user),
    targetId: "app_settings",
    targetName: "Coverage grace period",
    action: "Coverage grace period updated",
    detail: `coverage_grace_days=${coverage_grace_days}`,
  });

  return NextResponse.json({ coverage_grace_days });
}
