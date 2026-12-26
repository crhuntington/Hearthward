import { NextResponse } from "next/server";
import { requireHomeowner } from "@/lib/server-auth";
import { tipsService } from "@/lib/tips-alerts-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireHomeowner(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const service = tipsService();
  if (!service) return NextResponse.json({ error: "Service is not configured." }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  const keys = body.keys && typeof body.keys === "object" ? body.keys : null;
  if (!endpoint || !keys) return NextResponse.json({ error: "Subscription endpoint and keys are required." }, { status: 400 });
  const { error } = await service.from("push_subscriptions").upsert(
    {
      user_id: auth.user.id,
      endpoint,
      keys,
      device: typeof body.device === "string" ? body.device : null,
      last_ok_at: new Date().toISOString(),
    },
    { onConflict: "endpoint" },
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await requireHomeowner(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const service = tipsService();
  if (!service) return NextResponse.json({ error: "Service is not configured." }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  let query = service.from("push_subscriptions").delete().eq("user_id", auth.user.id);
  if (endpoint) query = query.eq("endpoint", endpoint);
  const { error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
