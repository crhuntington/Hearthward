import { mapProfileToCustomer, type AdminCustomer } from "@/lib/admin-store";
import { isDemoSession } from "@/lib/demo-store";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Home, Profile } from "@/lib/types";

export async function fetchLiveAdminCustomers(): Promise<AdminCustomer[]> {
  if (typeof window === "undefined") return [];
  if (isDemoSession() || !isSupabaseConfigured()) return [];

  try {
    const supabase = createClient();
    const { data: sessionData } = await supabase.auth.getUser();
    if (!sessionData.user) return [];

    const { data: profiles, error: profileError } = await supabase.from("profiles").select("*");
    if (profileError || !profiles) return [];

    let homes: Home[] = [];
    try {
      const { data: homeRows, error: homeError } = await supabase.from("homes").select("*");
      if (!homeError && homeRows) homes = homeRows as Home[];
    } catch {
      homes = [];
    }

    const profileList = profiles as Profile[];
    const byId = new Map(profileList.map((profile) => [profile.id, profile]));

    return profileList
      .map((profile) => {
        const home = homes.find((item) => item.owner_id === profile.id) ?? null;
        const agent = home?.agent_id ? byId.get(home.agent_id) : null;
        return mapProfileToCustomer(profile, home, agent?.full_name ?? null, home?.lender_name ?? null);
      })
      .filter((item): item is AdminCustomer => Boolean(item));
  } catch {
    return [];
  }
}
