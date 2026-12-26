"use client";

import { useEffect, useState } from "react";
import type { AgentRequest, EligibleAgent } from "@/lib/coverage";
import { fetchAdminAgentRequests, patchAgentRequest } from "@/lib/coverage-client";

export function AdminAgentRequestsCard({ onToast }: { onToast: (value: string) => void }) {
  const [requests, setRequests] = useState<AgentRequest[]>([]);
  const [agents, setAgents] = useState<EligibleAgent[]>([]);
  const [picked, setPicked] = useState<Record<string, string>>({});

  async function reload() {
    try {
      const data = await fetchAdminAgentRequests();
      setRequests(data.requests);
      setAgents(data.eligibleAgents);
    } catch {
      setRequests([]);
      setAgents([]);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  return (
    <div className="admin-card" data-testid="admin-homeowner-requests" style={{ marginBottom: 16 }}>
      <div className="admin-card-header">
        <span className="admin-card-title">Homeowners asking for an agent</span>
      </div>
      {requests.length ? (
        requests.map((row) => {
          const eligible = agents.filter((agent) => !row.passed_agent_ids.includes(agent.id));
          return (
            <div key={row.id} style={{ padding: "14px 16px", borderTop: ".5px solid rgba(0,0,0,.08)" }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{row.name}</div>
              <div style={{ fontSize: 12, color: "#8C8478" }}>
                {row.area} · {row.contact_method}
                {row.best_time ? ` · ${row.best_time}` : ""} · {row.status}
              </div>
              {row.reason ? <div style={{ fontSize: 12, marginTop: 4 }}>{row.reason}</div> : null}
              {row.status === "new" ? (
                <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                  <select
                    className="admin-settings-input"
                    data-testid={`admin-pick-agent-${row.id}`}
                    value={picked[row.id] || ""}
                    onChange={(event) => setPicked((current) => ({ ...current, [row.id]: event.target.value }))}
                    style={{ maxWidth: 240 }}
                  >
                    <option value="">Choose an eligible agent</option>
                    {eligible.map((agent) => (
                      <option key={agent.id} value={agent.id}>
                        {agent.name}
                        {agent.accountCode ? ` · ${agent.accountCode}` : ""}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="admin-topbar-btn"
                    data-testid="admin-send-to-agent"
                    onClick={async () => {
                      const agentId = picked[row.id];
                      if (!agentId) {
                        onToast("Choose an eligible agent first");
                        return;
                      }
                      await patchAgentRequest(row.id, "match", { agent_id: agentId });
                      onToast("Sent to agent");
                      await reload();
                    }}
                  >
                    Send to agent
                  </button>
                </div>
              ) : (
                <div style={{ fontSize: 12, marginTop: 6, color: "#3D4B5C" }}>
                  {row.status === "matched" ? `Matched to ${row.agent_name || "an agent"}` : `Invite sent by ${row.agent_name || "an agent"}`}
                </div>
              )}
            </div>
          );
        })
      ) : (
        <div style={{ padding: 16, fontSize: 13, color: "#8C8478" }}>No homeowners waiting for an agent.</div>
      )}
    </div>
  );
}
