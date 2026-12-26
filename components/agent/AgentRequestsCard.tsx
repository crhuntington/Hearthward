"use client";

import { useEffect, useState } from "react";
import type { AgentRequest } from "@/lib/coverage";
import { fetchAgentAssignedRequests, patchAgentRequest } from "@/lib/coverage-client";

export function AgentRequestsCard({ onToast }: { onToast: (value: string) => void }) {
  const [rows, setRows] = useState<AgentRequest[]>([]);

  async function reload() {
    try {
      setRows(await fetchAgentAssignedRequests());
    } catch {
      setRows([]);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  return (
    <div className="agent-card" data-testid="agent-homeowner-requests">
      <div className="agent-card-header">
        <span className="agent-card-title">Homeowners asking for an agent</span>
      </div>
      {rows.length ? (
        rows.map((row) => (
          <div key={row.id} className="todo-row" style={{ alignItems: "flex-start", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{row.name}</div>
              <div style={{ fontSize: 12, color: "#8C8478" }}>{row.area}</div>
              {row.reason ? <div style={{ fontSize: 12, marginTop: 4 }}>{row.reason}</div> : null}
              <div style={{ fontSize: 12, color: "#8C8478", marginTop: 4 }}>
                {row.contact_method}
                {row.best_time ? ` · ${row.best_time}` : ""}
              </div>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {row.contact_method === "Text" && row.phone ? (
                <a className="pill-btn" href={`sms:${row.phone}`}>Text</a>
              ) : null}
              {row.contact_method === "Call" && row.phone ? (
                <a className="pill-btn" href={`tel:${row.phone}`}>Call</a>
              ) : null}
              <a className="pill-btn" href={`mailto:${row.email}`}>Email</a>
              {row.status === "matched" ? (
                <button
                  type="button"
                  className="pill-btn"
                  data-testid="agent-send-invite"
                  onClick={async () => {
                    await patchAgentRequest(row.id, "invite");
                    onToast("Connect invite sent");
                    await reload();
                  }}
                >
                  Send connect invite
                </button>
              ) : (
                <span style={{ fontSize: 12, color: "#3B6D11", fontWeight: 600 }}>Invite sent</span>
              )}
              <button
                type="button"
                className="pill-btn"
                data-testid="agent-pass-request"
                onClick={async () => {
                  await patchAgentRequest(row.id, "pass");
                  onToast("Passed back to Admin");
                  await reload();
                }}
              >
                Pass
              </button>
            </div>
          </div>
        ))
      ) : (
        <div style={{ padding: 16, fontSize: 13, color: "#8C8478" }}>No homeowners waiting on you.</div>
      )}
    </div>
  );
}
