import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  return NextResponse.json({
    ok: true,
    user: {
      id: auth.user.id,
      email: auth.user.email ?? null,
    },
    profile: {
      id: auth.profile.id,
      email: auth.profile.email,
      full_name: auth.profile.full_name,
      role: auth.profile.role,
    },
    adminRole: auth.adminRole,
    isSuperAdmin: auth.isSuperAdmin,
  });
}
