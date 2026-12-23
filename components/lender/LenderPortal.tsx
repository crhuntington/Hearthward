"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  loadLenderBundle,
  sendBroadcast,
  sendThreadReply,
  signOutEverywhere,
  switchPortal,
  updateInquiryStatus,
  updateProfile,
} from "@/lib/data";
import { initials, money } from "@/lib/money";
import type { DemoRole, LenderBundle } from "@/lib/types";

type Tab = "dashboard" | "clients" | "inquiries" | "messages" | "broadcast" | "profile" | "subscription";

export function LenderPortal() {
  const router = useRouter();
  const [bundle, setBundle] = useState<LenderBundle | null>(null);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [threadId, setThreadId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [broadcastBody, setBroadcastBody] = useState("Market rates moved this week. Reply if you want a refinance review.");
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    try {
      const next = await loadLenderBundle();
      setBundle(next);
      setThreadId((current) => current ?? next.messages[0]?.id ?? null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load the lender portal.");
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  if (error) return <p style={{ padding: 20 }}>{error}</p>;
  if (!bundle) return <p style={{ padding: 20, color: "#8C8478" }}>Loading lender portal…</p>;

  const thread = bundle.messages.find((item) => item.id === threadId) ?? bundle.messages[0];
  const titles: Record<Tab, string> = {
    dashboard: "Dashboard",
    clients: "Clients",
    inquiries: "Inquiries",
    messages: "Messages",
    broadcast: "Broadcast",
    profile: "Profile",
    subscription: "Subscription",
  };
  const equity = bundle.clients.reduce((sum, client) => sum + Math.max(0, (client.home.estimated_value ?? 0) - (client.home.mortgage_balance ?? 0)), 0);

  return (
    <div className="lender-portal">
      <aside className="lender-sidebar">
        <div className="lender-sidebar-logo">
          <div className="lender-sidebar-logo-row">
            <div className="lender-sidebar-logo-mark">▣</div>
            <div>
              <div className="lender-sidebar-logo-name">Toft</div>
              <div className="lender-sidebar-logo-sub">Lender Portal</div>
            </div>
          </div>
        </div>
        <nav className="lender-nav">
          {(Object.keys(titles) as Tab[]).map((id) => (
            <button key={id} type="button" className={`lender-nav-item ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
              {titles[id]}
              {id === "inquiries" ? <span className="lender-nav-badge">{bundle.inquiries.filter((item) => item.status === "new").length}</span> : null}
            </button>
          ))}
        </nav>
        <div className="lender-sidebar-footer">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="lender-sidebar-av">{initials(bundle.profile.full_name, "RB")}</div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 500, color: "#fff" }}>{bundle.profile.full_name}</div>
              <div style={{ fontSize: 10, color: "rgba(255,255,255,.4)" }}>{bundle.profile.company}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await signOutEverywhere();
              router.push("/login");
            }}
            style={{ marginTop: 12, width: "100%", background: "rgba(255,255,255,.07)", border: ".5px solid rgba(255,255,255,.1)", borderRadius: 7, padding: 7, fontSize: 12, color: "rgba(255,255,255,.5)" }}
          >
            Sign out
          </button>
        </div>
      </aside>
      <div className="lender-main">
        <div className="lender-topbar">
          <div className="lender-topbar-title">{titles[tab]}</div>
          <button type="button" className="lender-topbar-btn" onClick={() => setTab("broadcast")}>
            + New Broadcast
          </button>
        </div>
        <div className="lender-content">
          {tab === "dashboard" ? (
            <div className="lender-tab-view active">
              <div className="lender-stat-grid">
                <div className="lender-stat-card">
                  <div className="lender-stat-label">Total clients</div>
                  <div className="lender-stat-val">{bundle.clients.length}</div>
                </div>
                <div className="lender-stat-card">
                  <div className="lender-stat-label">Portfolio equity</div>
                  <div className="lender-stat-val" style={{ fontSize: 22 }}>
                    {money(equity)}
                  </div>
                </div>
                <div className="lender-stat-card">
                  <div className="lender-stat-label">Open inquiries</div>
                  <div className="lender-stat-val">{bundle.inquiries.length}</div>
                </div>
                <div className="lender-stat-card">
                  <div className="lender-stat-label">Unread messages</div>
                  <div className="lender-stat-val">{bundle.messages.filter((item) => item.unread).length}</div>
                </div>
              </div>
              <div className="lender-card">
                <div className="lender-card-header">
                  <span className="lender-card-title">Recent inquiries</span>
                </div>
                {bundle.inquiries.map((item) => (
                  <button key={item.id} type="button" className="inq-item" onClick={() => setTab("inquiries")} style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>{item.name}</div>
                      <div style={{ fontSize: 12, color: "#8C8478" }}>{item.detail}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {tab === "clients" ? (
            <div className="lender-tab-view active">
              {bundle.clients.map((client) => (
                <div key={client.home.id} className="lender-card" style={{ padding: 16, marginBottom: 10 }}>
                  <div style={{ fontWeight: 600 }}>{client.owner?.full_name}</div>
                  <div style={{ fontSize: 12, color: "#8C8478" }}>{client.home.address}</div>
                  <div style={{ fontSize: 12, marginTop: 6 }}>
                    Value {money(client.home.estimated_value)} · Rate {client.home.interest_rate ?? "—"}%
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {tab === "inquiries" ? (
            <div className="lender-tab-view active">
              {bundle.inquiries.map((item) => (
                <div key={item.id} className="lender-card" style={{ padding: 16, marginBottom: 10 }}>
                  <div style={{ fontWeight: 600 }}>
                    {item.name} · {item.type}
                  </div>
                  <div style={{ fontSize: 12, color: "#8C8478" }}>{item.detail}</div>
                  <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                    {(["new", "contacted", "application", "closed"] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        className={`pill-btn ${item.status === status ? "pill-btn-primary" : ""}`}
                        onClick={async () => {
                          await updateInquiryStatus(item.id, status);
                          await reload();
                        }}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {tab === "messages" ? (
            <div className="lender-tab-view active">
              <div className="lender-card" style={{ display: "grid", gridTemplateColumns: "minmax(180px, 260px) 1fr", minHeight: 380 }}>
                <div>
                  {bundle.messages.map((item) => (
                    <button key={item.id} type="button" className="msg-item" onClick={() => setThreadId(item.id)} style={{ width: "100%", border: "none", background: "transparent", textAlign: "left" }}>
                      <div className="msg-subject">{item.name}</div>
                      <div className="msg-preview">{item.preview}</div>
                    </button>
                  ))}
                </div>
                <div style={{ padding: 16 }}>
                  {(thread?.messages ?? []).map((message, index) => (
                    <p key={index} style={{ fontSize: 13, marginBottom: 8 }}>
                      {message.body}
                    </p>
                  ))}
                  <form
                    onSubmit={async (event) => {
                      event.preventDefault();
                      if (!thread || !reply.trim()) return;
                      await sendThreadReply(thread.id, reply.trim());
                      setReply("");
                      await reload();
                    }}
                  >
                    <input className="login-input" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Reply" />
                    <button type="submit" className="login-btn">
                      Send
                    </button>
                  </form>
                </div>
              </div>
            </div>
          ) : null}

          {tab === "broadcast" ? (
            <div className="lender-tab-view active">
              <div className="lender-card" style={{ padding: 16 }}>
                <textarea className="caf-textarea" value={broadcastBody} onChange={(e) => setBroadcastBody(e.target.value)} />
                <p style={{ fontSize: 11, color: "#8C8478", marginTop: 8 }}>
                  {bundle.profile.full_name} · {bundle.profile.company} · Equal Housing Lender.
                </p>
                <div className="agent-post">
                  <div className="post-text">{broadcastBody}</div>
                </div>
                <button
                  type="button"
                  className="login-btn"
                  onClick={async () => {
                    await sendBroadcast({ title: "Rate update", body: broadcastBody, audience: "All clients" });
                    await reload();
                  }}
                >
                  Send broadcast
                </button>
              </div>
            </div>
          ) : null}

          {tab === "profile" ? (
            <div className="lender-tab-view active">
              <div className="lender-card" style={{ padding: 16 }}>
                <input className="login-input" defaultValue={bundle.profile.full_name ?? ""} id="lender-name" />
                <input className="login-input" style={{ marginTop: 8 }} defaultValue={bundle.profile.company ?? ""} id="lender-co" />
                <button
                  type="button"
                  className="login-btn"
                  onClick={async () => {
                    const name = (document.getElementById("lender-name") as HTMLInputElement).value;
                    const company = (document.getElementById("lender-co") as HTMLInputElement).value;
                    await updateProfile({ full_name: name, company });
                    await reload();
                  }}
                >
                  Save profile
                </button>
                <div className="portal-switch" style={{ marginTop: 12 }}>
                  {(["homeowner", "agent", "lender"] as DemoRole[]).map((role) => (
                    <button
                      key={role}
                      type="button"
                      className={role === "lender" ? "sel" : ""}
                      onClick={() => {
                        switchPortal(role);
                        router.push(role === "agent" ? "/agent" : role === "lender" ? "/lender" : "/dashboard");
                      }}
                    >
                      {role}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {tab === "subscription" ? (
            <div className="lender-tab-view active">
              <div className="lender-card" style={{ padding: 20 }}>
                <div className="lender-card-title">Lender Pro</div>
                <p style={{ fontSize: 13, color: "#8C8478", marginTop: 8 }}>Display only. Billing is deferred.</p>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
