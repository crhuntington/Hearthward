"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { QrBlock } from "@/components/QrBlock";
import { MessagesBackButton, PortalMobileNav } from "@/components/portal/MobileNav";
import { ConfirmModal, PortalSwitch, Toast, healthColor, healthLabel, tagClass } from "@/components/portal/shared";
import { inviteUrl } from "@/lib/app-url";
import { createAgentInvite, loadAgentBundle, signOutEverywhere, updateProfile } from "@/lib/data";
import { initials, money } from "@/lib/money";
import {
  downloadFile,
  equityOf,
  loadAgentExtras,
  mutateAgentExtras,
  type AgentPortalExtras,
  type PartnerRecord,
} from "@/lib/portal-store";
import type { AgentBundle, AgentInvite, Broadcast, MessageThread } from "@/lib/types";
import { AGENT_PLAN_KEYS, BILLING_PLANS, type BillingPlanKey } from "@/lib/billing-plans";
import { canCallBillingApi, openBillingPortal, startCheckout } from "@/lib/billing-client";
import { isDemoSession } from "@/lib/demo-store";
import { HelpButton } from "@/components/support/HelpButton";

type Tab = "dashboard" | "clients" | "messages" | "broadcast" | "partners" | "profile" | "subscription";
type SortKey = "name" | "health" | "active";

const TAGS = ["High value", "Sell signal", "High rate", "At-risk", "Active", "First-time buyer", "Low rate"];
const BRAND_COLORS = ["#22303E", "#C4694A", "#185FA5", "#3B6D11", "#534AB7", "#854F0B"];

