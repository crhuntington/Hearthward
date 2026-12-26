import { redirect } from "next/navigation";
import { AdminPortal } from "@/components/admin/AdminPortal";
import { createServerSupabase } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

function portalForRole(role: Profile["role"], onboardingCompleted: boolean) {
  if (!onboardingCompleted) return "/onboarding";
  if (role === "agent") return "/agent";
  if (role === "lender") return "/lender";
  if (role === "admin") return "/admin";
  return "/dashboard";
}

export default async function AdminPage() {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        const { data: profile } = await supabase.from("profiles").select("*").eq("id", data.user.id).maybeSingle();
        const typed = (profile as Profile | null) ?? null;
        if (!typed || typed.role !== "admin") {
          redirect(typed ? portalForRole(typed.role, typed.onboarding_completed) : "/login");
        }
      }
    }
  }

  return <AdminPortal />;
}
