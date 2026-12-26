import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { createServiceSupabase } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const service = createServiceSupabase();
  if (!service) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const { data, error } = await service.from("audit_log").select("*").order("created_at", { ascending: false }).limit(500);
  if (error) return NextResponse.json({ error: "Unable to load the activity log." }, { status: 500 });

  const rows = (data ?? []).map((row) => ({
    id: row.id,
    at: new Date(row.created_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
    user: row.target_name || row.target_id || "—",
    action: row.action,
    details: row.detail || "",
    actor: row.actor_name || "Admin",
    category: "Admin Actions",
    created_at: row.created_at,
    target_id: row.target_id,
  }));

  return NextResponse.json({ rows });
}
