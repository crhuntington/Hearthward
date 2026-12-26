import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";
import { runSendTipsJob } from "@/lib/tips-alerts-server";

export const dynamic = "force-dynamic";

async function authorized(request: Request): Promise<boolean> {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") || request.headers.get("x-cron-secret") || "";
  if (secret && (header === secret || header === `Bearer ${secret}`)) return true;
  const auth = await requireAdmin(request, { requireSuperAdmin: true });
  return auth.ok;
}

export async function POST(request: Request) {
  if (!(await authorized(request))) {
    return NextResponse.json({ error: "Cron authorization required." }, { status: 401 });
  }
  const summary = await runSendTipsJob();
  return NextResponse.json(summary);
}

export async function GET(request: Request) {
  return POST(request);
}
