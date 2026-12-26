import type { SupabaseClient } from "@supabase/supabase-js";

export type AgentOwnedClient = {
  clientId: string;
  homeId: string;
  name: string;
  phone: string | null;
  email: string | null;
};

export async function loadAgentOwnedClients(supabase: SupabaseClient, agentId: string): Promise<AgentOwnedClient[]> {
  const { data: homes } = await supabase.from("homes").select("id, owner_id").eq("agent_id", agentId);
  const rows = homes ?? [];
  const ownerIds = [...new Set(rows.map((home) => String(home.owner_id)).filter(Boolean))];
  const { data: owners } = ownerIds.length
    ? await supabase.from("profiles").select("id, full_name, phone, email").in("id", ownerIds)
    : { data: [] };
  const ownerMap = new Map((owners ?? []).map((owner) => [String(owner.id), owner]));
  return rows.map((home) => {
    const owner = ownerMap.get(String(home.owner_id));
    return {
      clientId: String(home.owner_id),
      homeId: String(home.id),
      name: (owner?.full_name as string) || "Client",
      phone: (owner?.phone as string) || null,
      email: (owner?.email as string) || null,
    };
  });
}

export function findOwnedClient(clients: AgentOwnedClient[], clientId: string): AgentOwnedClient | undefined {
  return clients.find((item) => item.clientId === clientId || item.homeId === clientId);
}