export function AgentPortal() {
  const router = useRouter();
  const [bundle, setBundle] = useState<AgentBundle | null>(null);
  const [extras, setExtras] = useState<AgentPortalExtras | null>(null);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [threadOpen, setThreadOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [healthFilter, setHealthFilter] = useState("");
  const [search, setSearch] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [activityFilter, setActivityFilter] = useState("");
  const [connectionFilter, setConnectionFilter] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [msgFilter, setMsgFilter] = useState("all");
  const [msgSearch, setMsgSearch] = useState("");
  const [reply, setReply] = useState("");
  const [bulkTagOpen, setBulkTagOpen] = useState(false);
  const [bulkMsg, setBulkMsg] = useState(false);
  const [bulkContractor, setBulkContractor] = useState(false);
  const [partnerEdit, setPartnerEdit] = useState<PartnerRecord | null>(null);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [billingOpen, setBillingOpen] = useState(false);
  const [salesOpen, setSalesOpen] = useState(false);
  const [upgradePlan, setUpgradePlan] = useState<AgentPortalExtras["plan"] | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  async function reload() {
    try {
      const next = await loadAgentBundle();
      setBundle(next);
      const portal = loadAgentExtras();
      setExtras(portal);
      setThreadId((current) => current ?? portal.messages[0]?.id ?? null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load the agent portal.");
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const clients = useMemo(() => extras?.clients ?? [], [extras]);
  const messages = extras?.messages ?? [];
  const broadcasts = extras?.broadcasts ?? [];
  const partners = extras?.partners ?? [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients
      .filter((client) => {
        const name = client.owner?.full_name?.toLowerCase() ?? "";
        const email = client.owner?.email?.toLowerCase() ?? "";
        const addr = [client.home.address, client.home.city].filter(Boolean).join(" ").toLowerCase();
        if (q && !name.includes(q) && !email.includes(q) && !addr.includes(q)) return false;
        if (healthFilter && client.health !== healthFilter) return false;
        if (tagFilter && !(client.tags ?? []).includes(tagFilter)) return false;
        if (activityFilter === "7" && (client.lastActiveDays ?? 99) > 7) return false;
        if (activityFilter === "30" && (client.lastActiveDays ?? 99) > 30) return false;
        if (activityFilter === "stale" && (client.lastActiveDays ?? 0) < 30) return false;
        if (connectionFilter && client.connection !== connectionFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortKey === "health") return ((a.health ?? "").localeCompare(b.health ?? "")) * sortDir;
        if (sortKey === "active") return ((a.lastActiveDays ?? 0) - (b.lastActiveDays ?? 0)) * sortDir;
        return (a.owner?.full_name ?? "").localeCompare(b.owner?.full_name ?? "") * sortDir;
      });
  }, [clients, search, healthFilter, tagFilter, activityFilter, connectionFilter, sortKey, sortDir]);

  if (error) return <p style={{ padding: 20 }}>{error}</p>;
  if (!bundle || !extras) return <p style={{ padding: 20, color: "#8C8478" }}>Loading agent portal…</p>;

  const titles: Record<Tab, string> = {
    dashboard: "Dashboard",
    clients: "Clients",
    messages: "Messages",
    broadcast: "Broadcast",
    partners: "Partners",
    profile: "Profile",
    subscription: "Subscription",
  };
  const ctas: Record<Tab, string> = {
    dashboard: "+ Add Client",
    clients: "+ Add Client",
    messages: "+ Compose",
    broadcast: "+ New Broadcast",
    partners: "+ Add Partner",
    profile: "Save Changes",
    subscription: "Upgrade Plan",
  };

  const healthy = clients.filter((item) => item.health === "healthy").length;
  const attention = clients.filter((item) => item.health === "attention").length;
  const atrisk = clients.filter((item) => item.health === "atrisk").length;
  const scheduled = broadcasts.find((item) => item.status === "scheduled");
  const thread = messages.find((item) => item.id === threadId) ?? messages[0];
  const detail = clients.find((item) => item.owner?.id === detailId) ?? null;
  const filtersOn = Boolean(search || healthFilter || tagFilter || activityFilter || connectionFilter);

  function persist(mutator: (state: AgentPortalExtras) => AgentPortalExtras) {
    setExtras(mutateAgentExtras(mutator));
  }

  function primaryAction() {
    if (tab === "broadcast") setComposerOpen(true);
    else if (tab === "partners") setPartnerEdit({ id: "", name: "", category: "HVAC", initials: "NP", phone: "", website: "", rating: 5, reviews: 0, discount: null, meta: "", about: "", endorsement: null, assignedCount: 0, status: "Draft" });
    else if (tab === "messages") setTab("messages");
    else if (tab === "profile") document.getElementById("agent-save-profile")?.click();
    else if (tab === "subscription") setUpgradePlan("Elite");
    else setInviteOpen(true);
  }

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((dir) => (dir === 1 ? -1 : 1));
    else {
      setSortKey(key);
      setSortDir(1);
    }
  }

  const visibleMessages = messages.filter((item) => {
    const q = msgSearch.trim().toLowerCase();
    if (q && !item.name.toLowerCase().includes(q) && !item.preview.toLowerCase().includes(q)) return false;
    if (msgFilter === "unread") return item.unread;
    if (msgFilter === "maintenance") return item.category === "maintenance";
    if (msgFilter === "value") return item.category === "value";
    if (msgFilter === "general") return item.category === "general" || item.type === "general";
    return true;
  });

  return (
    <div className="agent-portal m-portal" style={{ ["--m-accent" as string]: "#B4552F" }}>
      <aside className="agent-sidebar">
        <div className="agent-sidebar-logo">
          <div className="agent-sidebar-logo-row">
            <div className="agent-sidebar-logo-mark">⌂</div>
            <div>
              <div className="agent-sidebar-logo-name">Toft</div>
              <div className="agent-sidebar-logo-sub">Agent Portal</div>
            </div>
          </div>
        </div>
        <nav className="agent-nav">
          {(Object.keys(titles) as Tab[]).map((id) => (
            <button key={id} type="button" className={`agent-nav-item ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
              {titles[id]}
              {id === "clients" ? <span className="agent-nav-badge">{clients.length}</span> : null}
              {id === "messages" ? <span className="agent-nav-badge">{messages.filter((item) => item.unread).length}</span> : null}
            </button>
          ))}
        </nav>
        <div className="agent-sidebar-footer">
          <div className="agent-sidebar-user">
            <div className="agent-sidebar-av">{initials(bundle.profile.full_name, "RM")}</div>
            <div>
              <div className="agent-sidebar-name">{bundle.profile.full_name}</div>
              <div className="agent-sidebar-role">{bundle.profile.company}</div>
            </div>
          </div>
          <button type="button" onClick={async () => { await signOutEverywhere(); router.push("/login"); }} style={{ marginTop: 12, width: "100%", background: "rgba(255,255,255,.07)", border: ".5px solid rgba(255,255,255,.1)", borderRadius: 7, padding: 7, fontSize: 12, color: "rgba(255,255,255,.5)" }}>
            Sign out
          </button>
        </div>
      </aside>
      <div className="agent-main">
        {!composerOpen ? (
          <div className="agent-topbar">
            <div className="agent-topbar-title">{titles[tab]}</div>
            <button type="button" className="agent-topbar-btn" onClick={primaryAction}>
              {ctas[tab]}
            </button>
          </div>
        ) : null}
        <div className="agent-content">
          {tab === "dashboard" && !composerOpen ? (
            <div className="agent-tab-view active">
              <div className="agent-stat-grid">
                <Stat label="Total clients" value={String(clients.length)} sub="+3 this month" />
                <Stat label="Active (30 days)" value={String(clients.filter((item) => (item.lastActiveDays ?? 99) <= 30).length)} sub="Engaged recently" />
                <Stat label="At-risk clients" value={String(atrisk)} sub="No login 30+ days" warn />
                <Stat label="New inquiries" value={String(messages.filter((item) => item.unread).length)} sub="Need a reply" />
              </div>
              <div className="agent-three-col">
                <div className="agent-card">
                  <div className="agent-card-header">
                    <span className="agent-card-title">Recent activity</span>
                    <button type="button" className="agent-card-action" onClick={() => setTab("messages")}>View all</button>
                  </div>
                  {messages.slice(0, 4).map((item) => (
                    <button key={item.id} type="button" className={`msg-item ${item.unread ? "unread" : ""}`} onClick={() => { setTab("messages"); setThreadId(item.id); }} style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}>
                      <div className="msg-av">{item.initials}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="msg-subject">{item.name}</div>
                        <div className="msg-preview">{item.preview}</div>
                      </div>
                      <span className={`msg-type-badge ${item.type === "refinance" ? "msg-type-refinance" : item.type === "sell" ? "msg-type-sell" : item.type === "contractor" ? "msg-type-contractor" : "msg-type-general"}`}>
                        {item.type === "refinance" ? "Refi" : item.type === "sell" ? "Sell" : item.type === "contractor" ? "Contractor" : "General"}
                      </span>
                    </button>
                  ))}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div className="agent-card">
                    <div className="agent-card-header"><span className="agent-card-title">Client health</span></div>
                    <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
                      <HealthRow label="Healthy" count={healthy} total={clients.length} color="#3B6D11" />
                      <HealthRow label="Needs attention" count={attention} total={clients.length} color="#C49818" />
                      <HealthRow label="At-risk" count={atrisk} total={clients.length} color="#993C1D" />
                    </div>
                    <div style={{ padding: "12px 20px", borderTop: ".5px solid rgba(0,0,0,.07)", background: "#FFF9F7" }}>
                      <div style={{ fontSize: 12, color: "#C4694A", fontWeight: 500 }}>{atrisk} clients have not logged in for 30+ days</div>
                      <button type="button" className="agent-card-action" style={{ marginTop: 6, padding: 0 }} onClick={() => { setHealthFilter("atrisk"); setTab("clients"); }}>
                        View at-risk clients ›
                      </button>
                    </div>
                  </div>
                  <div className="agent-card">
                    <div className="agent-card-header">
                      <span className="agent-card-title">Scheduled broadcast</span>
                      <button type="button" className="agent-card-action" onClick={() => setTab("broadcast")}>Manage</button>
                    </div>
                    <div style={{ padding: "14px 20px" }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "#22303E" }}>{scheduled?.title ?? "No scheduled broadcast"}</div>
                      <div style={{ fontSize: 12, color: "#8C8478", margin: "4px 0 8px" }}>{scheduled ? `${scheduled.scheduledFor ?? "Upcoming"} · ${scheduled.audience}` : "Create one from Broadcast"}</div>
                      <div style={{ fontSize: 12, color: "#3D4B5C" }}>{scheduled?.body}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {tab === "clients" && !composerOpen ? (
            <div className="agent-tab-view active">
              <div className="client-search-bar" style={{ flexWrap: "wrap", gap: 8 }}>
                <div className="client-search-wrap" style={{ minWidth: 200 }}>
                  <input className="client-search-input" placeholder="Search by name, email, or address..." value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <select className="client-filter-btn" value={healthFilter} onChange={(e) => setHealthFilter(e.target.value)}>
                  <option value="">All health</option>
                  <option value="healthy">Healthy</option>
                  <option value="attention">Needs attention</option>
                  <option value="atrisk">At-risk</option>
                </select>
                <select className="client-filter-btn" value={tagFilter} onChange={(e) => setTagFilter(e.target.value)}>
                  <option value="">All tags</option>
                  {TAGS.map((tag) => <option key={tag}>{tag}</option>)}
                </select>
                <select className="client-filter-btn" value={activityFilter} onChange={(e) => setActivityFilter(e.target.value)}>
                  <option value="">All activity</option>
                  <option value="7">Active 7 days</option>
                  <option value="30">Active 30 days</option>
                  <option value="stale">Inactive 30+ days</option>
                </select>
                <select className="client-filter-btn" value={connectionFilter} onChange={(e) => setConnectionFilter(e.target.value)}>
                  <option value="">All connections</option>
                  <option value="connected">Connected</option>
                  <option value="pending">Pending</option>
                  <option value="inactive">Inactive</option>
                </select>
                {filtersOn ? (
                  <button type="button" className="client-filter-btn" onClick={() => { setSearch(""); setHealthFilter(""); setTagFilter(""); setActivityFilter(""); setConnectionFilter(""); }}>
                    Clear
                  </button>
                ) : null}
              </div>
              <div style={{ fontSize: 12, color: "#8C8478", marginBottom: 10 }}>Showing {filtered.length} of {clients.length} clients</div>
              {selected.length ? (
                <div className="bulk-bar" style={{ flexWrap: "wrap" }}>
                  <span className="bulk-bar-count">{selected.length} selected</span>
                  <div style={{ position: "relative" }}>
                    <button type="button" className="bulk-btn" onClick={() => setBulkTagOpen((open) => !open)}>Assign tag</button>
                    {bulkTagOpen ? (
                      <div style={{ position: "absolute", top: 36, left: 0, background: "#fff", borderRadius: 10, boxShadow: "0 4px 20px rgba(0,0,0,.2)", padding: 8, minWidth: 160, zIndex: 10 }}>
                        {TAGS.map((tag) => (
                          <button key={tag} type="button" onClick={() => { persist((state) => ({ ...state, clients: state.clients.map((client) => selected.includes(client.owner?.id ?? "") ? { ...client, tags: Array.from(new Set([...(client.tags ?? []), tag])) } : client) })); setBulkTagOpen(false); setToast(`Tagged ${selected.length} clients`); }} style={{ display: "block", width: "100%", textAlign: "left", padding: "7px 10px", border: "none", background: "none" }}>
                            {tag}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <button type="button" className="bulk-btn" onClick={() => setBulkMsg(true)}>Send message</button>
                  <button type="button" className="bulk-btn" onClick={() => setBulkContractor(true)}>Assign contractor</button>
                  <button type="button" className="bulk-btn" style={{ marginLeft: "auto" }} onClick={() => setSelected([])}>Clear</button>
                </div>
              ) : null}
              <div className="agent-card" style={{ overflowX: "auto" }}>
                <table className="client-table" style={{ minWidth: 760 }}>
                  <thead>
                    <tr>
                      <th><input type="checkbox" checked={filtered.length > 0 && selected.length === filtered.length} onChange={(e) => setSelected(e.target.checked ? filtered.map((item) => item.owner?.id ?? "") : [])} /></th>
                      <th onClick={() => toggleSort("name")} style={{ cursor: "pointer" }}>Client / Property</th>
                      <th onClick={() => toggleSort("health")} style={{ cursor: "pointer" }}>Health</th>
                      <th>Tags</th>
                      <th onClick={() => toggleSort("active")} style={{ cursor: "pointer" }}>Last active</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((client) => {
                      const id = client.owner?.id ?? client.home.id;
                      return (
                        <tr key={id} className={selected.includes(id) ? "selected" : ""} onClick={() => setDetailId(id)}>
                          <td onClick={(event) => event.stopPropagation()}>
                            <input type="checkbox" checked={selected.includes(id)} onChange={(e) => setSelected((current) => e.target.checked ? [...current, id] : current.filter((item) => item !== id))} />
                          </td>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                              <div className="client-av">{initials(client.owner?.full_name)}</div>
                              <div>
                                <div className="client-name">{client.owner?.full_name}</div>
                                <div className="client-addr">{[client.home.address, client.home.city].filter(Boolean).join(", ")}</div>
                              </div>
                            </div>
                          </td>
                          <td><span className="health-dot" style={{ background: healthColor(client.health), display: "inline-block" }} /> {healthLabel(client.health)}</td>
                          <td>{(client.tags ?? []).map((tag) => <span key={tag} className={tagClass(tag)}>{tag}</span>)}</td>
                          <td style={{ fontSize: 12, color: (client.lastActiveDays ?? 0) >= 30 ? "#993C1D" : "#8C8478" }}>{client.lastActive}</td>
                          <td><button type="button" className="agent-card-action" onClick={(event) => { event.stopPropagation(); setDetailId(id); }}>View</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === "messages" && !composerOpen ? (
            <div className="agent-tab-view active">
              <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
                {[["all", "All"], ["maintenance", "Maintenance"], ["value", "Value"], ["general", "General"], ["unread", "Unread"]].map(([id, label]) => (
                  <button key={id} type="button" className={`client-filter-btn ${msgFilter === id ? "active" : ""}`} onClick={() => setMsgFilter(id)}>{label}</button>
                ))}
              </div>
              <div className={`agent-card agent-msg-grid m-split ${threadOpen ? "m-open" : ""}`} style={{ display: "grid", gridTemplateColumns: "minmax(220px, 320px) 1fr", minHeight: 520 }}>
                <div style={{ borderRight: ".5px solid rgba(0,0,0,.07)" }}>
                  <div style={{ padding: 10 }}>
                    <input className="login-input" placeholder="Search messages..." value={msgSearch} onChange={(e) => setMsgSearch(e.target.value)} />
                  </div>
                  {visibleMessages.map((item) => (
                    <button key={item.id} type="button" className={`msg-item agent-msg-row ${item.unread ? "unread" : ""}`} onClick={() => { setThreadId(item.id); setThreadOpen(true); persist((state) => ({ ...state, messages: state.messages.map((msg) => msg.id === item.id ? { ...msg, unread: false } : msg) })); }} style={{ width: "100%", border: "none", background: thread?.id === item.id ? "#FFF9F7" : "transparent", textAlign: "left" }}>
                      <div className="msg-av">{item.initials}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="msg-subject">{item.name}</div>
                        <div className="msg-preview">{item.preview}</div>
                        <div style={{ fontSize: 10, color: item.replied ? "#3B6D11" : "#993C1D", marginTop: 3 }}>{item.replied ? "Replied" : "Unread / not replied"}</div>
                      </div>
                    </button>
                  ))}
                </div>
                <ThreadPanel
                  thread={thread}
                  reply={reply}
                  setReply={setReply}
                  onBack={() => setThreadOpen(false)}
                  onViewProfile={() => thread?.clientId && setDetailId(thread.clientId)}
                  onSend={() => {
                    if (!thread || !reply.trim()) return;
                    persist((state) => ({
                      ...state,
                      messages: state.messages.map((item) => item.id === thread.id ? { ...item, unread: false, replied: true, preview: reply.trim(), messages: [...item.messages, { from: "me", body: reply.trim(), at: "Just now" }] } : item),
                    }));
                    setReply("");
                    setToast("Reply sent");
                  }}
                />
              </div>
            </div>
          ) : null}

          {tab === "broadcast" && !composerOpen ? (
            <div className="agent-tab-view active">
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 20, gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div className="agent-section-title" style={{ marginBottom: 4 }}>Broadcast</div>
                  <div style={{ fontSize: 13, color: "#8C8478" }}>Messages that appear on your clients&apos; Home tab.</div>
                </div>
                <button type="button" className="agent-topbar-btn" onClick={() => setComposerOpen(true)}>+ New broadcast</button>
              </div>
              <div className="agent-two-col">
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12 }}>Scheduled</div>
                  {broadcasts.filter((item) => item.status === "scheduled" || item.status === "draft").map((item) => (
                    <BroadcastCard key={item.id} item={item} />
                  ))}
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12 }}>Recently sent</div>
                  {broadcasts.filter((item) => item.status === "sent").map((item) => (
                    <BroadcastCard key={item.id} item={item} />
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {composerOpen ? (
            <BroadcastComposer
              agentName={bundle.profile.full_name ?? "Rylar Masco"}
              company={bundle.profile.company ?? "Masco Realty"}
              clientCount={clients.length}
              onClose={() => setComposerOpen(false)}
              onSave={(item) => {
                persist((state) => ({ ...state, broadcasts: [item, ...state.broadcasts] }));
                setComposerOpen(false);
                setTab("broadcast");
                setToast(item.status === "draft" ? "Draft saved" : item.status === "scheduled" ? "Broadcast scheduled" : "Broadcast sent");
              }}
            />
          ) : null}

          {tab === "partners" && !composerOpen ? (
            <div className="agent-tab-view active">
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 20, gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div className="agent-section-title" style={{ marginBottom: 4 }}>Contractor Templates</div>
                  <div style={{ fontSize: 13, color: "#8C8478" }}>Build once, assign to any client with one click</div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="agent-topbar-btn" onClick={() => setTemplateOpen(true)}>+ Add template</button>
                  <button type="button" className="pill-btn" onClick={() => setPartnerEdit({ id: "", name: "", category: "HVAC", initials: "NP", phone: "", website: "", rating: 5, reviews: 0, discount: null, meta: "", about: "", endorsement: null, assignedCount: 0, status: "Draft" })}>+ Add partner</button>
                </div>
              </div>
              <div className="agent-card" style={{ overflowX: "auto" }}>
                <table className="client-table">
                  <thead><tr><th>Contractor</th><th>Category</th><th>Assigned to</th><th>Status</th><th></th></tr></thead>
                  <tbody>
                    {partners.map((partner) => (
                      <tr key={partner.id}>
                        <td>
                          <div className="client-name">{partner.name}</div>
                          <div className="client-addr">{partner.phone} · <a href={`https://${partner.website.replace(/^https?:\/\//, "")}`} target="_blank" rel="noreferrer" style={{ color: "#C4694A" }}>{partner.website}</a></div>
                        </td>
                        <td><span className="tag-pill tag-blue">{partner.category}</span></td>
                        <td>{partner.assignedCount} clients</td>
                        <td><span className={`broadcast-status ${partner.status === "Active" ? "bs-sent" : "bs-draft"}`}>{partner.status}</span></td>
                        <td><button type="button" className="agent-card-action" onClick={() => setPartnerEdit(partner)}>Edit</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {extras.templates.map((tpl) => (
                <div key={tpl.id} className="agent-card" style={{ padding: 16, marginTop: 12 }}>
                  <div className="client-name">{tpl.name}</div>
                  <div className="client-addr">{tpl.partners.join(" · ")}</div>
                </div>
              ))}
            </div>
          ) : null}

          {tab === "profile" && !composerOpen ? (
            <AgentProfile
              profile={bundle.profile}
              photoRef={photoRef}
              onSave={async (patch) => {
                await updateProfile(patch);
                await reload();
                setToast("Profile saved");
              }}
            />
          ) : null}

          {tab === "subscription" && !composerOpen ? (
            <div className="agent-tab-view active">
              <div style={{ maxWidth: 720 }}>
                <div className="agent-card" style={{ marginBottom: 20 }}>
                  <div className="agent-card-header">
                    <span className="agent-card-title">Current plan</span>
                    <button type="button" className="agent-card-action" onClick={() => {
                      if (!canCallBillingApi()) {
                        setBillingOpen(true);
                        return;
                      }
                      void openBillingPortal().then((url) => { window.location.href = url; }).catch((err) => setToast(err instanceof Error ? err.message : "Unable to open billing"));
                    }}>Manage card / billing portal</button>
                  </div>
                  <div style={{ padding: "20px 24px" }}>
                    <div style={{ fontSize: 22, fontWeight: 700 }}>{extras.plan}</div>
                    <div style={{ fontSize: 13, color: "#8C8478", margin: "4px 0 16px" }}>{extras.plan === "Essentials" ? "$79/month" : extras.plan === "Pro" ? "$149/month" : extras.plan === "Elite" ? "$299/month" : "Custom"} · Next billing Jun 1</div>
                    <div style={{ background: "#F4F2EE", borderRadius: 10, padding: 14 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                        <span>Clients used</span>
                        <span>{clients.length} / {extras.plan === "Elite" ? 750 : extras.plan === "Pro" ? 250 : extras.plan === "Brokerage" ? "750+" : 75} past clients</span>
                      </div>
                      <div style={{ background: "#EDE9E2", borderRadius: 20, height: 8 }}>
                        <div style={{ background: "#C4694A", height: "100%", width: `${Math.min(100, (clients.length / (extras.plan === "Elite" ? 750 : extras.plan === "Pro" ? 250 : extras.plan === "Brokerage" ? 1000 : 75)) * 100)}%`, borderRadius: 20 }} />
                      </div>
                    </div>
                  </div>
                </div>
                <p style={{ fontSize: 13, color: "#8C8478", marginBottom: 12 }}>14-day free trial on agent plans. Checkout uses Stripe sandbox for real accounts.</p>
                <div className="plan-grid plan-grid-4">
                  {AGENT_PLAN_KEYS.map((key) => {
                    const plan = BILLING_PLANS[key];
                    const selected = extras.plan === plan.shortLabel;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          if (plan.contactSales) {
                            setSalesOpen(true);
                            return;
                          }
                          if (isDemoSession() || !canCallBillingApi()) {
                            setUpgradePlan(plan.shortLabel as AgentPortalExtras["plan"]);
                            return;
                          }
                          void startCheckout(key as BillingPlanKey).then((url) => { window.location.href = url; }).catch((err) => setToast(err instanceof Error ? err.message : "Unable to start checkout"));
                        }}
                        style={{ textAlign: "left", background: selected ? "#22303E" : "#fff", color: selected ? "#fff" : "#22303E", borderRadius: 12, border: ".5px solid rgba(0,0,0,.07)", padding: 20 }}
                      >
                        <div style={{ fontWeight: 700 }}>{plan.shortLabel}</div>
                        <div style={{ fontSize: 22, fontWeight: 700 }}>{plan.priceLabel.replace("/mo", "")}{plan.priceCents != null ? <span style={{ fontSize: 13, fontWeight: 400 }}>/mo</span> : null}</div>
                        <div style={{ fontSize: 12, opacity: 0.7 }}>{plan.detail}</div>
                        {plan.contactSales ? <div style={{ fontSize: 12, marginTop: 8, fontWeight: 600 }}>Contact sales</div> : <div style={{ fontSize: 12, marginTop: 8 }}>{selected ? "Current" : "Start checkout"}</div>}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {detail ? (
        <div id="client-detail-overlay" className="client-detail-overlay open" onClick={() => setDetailId(null)}>
          <div className="client-detail-panel" onClick={(event) => event.stopPropagation()}>
            <div className="cdp-header">
              <div>
                <div style={{ color: "rgba(255,255,255,.6)", fontSize: 11, fontWeight: 600, letterSpacing: ".05em", textTransform: "uppercase" }}>Client profile</div>
                <div style={{ color: "#fff", fontSize: 18, fontWeight: 700 }}>{detail.owner?.full_name}</div>
                <div style={{ color: "rgba(255,255,255,.6)", fontSize: 12 }}>{[detail.home.address, detail.home.city, detail.home.state].filter(Boolean).join(", ")}</div>
              </div>
              <button type="button" className="cdp-close" onClick={() => setDetailId(null)}>✕</button>
            </div>
            <div className="cdp-action-row">
              <button type="button" className="cdp-action-btn primary" onClick={() => { setTab("messages"); const match = messages.find((item) => item.clientId === detail.owner?.id); if (match) setThreadId(match.id); setDetailId(null); }}>Message</button>
              <a className="cdp-action-btn" href={`tel:${detail.owner?.phone ?? ""}`}>Call</a>
              <a className="cdp-action-btn" href={`mailto:${detail.owner?.email ?? ""}`}>Email</a>
            </div>
            <Section title="Contact">
              <Row label="Email" value={detail.owner?.email} />
              <Row label="Phone" value={detail.owner?.phone} />
            </Section>
            <Section title="Property summary">
              <Row label="Current value" value={money(detail.home.estimated_value)} />
              <Row label="Est. equity" value={money(equityOf(detail))} />
              <Row label="Interest rate" value={`${detail.home.interest_rate ?? "—"}%`} />
            </Section>
            <Section title="Health & maintenance">
              <Row label="Health score" value={healthLabel(detail.health)} />
              <Row label="Maintenance" value={`${detail.maintenanceDone ?? 0} of ${detail.maintenanceTotal ?? 12} tasks done`} />
              <Row label="Last active" value={detail.lastActive} />
            </Section>
            <Section title="Tags">
              <div style={{ marginBottom: 10 }}>{(detail.tags ?? []).map((tag) => (
                <button key={tag} type="button" className={tagClass(tag)} onClick={() => persist((state) => ({ ...state, clients: state.clients.map((client) => client.owner?.id === detail.owner?.id ? { ...client, tags: (client.tags ?? []).filter((item) => item !== tag) } : client) }))}>{tag} ×</button>
              ))}</div>
              <select className="caf-select" defaultValue="" onChange={(e) => { const tag = e.target.value; if (!tag) return; persist((state) => ({ ...state, clients: state.clients.map((client) => client.owner?.id === detail.owner?.id ? { ...client, tags: Array.from(new Set([...(client.tags ?? []), tag])) } : client) })); e.target.value = ""; }}>
                <option value="">+ Add tag</option>
                {TAGS.map((tag) => <option key={tag}>{tag}</option>)}
              </select>
            </Section>
            <Section title="Assigned contractors">
              {(detail.assignedContractors ?? []).length ? (detail.assignedContractors ?? []).map((name) => <div key={name} style={{ fontSize: 13, marginBottom: 6 }}>{name}</div>) : <div style={{ fontSize: 13, color: "#8C8478" }}>None assigned</div>}
            </Section>
            <Section title="Recent activity">
              <Row label="Sessions this month" value={String(detail.sessions ?? 0)} />
              <Row label="Equity views" value={String(detail.equityViews ?? 0)} />
            </Section>
            <div style={{ padding: 16 }}>
              <button type="button" className="login-demo-btn" onClick={() => setRemoveId(detail.owner?.id ?? null)}>Remove client</button>
            </div>
          </div>
        </div>
      ) : null}

      {inviteOpen && typeof document !== "undefined" ? createPortal(<InviteModal onClose={() => setInviteOpen(false)} onToast={setToast} onCreated={async () => { await reload(); }} />, document.body) : null}
      {partnerEdit ? <PartnerModal partner={partnerEdit} onClose={() => setPartnerEdit(null)} onSave={(partner) => { persist((state) => ({ ...state, partners: partner.id ? state.partners.map((item) => item.id === partner.id ? partner : item) : [{ ...partner, id: `p-${Date.now()}` }, ...state.partners] })); setPartnerEdit(null); setToast("Partner saved"); }} /> : null}
      {templateOpen ? <TemplateModal partners={partners} onClose={() => setTemplateOpen(false)} onSave={(tpl) => { persist((state) => ({ ...state, templates: [tpl, ...state.templates] })); setTemplateOpen(false); setToast("Template saved"); }} /> : null}
      {billingOpen ? <BillingModal invoices={extras.invoices} onClose={() => setBillingOpen(false)} /> : null}
      {salesOpen ? <SalesModal onClose={() => setSalesOpen(false)} onToast={setToast} /> : null}
      {upgradePlan ? <ConfirmModal open title={`Switch to ${upgradePlan}?`} body={`Practice checkout: your plan will change from ${extras.plan} to ${upgradePlan}. Demo Mode never calls Stripe.`} confirmLabel="Confirm plan" onCancel={() => setUpgradePlan(null)} onConfirm={() => { persist((state) => ({ ...state, plan: upgradePlan })); setUpgradePlan(null); setToast(`Practice plan updated to ${upgradePlan}`); }} /> : null}
      {bulkMsg ? <PromptModal title="Send message" placeholder="Write a message to selected clients" onClose={() => setBulkMsg(false)} onSubmit={(text) => { persist((state) => ({ ...state, messages: [{ id: `bulk-${Date.now()}`, name: `${selected.length} clients`, initials: "BC", preview: text, type: "general", unread: false, replied: true, messages: [{ from: "me", body: text, at: "Just now" }] }, ...state.messages] })); setBulkMsg(false); setToast("Message sent"); }} /> : null}
      {bulkContractor ? <PromptModal title="Assign contractor" placeholder="Contractor name" onClose={() => setBulkContractor(false)} onSubmit={(name) => { persist((state) => ({ ...state, clients: state.clients.map((client) => selected.includes(client.owner?.id ?? "") ? { ...client, assignedContractors: Array.from(new Set([...(client.assignedContractors ?? []), name])) } : client) })); setBulkContractor(false); setToast("Contractor assigned"); }} /> : null}
      <ConfirmModal open={Boolean(removeId)} title="Remove client?" body="This removes the client from your portal list." confirmLabel="Remove" onCancel={() => setRemoveId(null)} onConfirm={() => { persist((state) => ({ ...state, clients: state.clients.filter((client) => client.owner?.id !== removeId) })); setRemoveId(null); setDetailId(null); setToast("Client removed"); }} />
      <PortalMobileNav
        accent="#B4552F"
        tab={tab}
        main={["dashboard", "clients", "messages"]}
        items={(Object.keys(titles) as Tab[]).map((id) => ({
          id,
          label: titles[id],
          badge: id === "clients" ? clients.length : id === "messages" ? messages.filter((item) => item.unread).length : undefined,
        }))}
        who={bundle.profile.full_name || "Agent"}
        sub={bundle.profile.company || "Agent Portal"}
        onTab={(id) => { setTab(id as Tab); setThreadOpen(false); }}
        onSignOut={async () => { await signOutEverywhere(); router.push("/login"); }}
      />
      <Toast message={toast} onDone={() => setToast(null)} />
      <HelpButton role="agent" userId={bundle.profile.id} name={bundle.profile.full_name || "Agent"} email={bundle.profile.email} screen={tab} />
    </div>
  );
}

function Stat({ label, value, sub, warn }: { label: string; value: string; sub: string; warn?: boolean }) {
  return (
    <div className="agent-stat-card">
      <div className="agent-stat-label">{label}</div>
      <div className="agent-stat-val" style={warn ? { color: "#993C1D" } : undefined}>{value}</div>
      <div className={`agent-stat-sub ${warn ? "warn" : "up"}`}>{sub}</div>
    </div>
  );
}

function HealthRow({ label, count, total, color }: { label: string; count: number; total: number; color: string }) {
  const pct = total ? Math.round((count / total) * 100) : 0;
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}><div className="health-dot" style={{ background: color }} /><span style={{ fontSize: 13 }}>{label}</span></div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ background: "#EDE9E2", borderRadius: 20, height: 8, width: 100, overflow: "hidden" }}><div style={{ background: color, height: "100%", width: `${pct}%` }} /></div>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{count}</span>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="cdp-section"><div className="cdp-section-title">{title}</div>{children}</div>;
}
function Row({ label, value }: { label: string; value?: string | null }) {
  return <div className="cdp-row"><span className="cdp-label">{label}</span><span className="cdp-val">{value ?? "—"}</span></div>;
}

function BroadcastCard({ item }: { item: Broadcast }) {
  return (
    <div className="broadcast-card">
      <div className="broadcast-info">
        <div className="broadcast-title">{item.title}</div>
        <div className="broadcast-meta">{item.audience} · {item.recipients ?? 0} recipients{item.openRate != null ? ` · ${item.openRate}% opened` : ""}{item.channels?.length ? ` · ${item.channels.join(" + ")}` : ""}</div>
      </div>
      <span className={`broadcast-status ${item.status === "sent" ? "bs-sent" : item.status === "draft" ? "bs-draft" : "bs-scheduled"}`}>{item.status}</span>
    </div>
  );
}

function ThreadPanel({ thread, reply, setReply, onSend, onViewProfile, onBack }: { thread?: MessageThread; reply: string; setReply: (value: string) => void; onSend: () => void; onViewProfile: () => void; onBack?: () => void }) {
  if (!thread) return <div style={{ padding: 20, color: "#8C8478" }}>Select a conversation</div>;
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {onBack ? <MessagesBackButton onBack={onBack} /> : null}
      <div style={{ padding: "14px 20px", borderBottom: ".5px solid rgba(0,0,0,.07)", display: "flex", justifyContent: "space-between", gap: 8 }}>
        <div>
          <div style={{ fontWeight: 600 }}>{thread.name}</div>
          <div style={{ fontSize: 11, color: "#8C8478" }}>{thread.preview}</div>
        </div>
        {thread.clientId ? <button type="button" className="pill-btn" onClick={onViewProfile}>View profile</button> : null}
      </div>
      {thread.context ? (
        <div style={{ margin: 12, background: "#F7F4EF", borderRadius: 10, padding: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: "#8C8478", marginBottom: 8 }}>AUTO-FILLED INQUIRY DATA</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {Object.entries(thread.context).map(([key, value]) => <div key={key}><div style={{ fontSize: 10, color: "#8C8478" }}>{key}</div><div style={{ fontSize: 12, fontWeight: 500 }}>{value}</div></div>)}
          </div>
        </div>
      ) : null}
      {thread.engagement ? <div style={{ margin: "0 12px 12px", background: "#FFF9F0", borderRadius: 10, padding: 12, fontSize: 12 }}><strong>Engagement signal. </strong>{thread.engagement}</div> : null}
      {thread.lenderAlert ? <div style={{ margin: "0 12px 12px", background: "#EFF6FF", borderRadius: 10, padding: 12, fontSize: 12 }}><strong>Lender alert. </strong>{thread.lenderAlert}</div> : null}
      <div style={{ flex: 1, padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
        {thread.messages.map((message, index) => (
          <div key={index} style={{ alignSelf: message.from === "me" ? "flex-end" : "flex-start", background: message.from === "me" ? "#C4694A" : "#F7F4EF", color: message.from === "me" ? "#fff" : "#22303E", borderRadius: 12, padding: "8px 10px", maxWidth: "80%", fontSize: 13 }}>
            {message.body}
            <div style={{ fontSize: 10, opacity: 0.7, marginTop: 4 }}>{message.at}</div>
          </div>
        ))}
      </div>
      <form onSubmit={(event) => { event.preventDefault(); onSend(); }} style={{ padding: 12, borderTop: ".5px solid rgba(0,0,0,.07)" }}>
        <textarea className="caf-textarea" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply" />
        <button type="submit" className="agent-topbar-btn" style={{ marginTop: 8 }}>Send reply</button>
      </form>
    </div>
  );
}

function BroadcastComposer({ agentName, company, clientCount, onClose, onSave }: { agentName: string; company: string; clientCount: number; onClose: () => void; onSave: (item: Broadcast) => void }) {
  const [type, setType] = useState("Tip of the month");
  const [audience, setAudience] = useState("All clients");
  const [channels, setChannels] = useState<string[]>(["In-app"]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("10:00");
  const [recurring, setRecurring] = useState("One-time");
  const [preview, setPreview] = useState(false);

  function toggle(channel: string) {
    setChannels((current) => current.includes(channel) ? current.filter((item) => item !== channel) : [...current, channel]);
  }

  function build(status: Broadcast["status"]): Broadcast {
    return {
      id: `bc-${Date.now()}`,
      title: subject || type,
      subject,
      body,
      audience,
      status,
      created_at: new Date().toISOString(),
      recipients: clientCount,
      channels,
      scheduledFor: date ? `${date} ${time}` : null,
      recurring,
      messageType: type,
      openRate: status === "sent" ? 0 : null,
    };
  }

  return (
    <div className="agent-broadcast-page open">
      <div className="abp-header">
        <button type="button" className="abp-back" onClick={onClose}>Back</button>
        <div className="abp-title">New broadcast</div>
      </div>
      <div className="abp-body">
        <div className="abp-form">
          <div className="abp-section">
            <div className="abp-section-title">Message type</div>
            <div className="abp-type-grid">
              {["Tip of the month", "Market update", "Seasonal reminder", "General message"].map((item) => (
                <button key={item} type="button" className={`abp-type-btn ${type === item ? "sel" : ""}`} onClick={() => setType(item)}><div className="abp-type-label">{item}</div></button>
              ))}
            </div>
          </div>
          <div className="abp-section">
            <div className="abp-section-title">Recipients</div>
            <select className="abp-select" value={audience} onChange={(e) => setAudience(e.target.value)}>
              <option>All clients</option>
              <option>Active clients only</option>
              <option>At-risk clients</option>
              <option>High value clients</option>
              <option>Clients with rate &gt; 6.5%</option>
            </select>
          </div>
          <div className="abp-section">
            <div className="abp-section-title">Delivery channel</div>
            <div className="abp-channel-row">
              {["In-app", "Email", "SMS"].map((channel) => (
                <button key={channel} type="button" className={`abp-channel-btn ${channels.includes(channel) ? "sel" : ""}`} onClick={() => toggle(channel)}>{channel}</button>
              ))}
            </div>
          </div>
          <div className="abp-section">
            <div className="abp-field"><div className="abp-label">Subject</div><input className="abp-input" value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
            <div className="abp-field">
              <div className="abp-label">Message</div>
              <textarea className="abp-textarea" maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} />
              <div className="bm-char-count">{body.length} / 500 characters</div>
            </div>
          </div>
          <div className="abp-section">
            <div className="abp-section-title">Schedule</div>
            <div className="abp-schedule-row">
              <input className="abp-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <input className="abp-input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <select className="abp-select" style={{ marginTop: 10 }} value={recurring} onChange={(e) => setRecurring(e.target.value)}>
              <option>One-time</option>
              <option>Monthly</option>
              <option>Quarterly</option>
              <option>Seasonal</option>
            </select>
          </div>
          {preview ? <div className="abp-preview-card"><div className="abp-preview-msg">{body || "Your message will appear here..."}</div></div> : null}
          <div className="abp-actions">
            <button type="button" className="abp-btn-primary" onClick={() => onSave(build(date ? "scheduled" : "sent"))}>{date ? "Schedule" : "Send"}</button>
            <button type="button" className="abp-btn-secondary" onClick={() => setPreview(true)}>Preview</button>
            <button type="button" className="abp-btn-secondary" onClick={() => onSave(build("draft"))}>Save draft</button>
          </div>
        </div>
        <div className="abp-preview-sticky">
          <div className="abp-preview-card">
            <div className="abp-preview-from">From your agent</div>
            <div style={{ color: "#fff", fontWeight: 600 }}>{agentName}</div>
            <div style={{ color: "rgba(255,255,255,.5)", fontSize: 11 }}>{company}</div>
            <div className="abp-preview-msg">{body || "Your message will appear here..."}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function InviteModal({ onClose, onToast, onCreated }: { onClose: () => void; onToast: (value: string) => void; onCreated: () => Promise<void> }) {
  const [method, setMethod] = useState<"email" | "sms" | "link" | "qr">("email");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [invite, setInvite] = useState<AgentInvite | null>(null);
  const url = invite ? inviteUrl(invite.invite_token) : `${typeof window === "undefined" ? "" : window.location.origin}/signup`;

  async function ensureInvite() {
    if (invite) return invite;
    const created = await createAgentInvite({ homeownerName: name || "New client", homeownerEmail: email || "invite@toft.local", homeAddress: address });
    setInvite(created);
    await onCreated();
    return created;
  }

  return (
    <div id="invite-client-modal" className="invite-modal-overlay open" onClick={onClose}>
      <div className="invite-modal" onClick={(event) => event.stopPropagation()}>
        <div className="invite-modal-header">
          <div style={{ color: "#fff", fontSize: 18, fontWeight: 700 }}>Invite a client</div>
        </div>
        <div className="invite-modal-body">
          <div className="invite-method-row">
            {([["email", "Email"], ["sms", "Text (SMS)"], ["link", "Direct Link"], ["qr", "QR Code"]] as const).map(([id, label]) => (
              <button key={id} type="button" className={`invite-method-btn ${method === id ? "sel" : ""}`} onClick={() => setMethod(id)}>{label}</button>
            ))}
          </div>
          <input className="abp-input" placeholder="Client name (optional)" value={name} onChange={(e) => setName(e.target.value)} style={{ marginBottom: 8 }} />
          <input className="abp-input" placeholder="Address (optional)" value={address} onChange={(e) => setAddress(e.target.value)} style={{ marginBottom: 8 }} />
          {method === "email" ? <input className="abp-input" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ marginBottom: 12 }} /> : null}
          {method === "sms" ? <input className="abp-input" placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} style={{ marginBottom: 12 }} /> : null}
          {method === "link" || method === "qr" ? (
            <div style={{ marginBottom: 12 }}>
              {method === "qr" ? <QrBlock value={url} label="Scan to open the invite" /> : <div style={{ fontSize: 13, wordBreak: "break-all" }}>{url}</div>}
            </div>
          ) : null}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="login-btn" style={{ flex: 1 }} onClick={async () => { await ensureInvite(); onToast(method === "sms" ? "Text invitation queued" : method === "email" ? "Invitation sent" : "Invite ready"); if (method === "email" || method === "sms") onClose(); }}>
              {method === "sms" ? "Send text" : method === "email" ? "Send invitation" : "Create invite"}
            </button>
            <button type="button" className="login-demo-btn" onClick={async () => { const created = await ensureInvite(); await navigator.clipboard.writeText(inviteUrl(created.invite_token)); onToast("Link copied"); }}>Copy</button>
            <button type="button" className="login-demo-btn" onClick={async () => { const created = await ensureInvite(); if (navigator.share) await navigator.share({ title: "Join Toft", url: inviteUrl(created.invite_token) }); else { await navigator.clipboard.writeText(inviteUrl(created.invite_token)); onToast("Link copied"); } }}>Share</button>
            {method === "qr" ? (
              <>
                <button type="button" className="login-demo-btn" onClick={() => { downloadFile("toft-invite-qr.txt", url); onToast("QR payload downloaded"); }}>Download</button>
                <button type="button" className="login-demo-btn" onClick={() => window.print()}>Print</button>
              </>
            ) : null}
            <button type="button" className="login-demo-btn" onClick={onClose}>Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AgentProfile({ profile, photoRef, onSave }: { profile: AgentBundle["profile"]; photoRef: React.RefObject<HTMLInputElement | null>; onSave: (patch: Partial<AgentBundle["profile"]>) => Promise<void> }) {
  const [name, setName] = useState(profile.full_name ?? "");
  const [title, setTitle] = useState(profile.title ?? "Licensed Real Estate Agent");
  const [company, setCompany] = useState(profile.company ?? "");
  const [email, setEmail] = useState(profile.email ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [website, setWebsite] = useState(profile.website ?? "mascorealty.com");
  const [bio, setBio] = useState(profile.bio ?? "Helping families find their forever homes in the Salt Lake Valley.");
  const [color, setColor] = useState(profile.brand_color ?? "#22303E");
  const [autoAccept, setAutoAccept] = useState(profile.auto_accept ?? true);
  const [photo, setPhoto] = useState(profile.photo_url ?? "");

  return (
    <div className="agent-tab-view active">
      <div className="profile-grid">
        <div className="profile-field-group">
          <div className="profile-field-title">Personal info</div>
          <div style={{ display: "flex", gap: 16, marginBottom: 16 }}>
            <div style={{ width: 80, height: 80, borderRadius: "50%", background: "#C4694A", overflow: "hidden", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>
              {photo ? <span style={{ width: "100%", height: "100%", backgroundImage: `url(${photo})`, backgroundSize: "cover", backgroundPosition: "center" }} /> : initials(name, "RM")}
            </div>
            <div>
              <input ref={photoRef} type="file" accept="image/*" hidden onChange={(e) => { const file = e.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => setPhoto(String(reader.result)); reader.readAsDataURL(file); }} />
              <button type="button" className="pill-btn" onClick={() => photoRef.current?.click()}>Upload photo</button>
              <button type="button" className="pill-btn" onClick={() => setPhoto("")}>Remove</button>
            </div>
          </div>
          <Field label="Full name" value={name} onChange={setName} />
          <Field label="Title" value={title} onChange={setTitle} />
          <Field label="Brokerage" value={company} onChange={setCompany} />
          <Field label="Email" value={email} onChange={setEmail} />
          <Field label="Phone" value={phone} onChange={setPhone} />
          <Field label="Website" value={website} onChange={setWebsite} />
          <div className="profile-field"><div className="profile-field-label">Bio</div><textarea className="profile-field-textarea" value={bio} onChange={(e) => setBio(e.target.value)} /></div>
        </div>
        <div>
          <div className="profile-field-group">
            <div className="profile-field-title">Brand color</div>
            <div className="color-picker-row">
              {BRAND_COLORS.map((item) => <button key={item} type="button" className={`color-swatch ${color === item ? "sel" : ""}`} style={{ background: item }} onClick={() => setColor(item)} />)}
            </div>
            <div className="brand-preview-card" style={{ background: color, marginTop: 12 }}>
              <div className="brand-preview-name">{name}</div>
              <div className="brand-preview-brokerage">{company}</div>
            </div>
          </div>
          <div className="profile-field-group">
            <div className="profile-field-title">Auto-accept new homeowner connections</div>
            <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 13 }}>Auto-accept connections</span>
              <input type="checkbox" checked={autoAccept} onChange={(e) => setAutoAccept(e.target.checked)} />
            </label>
          </div>
          <PortalSwitch current="agent" />
        </div>
      </div>
      <button id="agent-save-profile" type="button" className="agent-save-btn" onClick={() => onSave({ full_name: name, title, company, email, phone, website, bio, brand_color: color, auto_accept: autoAccept, photo_url: photo || null })}>Save changes</button>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <div className="profile-field"><div className="profile-field-label">{label}</div><input className="profile-field-input" value={value} onChange={(e) => onChange(e.target.value)} /></div>;
}

function PartnerModal({ partner, onClose, onSave }: { partner: PartnerRecord; onClose: () => void; onSave: (partner: PartnerRecord) => void }) {
  const [draft, setDraft] = useState(partner);
  return (
    <div className="install-modal" onClick={onClose}>
      <form className="install-card" onClick={(event) => event.stopPropagation()} onSubmit={(event: FormEvent) => { event.preventDefault(); onSave({ ...draft, initials: initials(draft.name) }); }}>
        <h2>{partner.id ? "Edit partner" : "Add partner"}</h2>
        <input className="login-input" style={{ marginTop: 8 }} placeholder="Name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} required />
        <input className="login-input" style={{ marginTop: 8 }} placeholder="Category" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
        <input className="login-input" style={{ marginTop: 8 }} placeholder="Phone" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
        <input className="login-input" style={{ marginTop: 8 }} placeholder="Website" value={draft.website} onChange={(e) => setDraft({ ...draft, website: e.target.value })} />
        <select className="caf-select" style={{ marginTop: 8 }} value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as PartnerRecord["status"] })}>
          <option>Active</option>
          <option>Draft</option>
        </select>
        <button type="submit" className="login-btn">Save partner</button>
      </form>
    </div>
  );
}

function TemplateModal({ partners, onClose, onSave }: { partners: PartnerRecord[]; onClose: () => void; onSave: (tpl: { id: string; name: string; category: string; partners: string[]; notes: string }) => void }) {
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  return (
    <div className="install-modal" onClick={onClose}>
      <form className="install-card" onClick={(event) => event.stopPropagation()} onSubmit={(event) => { event.preventDefault(); onSave({ id: `tpl-${Date.now()}`, name, category: "General", partners: picked, notes }); }}>
        <h2>Add template</h2>
        <input className="login-input" style={{ marginTop: 8 }} placeholder="Template name" value={name} onChange={(e) => setName(e.target.value)} required />
        {partners.map((partner) => (
          <label key={partner.id} style={{ display: "flex", gap: 8, marginTop: 8, fontSize: 13 }}>
            <input type="checkbox" checked={picked.includes(partner.name)} onChange={(e) => setPicked((current) => e.target.checked ? [...current, partner.name] : current.filter((item) => item !== partner.name))} />
            {partner.name}
          </label>
        ))}
        <textarea className="caf-textarea" style={{ marginTop: 8 }} placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <button type="submit" className="login-btn">Save template</button>
      </form>
    </div>
  );
}

function BillingModal({ invoices, onClose }: { invoices: { id: string; date: string; amount: string; status: string }[]; onClose: () => void }) {
  return (
    <div className="install-modal" onClick={onClose}>
      <div className="install-card" onClick={(event) => event.stopPropagation()}>
        <h2>Manage billing</h2>
        <p style={{ fontSize: 13, color: "#8C8478", margin: "8px 0" }}>Payment method · Visa ending 4242 (placeholder)</p>
        {invoices.map((item) => <div key={item.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "6px 0" }}><span>{item.date}</span><span>{item.amount}</span><span>{item.status}</span></div>)}
        <button type="button" className="login-btn" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

function SalesModal({ onClose, onToast }: { onClose: () => void; onToast: (value: string) => void }) {
  const [note, setNote] = useState("");
  return (
    <div className="install-modal" onClick={onClose}>
      <form className="install-card" onClick={(event) => event.stopPropagation()} onSubmit={(event) => { event.preventDefault(); onToast("Sales request sent"); onClose(); }}>
        <h2>Contact sales</h2>
        <textarea className="caf-textarea" style={{ marginTop: 8 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Tell us about your team" required />
        <button type="submit" className="login-btn">Send request</button>
      </form>
    </div>
  );
}

function PromptModal({ title, placeholder, onClose, onSubmit }: { title: string; placeholder: string; onClose: () => void; onSubmit: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <div className="install-modal" onClick={onClose}>
      <form className="install-card" onClick={(event) => event.stopPropagation()} onSubmit={(event) => { event.preventDefault(); if (value.trim()) onSubmit(value.trim()); }}>
        <h2>{title}</h2>
        <input className="login-input" style={{ marginTop: 8 }} placeholder={placeholder} value={value} onChange={(e) => setValue(e.target.value)} required />
        <button type="submit" className="login-btn">Save</button>
      </form>
    </div>
  );
}
