"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { QrBlock } from "@/components/QrBlock";
import { AgentMobileNav } from "@/components/agent/AgentMobileNav";
import { MessagesBackButton } from "@/components/portal/MobileNav";
import { NotificationBell } from "@/components/portal/NotificationBell";
import { ConfirmModal, PortalSwitch, Toast, healthColor, healthLabel } from "@/components/portal/shared";
import { inviteUrl } from "@/lib/app-url";
import { createAgentInvite, loadAgentBundle, signOutEverywhere, updateProfile } from "@/lib/data";
import { initials, money } from "@/lib/money";
import {
  audienceClients,
  demoSendBulk,
  equityOf,
  loadAgentExtras,
  mutateAgentExtras,
  previewFirstName,
  type AgentPortalExtras,
  type PartnerRecord,
} from "@/lib/portal-store";
import type { AgentBundle, AgentClient, AgentInvite, MessageThread } from "@/lib/types";
import type { AgentTask, BulkMessage, NotifyItem } from "@/lib/phase5-types";
import { AGENT_PLAN_KEYS, BILLING_PLANS, agentPlanFromStored, type BillingPlanKey } from "@/lib/billing-plans";
import { canCallBillingApi, openBillingPortal, startCheckout } from "@/lib/billing-client";
import { isDemoSession } from "@/lib/demo-store";
import { HelpButton } from "@/components/support/HelpButton";
import { LegalLinks } from "@/components/LegalLinks";
import { PartnerForm } from "@/components/partners/PartnerForm";
import { AgentRequestsCard } from "@/components/agent/AgentRequestsCard";
import {
  canCallAgentApi,
  createAgentPartner,
  createAgentTask,
  fetchAgentPartners,
  fetchAgentTasks,
  fetchBulkMessages,
  patchAgentPartner,
  patchAgentTask,
  patchBulkMessage,
  saveBulkMessage,
} from "@/lib/agent-api";
import { smsSkipReason, withSmsOptOut } from "@/lib/sms-compliance";

type Tab = "today" | "clients" | "messages" | "partners" | "profile" | "subscription";
type SortKey = "name" | "value" | "rate" | "active";
type HealthChip = "" | "atrisk" | "attention" | "healthy";

const TAGS = ["High value", "Sell signal", "High rate", "At-risk", "Active", "First-time buyer", "Low rate"];
const BRAND_COLORS = ["#22303E", "#C4694A", "#185FA5", "#3B6D11", "#534AB7", "#854F0B"];
const TEMPLATES = [
  { id: "tip", title: "Tip of the month", body: "Hi [First name], a quick home tip: replace HVAC filters this month so the system stays efficient." },
  { id: "market", title: "Market update", body: "Hi [First name], inventory moved this week. Want me to walk through what that means for your equity?" },
  { id: "season", title: "Seasonal reminder", body: "Hi [First name], time to service the AC and clean gutters before the next season." },
  { id: "checkin", title: "Checking in", body: "Hi [First name], just checking in. Reply if you want to talk through rates, repairs, or a move." },
];

export function AgentPortal() {
  const router = useRouter();
  const [bundle, setBundle] = useState<AgentBundle | null>(null);
  const [extras, setExtras] = useState<AgentPortalExtras | null>(null);
  const [tab, setTab] = useState<Tab>("today");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [threadOpen, setThreadOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerDraft, setComposerDraft] = useState<BulkMessage | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [healthFilter, setHealthFilter] = useState<HealthChip>("");
  const [search, setSearch] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [activityFilter, setActivityFilter] = useState("");
  const [connectionFilter, setConnectionFilter] = useState("");
  const [moreFilters, setMoreFilters] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [msgPane, setMsgPane] = useState<"inbox" | "bulk">("inbox");
  const [reply, setReply] = useState("");
  const [bulkTagOpen, setBulkTagOpen] = useState(false);
  const [bulkContractor, setBulkContractor] = useState(false);
  const [partnerEdit, setPartnerEdit] = useState<PartnerRecord | null>(null);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [billingOpen, setBillingOpen] = useState(false);
  const [salesOpen, setSalesOpen] = useState(false);
  const [upgradePlan, setUpgradePlan] = useState<AgentPortalExtras["plan"] | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [taskOpen, setTaskOpen] = useState(false);
  const [taskClientId, setTaskClientId] = useState<string | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  async function reload() {
    try {
      const next = await loadAgentBundle();
      setBundle(next);
      let portal = loadAgentExtras();
      if (canCallAgentApi()) {
        try {
          const [tasks, partners, bulk] = await Promise.all([fetchAgentTasks(), fetchAgentPartners(), fetchBulkMessages()]);
          portal = mutateAgentExtras((state) => ({
            ...state,
            tasks: tasks.length ? tasks : state.tasks,
            partners: partners.length ? partners : state.partners,
            bulkMessages: bulk.messages.length ? bulk.messages : state.bulkMessages,
          }));
        } catch {
          // Keep local extras if Phase 5 tables are not migrated yet.
        }
      }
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
  const partners = extras?.partners ?? [];
  const tasks = extras?.tasks ?? [];
  const bulkMessages = extras?.bulkMessages ?? [];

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
        if (sortKey === "value") return (b.home.estimated_value ?? 0) - (a.home.estimated_value ?? 0);
        if (sortKey === "rate") return (b.home.interest_rate ?? 0) - (a.home.interest_rate ?? 0);
        if (sortKey === "active") return (a.lastActiveDays ?? 0) - (b.lastActiveDays ?? 0);
        return (a.owner?.full_name ?? "").localeCompare(b.owner?.full_name ?? "");
      });
  }, [clients, search, healthFilter, tagFilter, activityFilter, connectionFilter, sortKey]);

  if (error) return <p style={{ padding: 20 }}>{error}</p>;
  if (!bundle || !extras) return <p style={{ padding: 20, color: "#8C8478" }}>Loading agent portal…</p>;

  const titles: Record<Tab, string> = {
    today: "Today",
    clients: "Clients",
    messages: "Messages",
    partners: "Partners",
    profile: "Profile",
    subscription: "Subscription",
  };

  const activeCount = clients.filter((item) => item.health === "healthy").length;
  const dormantCount = clients.filter((item) => item.health === "attention").length;
  const atriskCount = clients.filter((item) => item.health === "atrisk").length;
  const needsReply = messages.filter((item) => item.clientId && !item.replied);
  const atRiskClients = clients.filter((item) => item.health === "atrisk");
  const nextBulk = bulkMessages.find((item) => item.status === "scheduled" || item.status === "draft") ?? bulkMessages[0] ?? null;
  const thread = messages.find((item) => item.id === threadId) ?? null;
  const detail = clients.find((item) => (item.owner?.id ?? item.home.id) === detailId) ?? null;
  const unread = messages.filter((item) => item.unread).length;
  const overdueTasks = tasks.filter((item) => !item.done_at && item.due_date && item.due_date < new Date().toISOString().slice(0, 10));

  const notifications: NotifyItem[] = [
    ...needsReply.map((item) => ({ id: `reply-${item.id}`, title: `Reply to ${item.name}`, detail: item.preview, tab: "messages", targetId: item.id })),
    ...overdueTasks.map((item) => ({ id: `task-${item.id}`, title: "Overdue task", detail: item.text, tab: "today", targetId: item.id })),
  ];

  function persist(mutator: (state: AgentPortalExtras) => AgentPortalExtras) {
    setExtras(mutateAgentExtras(mutator));
  }

  function openClient(id: string) {
    setDetailId(id);
  }

  function openThreadForClient(clientId: string) {
    const match = messages.find((item) => item.clientId === clientId);
    setTab("messages");
    setMsgPane("inbox");
    if (match) {
      setThreadId(match.id);
      setThreadOpen(true);
    }
    setDetailId(null);
  }

  async function toggleTask(task: AgentTask) {
    const done = !task.done_at;
    persist((state) => ({
      ...state,
      tasks: state.tasks.map((item) => item.id === task.id ? { ...item, done_at: done ? new Date().toISOString() : null } : item),
    }));
    if (canCallAgentApi()) {
      try {
        await patchAgentTask(task.id, { done });
      } catch {
        // Local extras already updated.
      }
    }
  }

  async function addTask(input: { text: string; client_id: string | null; client_name: string | null; due_date: string | null }) {
    if (canCallAgentApi()) {
      try {
        const saved = await createAgentTask(input);
        persist((state) => ({ ...state, tasks: [saved.task as AgentTask, ...state.tasks] }));
        setToast("Task added");
        return;
      } catch {
        // Fall through to local extras.
      }
    }
    persist((state) => ({
      ...state,
      tasks: [{ id: `task-${Date.now()}`, ...input, done_at: null, created_at: new Date().toISOString() }, ...state.tasks],
    }));
    setToast("Task added");
  }

  function sendInboxReply() {
    if (!thread || !reply.trim()) return;
    persist((state) => ({
      ...state,
      messages: state.messages.map((item) => item.id === thread.id ? { ...item, unread: false, replied: true, preview: reply.trim(), messages: [...item.messages, { from: "me", body: reply.trim(), at: "Just now" }] } : item),
    }));
    setReply("");
    setToast("Reply sent");
  }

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
              {id === "messages" ? <span className="agent-nav-badge">{unread}</span> : null}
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
        <div className="agent-topbar">
            <div className="agent-topbar-title">{titles[tab]}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <NotificationBell
                items={notifications}
                onOpen={(item) => {
                  setTab(item.tab as Tab);
                  if (item.tab === "messages" && item.targetId) {
                    setMsgPane("inbox");
                    setThreadId(item.targetId);
                    setThreadOpen(true);
                  }
                }}
              />
              <HelpButton role="agent" userId={bundle.profile.id} name={bundle.profile.full_name || "Agent"} email={bundle.profile.email} screen={tab} />
              {tab === "clients" ? <button type="button" className="agent-topbar-btn" onClick={() => setInviteOpen(true)}>+ Add a client</button> : null}
              {tab === "partners" ? <button type="button" className="agent-topbar-btn" onClick={() => setPartnerEdit({ id: "", name: "", category: "HVAC", initials: "NP", phone: "", website: "", rating: 0, reviews: 0, discount: null, meta: "", about: "", endorsement: null, assignedCount: 0, status: "Active", googlePlaceId: null })}>+ Add partner</button> : null}
              {tab === "messages" ? <button type="button" className="agent-topbar-btn" onClick={() => { setComposerDraft(null); setComposerOpen(true); setMsgPane("bulk"); }}>+ Bulk message</button> : null}
            </div>
          </div>
        <div className="agent-content">
          {tab === "today" && !composerOpen ? (
            <div className="agent-tab-view active" data-testid="agent-today">
              <div className="agent-quick-row">
                <button type="button" className="agent-quick-btn" onClick={() => { setComposerDraft(null); setComposerOpen(true); }}>Message clients</button>
                <button type="button" className="agent-quick-btn" onClick={() => setInviteOpen(true)}>Add a client</button>
                <button type="button" className="agent-quick-btn" onClick={() => { setTaskClientId(null); setTaskOpen(true); }}>Add a task</button>
              </div>
              <AgentRequestsCard onToast={setToast} />
              <div className="agent-today-grid">
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div className="agent-card">
                    <div className="agent-card-header"><span className="agent-card-title">Needs your reply</span></div>
                    {needsReply.length ? needsReply.map((item) => (
                      <button key={item.id} type="button" className="msg-item unread" onClick={() => { setTab("messages"); setMsgPane("inbox"); setThreadId(item.id); setThreadOpen(true); }} style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}>
                        <div className="msg-av">{item.initials}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="msg-subject">{item.name}</div>
                          <div className="msg-preview">{item.preview}</div>
                        </div>
                      </button>
                    )) : <div style={{ padding: 16, fontSize: 13, color: "#8C8478" }}>No clients waiting on a reply.</div>}
                  </div>
                  <div className="agent-card">
                    <div className="agent-card-header">
                      <span className="agent-card-title">To do</span>
                      <button type="button" className="agent-card-action" onClick={() => { setTaskClientId(null); setTaskOpen(true); }}>Add a task</button>
                    </div>
                    {tasks.map((task) => {
                      const overdue = Boolean(!task.done_at && task.due_date && task.due_date < new Date().toISOString().slice(0, 10));
                      return (
                        <div key={task.id} className="todo-row">
                          <button type="button" className={`todo-check ${task.done_at ? "done" : ""}`} aria-label={task.done_at ? "Undo task" : "Complete task"} onClick={() => void toggleTask(task)} />
                          <div style={{ flex: 1 }}>
                            <div style={{ textDecoration: task.done_at ? "line-through" : "none", fontSize: 13 }}>{task.text}</div>
                            <div className={overdue ? "todo-overdue" : undefined} style={{ fontSize: 12, color: overdue ? "#993C1D" : "#8C8478" }}>
                              {task.client_name || "No client"}{task.due_date ? ` · ${task.due_date}` : ""}{overdue ? " · Overdue" : ""}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div className="agent-card">
                    <div className="agent-card-header"><span className="agent-card-title">Worth a call</span></div>
                    {atRiskClients.map((client) => (
                      <div key={client.owner?.id} className="todo-row">
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 600, fontSize: 13 }}>{client.owner?.full_name}</div>
                          <div style={{ fontSize: 12, color: "#993C1D" }}>{client.lastActive}</div>
                        </div>
                        <a className="pill-btn" href={`tel:${client.owner?.phone ?? ""}`}>Call</a>
                        <button type="button" className="pill-btn" onClick={() => openThreadForClient(client.owner?.id ?? "")}>Message</button>
                      </div>
                    ))}
                  </div>
                  <div className="agent-card">
                    <div className="agent-card-header"><span className="agent-card-title">Client health</span></div>
                    <div className="health-count-row">
                      <button type="button" className="health-count-btn" onClick={() => { setHealthFilter("healthy"); setTab("clients"); }}><div style={{ fontSize: 20, fontWeight: 700 }}>{activeCount}</div><div style={{ fontSize: 12 }}>Active</div></button>
                      <button type="button" className="health-count-btn" onClick={() => { setHealthFilter("attention"); setTab("clients"); }}><div style={{ fontSize: 20, fontWeight: 700 }}>{dormantCount}</div><div style={{ fontSize: 12 }}>Dormant</div></button>
                      <button type="button" className="health-count-btn" onClick={() => { setHealthFilter("atrisk"); setTab("clients"); }}><div style={{ fontSize: 20, fontWeight: 700, color: "#993C1D" }}>{atriskCount}</div><div style={{ fontSize: 12 }}>At-risk</div></button>
                    </div>
                  </div>
                  <div className="agent-card">
                    <div className="agent-card-header">
                      <span className="agent-card-title">Next bulk message</span>
                      <button type="button" className="agent-card-action" onClick={() => { setTab("messages"); setMsgPane("bulk"); }}>Open</button>
                    </div>
                    <div style={{ padding: "14px 20px" }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{nextBulk?.title ?? "No bulk message yet"}</div>
                      <div style={{ fontSize: 12, color: "#8C8478", margin: "4px 0 8px" }}>{nextBulk ? `${nextBulk.status} · ${nextBulk.audience}` : "Create one from Messages"}</div>
                      <div style={{ fontSize: 12 }}>{nextBulk?.body}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {tab === "clients" && !composerOpen ? (
            <div className="agent-tab-view active">
              <div className="client-search-bar">
                <div className="client-search-wrap">
                  <input className="client-search-input" placeholder="Search by name, email, or address..." value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <div className="client-filter-row">
                  {([["", "All"], ["atrisk", "At-risk"], ["attention", "Dormant"], ["healthy", "Active"]] as const).map(([id, label]) => (
                    <button key={label} type="button" className={`client-filter-btn ${healthFilter === id ? "active" : ""}`} onClick={() => setHealthFilter(id)}>{label}</button>
                  ))}
                  <button type="button" className="client-filter-btn" onClick={() => setMoreFilters((open) => !open)}>More filters</button>
                  <select className="client-filter-btn" value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)} aria-label="Sort clients">
                    <option value="name">Name</option>
                    <option value="value">Home value</option>
                    <option value="rate">Rate</option>
                    <option value="active">Last active</option>
                  </select>
                </div>
              </div>
              {moreFilters ? (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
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
                </div>
              ) : null}
              <div style={{ fontSize: 12, color: "#8C8478", marginBottom: 10 }}>Showing {filtered.length} of {clients.length} clients</div>
              {selected.length ? (
                <div className="bulk-bar float-bulk-bar" style={{ flexWrap: "wrap" }}>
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
                  <button type="button" className="bulk-btn" onClick={() => { setComposerDraft(null); setComposerOpen(true); }}>Send message</button>
                  <button type="button" className="bulk-btn" onClick={() => setBulkContractor(true)}>Assign contractor</button>
                  <button type="button" className="bulk-btn" style={{ marginLeft: "auto" }} onClick={() => setSelected([])}>Clear</button>
                </div>
              ) : null}
              <div className="agent-card agent-client-table" style={{ overflowX: "auto" }}>
                <table className="client-table" style={{ minWidth: 760 }}>
                  <thead>
                    <tr>
                      <th><input type="checkbox" checked={filtered.length > 0 && selected.length === filtered.length} onChange={(e) => setSelected(e.target.checked ? filtered.map((item) => item.owner?.id ?? "") : [])} /></th>
                      <th>Client / Property</th>
                      <th>Health</th>
                      <th>Rate</th>
                      <th>Last active</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((client) => {
                      const id = client.owner?.id ?? client.home.id;
                      return (
                        <tr key={id} className={selected.includes(id) ? "selected" : ""} onClick={() => openClient(id)}>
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
                          <td>{client.home.interest_rate}%</td>
                          <td style={{ fontSize: 12, color: (client.lastActiveDays ?? 0) >= 30 ? "#993C1D" : "#8C8478" }}>{client.lastActive}</td>
                          <td><button type="button" className="agent-card-action" onClick={(event) => { event.stopPropagation(); openClient(id); }}>View</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="agent-card agent-client-mobile">
                {filtered.map((client) => {
                  const id = client.owner?.id ?? client.home.id;
                  return (
                    <div key={id} className="agent-client-row">
                      <input type="checkbox" checked={selected.includes(id)} onChange={(e) => setSelected((current) => e.target.checked ? [...current, id] : current.filter((item) => item !== id))} />
                      <button type="button" onClick={() => openClient(id)} style={{ flex: 1, background: "none", border: "none", textAlign: "left" }}>
                        <div className="client-name">{client.owner?.full_name}</div>
                        <div className="client-addr">{healthLabel(client.health)} · {client.lastActive}</div>
                      </button>
                      <a className="pill-btn" href={`tel:${client.owner?.phone ?? ""}`} onClick={(event) => event.stopPropagation()}>Call</a>
                      <button type="button" className="pill-btn" onClick={() => openThreadForClient(id)}>Message</button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {tab === "messages" && !composerOpen ? (
            <div className="agent-tab-view active">
              <div className="agent-seg">
                <button type="button" className={msgPane === "inbox" ? "on" : ""} onClick={() => setMsgPane("inbox")}>Inbox</button>
                <button type="button" className={msgPane === "bulk" ? "on" : ""} onClick={() => setMsgPane("bulk")}>Bulk messages</button>
              </div>
              {msgPane === "inbox" ? (
                <div className={`agent-card agent-msg-grid m-split ${threadOpen ? "m-open" : ""}`} style={{ display: "grid", gridTemplateColumns: "minmax(220px, 320px) 1fr", minHeight: 520 }}>
                  <div style={{ borderRight: ".5px solid rgba(0,0,0,.07)" }}>
                    {messages.map((item) => (
                      <button key={item.id} type="button" className={`msg-item agent-msg-row ${item.unread ? "unread" : ""}`} onClick={() => { setThreadId(item.id); setThreadOpen(true); persist((state) => ({ ...state, messages: state.messages.map((msg) => msg.id === item.id ? { ...msg, unread: false } : msg) })); }} style={{ width: "100%", border: "none", background: thread?.id === item.id ? "#FFF9F7" : "transparent", textAlign: "left" }}>
                        <div className="msg-av">{item.initials}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="msg-subject">{item.name}</div>
                          <div className="msg-preview">{item.preview}</div>
                          <div style={{ fontSize: 10, color: item.replied ? "#3B6D11" : "#993C1D", marginTop: 3 }}>{item.replied ? "Replied" : "Needs reply"}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                  <ThreadPanel thread={thread ?? undefined} reply={reply} setReply={setReply} onBack={() => setThreadOpen(false)} onViewProfile={() => thread?.clientId && openClient(thread.clientId)} onSend={sendInboxReply} />
                </div>
              ) : (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
                    <div style={{ fontSize: 13, color: "#8C8478" }}>Drafts, scheduled sends, and past bulk messages.</div>
                    <button type="button" className="agent-topbar-btn" onClick={() => { setComposerDraft(null); setComposerOpen(true); }}>+ New bulk message</button>
                  </div>
                  {bulkMessages.map((item) => (
                    <div key={item.id} className="broadcast-card">
                      <div className="broadcast-info">
                        <div className="broadcast-title">{item.title || "Untitled"}</div>
                        <div className="broadcast-meta">{item.audience} · {item.channels.join(" + ")} · {item.status}</div>
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {item.status !== "sent" ? <button type="button" className="pill-btn" onClick={() => { setComposerDraft(item); setComposerOpen(true); }}>Edit</button> : null}
                        {item.status === "scheduled" || item.status === "draft" ? <button type="button" className="pill-btn" onClick={() => {
                          persist((state) => ({ ...state, bulkMessages: state.bulkMessages.map((msg) => msg.id === item.id ? { ...msg, status: "cancelled" } : msg) }));
                          if (canCallAgentApi()) void patchBulkMessage({ id: item.id, action: "cancel" });
                          setToast("Bulk message cancelled");
                        }}>Cancel</button> : null}
                        <button type="button" className="pill-btn" onClick={() => { setComposerDraft({ ...item, id: "", status: "draft", idempotency_key: null }); setComposerOpen(true); }}>Use again</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {composerOpen ? (
            <BulkComposer
              clients={clients}
              extras={extras}
              draft={composerDraft}
              preselected={selected}
              onClose={() => { setComposerOpen(false); setComposerDraft(null); }}
              onSaved={(next) => {
                setExtras(next);
                setComposerOpen(false);
                setComposerDraft(null);
                setTab("messages");
                setMsgPane("bulk");
              }}
              onToast={setToast}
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
                  <button type="button" className="pill-btn" onClick={() => setPartnerEdit({ id: "", name: "", category: "HVAC", initials: "NP", phone: "", website: "", rating: 0, reviews: 0, discount: null, meta: "", about: "", endorsement: null, assignedCount: 0, status: "Active", googlePlaceId: null })}>+ Add partner</button>
                </div>
              </div>
              <div className="agent-card" style={{ overflowX: "auto" }}>
                <table className="client-table">
                  <thead><tr><th>Contractor</th><th>Category</th><th>Assigned to</th><th>Status</th><th></th></tr></thead>
                  <tbody>
                    {partners.map((partner) => (
                      <tr key={partner.id}>
                        <td>
                          <div className="client-name">{partner.name}{partner.sampleData ? <span className="sample-data-pill" style={{ marginLeft: 8 }}>Sample data</span> : null}</div>
                          <div className="client-addr">{partner.phone} · <a href={`https://${partner.website.replace(/^https?:\/\//, "")}`} target="_blank" rel="noreferrer" style={{ color: "#C4694A" }}>{partner.website}</a>{partner.googlePlaceId ? " · Google profile linked" : ""}</div>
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
                    <ClientsUsedMeter plan={extras.plan} clientCount={clients.length} />
                    <button type="button" className="agent-topbar-btn" onClick={() => setUpgradePlan(extras.plan === "Pro" ? "Elite" : "Pro")}>Change plan</button>
                  </div>
                </div>
                <p style={{ fontSize: 13, color: "#8C8478", marginBottom: 12 }}>14-day free trial on agent plans. Checkout uses Stripe sandbox for real accounts.</p>
                <div className="plan-grid plan-grid-4">
                  {AGENT_PLAN_KEYS.map((key) => {
                    const plan = BILLING_PLANS[key];
                    const selectedPlan = extras.plan === plan.shortLabel;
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
                        style={{ textAlign: "left", background: selectedPlan ? "#22303E" : "#fff", color: selectedPlan ? "#fff" : "#22303E", borderRadius: 12, border: ".5px solid rgba(0,0,0,.07)", padding: 20 }}
                      >
                        <div style={{ fontWeight: 700 }}>{plan.shortLabel}</div>
                        <div style={{ fontSize: 22, fontWeight: 700 }}>{plan.priceLabel.replace("/mo", "")}{plan.priceCents != null ? <span style={{ fontSize: 13, fontWeight: 400 }}>/mo</span> : null}</div>
                        <div style={{ fontSize: 12, opacity: 0.7 }}>{plan.detail}</div>
                        {plan.contactSales ? <div style={{ fontSize: 12, marginTop: 8, fontWeight: 600 }}>Contact sales</div> : <div style={{ fontSize: 12, marginTop: 8 }}>{selectedPlan ? "Current" : "Change plan"}</div>}
                      </button>
                    );
                  })}
                </div>
                <button type="button" className="pill-btn" style={{ marginTop: 12 }} onClick={() => setSalesOpen(true)}>Contact sales</button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {detail ? (
        <div id="client-detail-overlay" className="client-detail-overlay open" data-testid="client-detail" onClick={() => setDetailId(null)}>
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
              <button type="button" className="cdp-action-btn primary" onClick={() => openThreadForClient(detail.owner?.id ?? "")}>Message</button>
              <a className="cdp-action-btn" href={`tel:${detail.owner?.phone ?? ""}`}>Call</a>
              <a className="cdp-action-btn" href={`sms:${detail.owner?.phone ?? ""}`}>Text</a>
              <a className="cdp-action-btn" href={`mailto:${detail.owner?.email ?? ""}`}>Email</a>
              <button type="button" className="cdp-action-btn" onClick={() => { setTaskClientId(detail.owner?.id ?? null); setTaskOpen(true); }}>Add task</button>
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
            <Section title="Tasks">
              {tasks.filter((task) => task.client_id === detail.owner?.id).map((task) => (
                <div key={task.id} className="todo-row" style={{ paddingLeft: 0, paddingRight: 0 }}>
                  <button type="button" className={`todo-check ${task.done_at ? "done" : ""}`} onClick={() => void toggleTask(task)} />
                  <div>
                    <div style={{ fontSize: 13 }}>{task.text}</div>
                    <div style={{ fontSize: 12, color: "#8C8478" }}>{task.due_date || "No due date"}</div>
                  </div>
                </div>
              ))}
              {!tasks.some((task) => task.client_id === detail.owner?.id) ? <div style={{ fontSize: 13, color: "#8C8478" }}>No tasks for this client yet.</div> : null}
            </Section>
            <Section title="Health & maintenance">
              <Row label="Health" value={healthLabel(detail.health)} />
              <Row label="Last active" value={detail.lastActive} />
            </Section>
            <div style={{ padding: 16 }}>
              <button type="button" className="login-demo-btn" onClick={() => setRemoveId(detail.owner?.id ?? null)}>Remove client</button>
            </div>
          </div>
        </div>
      ) : null}

      {inviteOpen && typeof document !== "undefined" ? createPortal(<InviteModal onClose={() => setInviteOpen(false)} onToast={setToast} onCreated={async () => { await reload(); }} />, document.body) : null}
      {partnerEdit ? <PartnerModal partner={partnerEdit} onClose={() => setPartnerEdit(null)} onSave={async (partner) => {
        if (canCallAgentApi()) {
          try {
            if (partner.id) await patchAgentPartner(partner.id, { ...partner, google_place_id: partner.googlePlaceId ?? null });
            else await createAgentPartner({ ...partner, googlePlaceId: partner.googlePlaceId ?? null });
          } catch {
            // Keep local save if the API is unavailable.
          }
        }
        persist((state) => ({ ...state, partners: partner.id ? state.partners.map((item) => item.id === partner.id ? partner : item) : [{ ...partner, id: `p-${Date.now()}` }, ...state.partners] }));
        setPartnerEdit(null);
        setToast("Partner saved");
      }} /> : null}
      {templateOpen ? <TemplateModal partners={partners} onClose={() => setTemplateOpen(false)} onSave={(tpl) => { persist((state) => ({ ...state, templates: [tpl, ...state.templates] })); setTemplateOpen(false); setToast("Template saved"); }} /> : null}
      {billingOpen ? <BillingModal invoices={extras.invoices} onClose={() => setBillingOpen(false)} /> : null}
      {salesOpen ? <SalesModal onClose={() => setSalesOpen(false)} onToast={setToast} /> : null}
      {upgradePlan ? <ConfirmModal open title={`Switch to ${upgradePlan}?`} body={`Practice checkout: your plan will change from ${extras.plan} to ${upgradePlan}. Demo Mode never calls Stripe.`} confirmLabel="Confirm plan" onCancel={() => setUpgradePlan(null)} onConfirm={() => { persist((state) => ({ ...state, plan: upgradePlan })); setUpgradePlan(null); setToast(`Plan updated to ${upgradePlan}`); }} /> : null}
      {bulkContractor ? <PromptModal title="Assign contractor" placeholder="Contractor name" onClose={() => setBulkContractor(false)} onSubmit={(name) => { persist((state) => ({ ...state, clients: state.clients.map((client) => selected.includes(client.owner?.id ?? "") ? { ...client, assignedContractors: Array.from(new Set([...(client.assignedContractors ?? []), name])) } : client) })); setBulkContractor(false); setToast("Contractor assigned"); }} /> : null}
      {taskOpen ? <TaskModal clients={clients} clientId={taskClientId} onClose={() => setTaskOpen(false)} onSave={async (input) => { await addTask(input); setTaskOpen(false); }} /> : null}
      <ConfirmModal open={Boolean(removeId)} title="Remove client?" body="This removes the client from your portal list." confirmLabel="Remove" onCancel={() => setRemoveId(null)} onConfirm={() => { persist((state) => ({ ...state, clients: state.clients.filter((client) => client.owner?.id !== removeId) })); setRemoveId(null); setDetailId(null); setToast("Client removed"); }} />
      <AgentMobileNav
        tab={tab}
        unread={unread}
        who={bundle.profile.full_name || "Agent"}
        sub={bundle.profile.company || "Agent Portal"}
        onTab={(id) => { setTab(id as Tab); setThreadOpen(false); setComposerOpen(false); }}
        onQuick={(action) => {
          if (action === "message") { setComposerDraft(null); setComposerOpen(true); }
          if (action === "client") setInviteOpen(true);
          if (action === "task") { setTaskClientId(null); setTaskOpen(true); }
        }}
        onSignOut={async () => { await signOutEverywhere(); router.push("/login"); }}
      />
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function BulkComposer({
  clients,
  extras,
  draft,
  preselected,
  onClose,
  onSaved,
  onToast,
}: {
  clients: AgentClient[];
  extras: AgentPortalExtras;
  draft: BulkMessage | null;
  preselected: string[];
  onClose: () => void;
  onSaved: (next: AgentPortalExtras) => void;
  onToast: (value: string) => void;
}) {
  const [step, setStep] = useState<"compose" | "review">("compose");
  const [audience, setAudience] = useState(draft?.audience ?? (preselected.length ? "Choose people" : "Everyone"));
  const [chosen, setChosen] = useState<string[]>(draft?.recipient_ids ?? preselected);
  const [title, setTitle] = useState(draft?.title ?? TEMPLATES[0].title);
  const [body, setBody] = useState(draft?.body ?? TEMPLATES[0].body);
  const [channels, setChannels] = useState<string[]>(draft?.channels ?? ["in_app"]);
  const [when, setWhen] = useState<"now" | "schedule">(draft?.status === "scheduled" ? "schedule" : "now");
  const [sendAt, setSendAt] = useState(draft?.send_at?.slice(0, 16) ?? "");
  const [busy, setBusy] = useState(false);
  const idempotencyRef = useRef(draft?.idempotency_key || `bulk-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const recipients = audienceClients(clients, audience, chosen);
  const previewName = recipients[0]?.owner?.full_name?.split(" ")[0] || "Sarah";
  const textOn = channels.some((item) => item === "text");
  const consented = recipients.filter((client) => {
    const consent = extras.textConsents.find((item) => item.client_id === client.owner?.id);
    return !smsSkipReason(consent);
  }).length;

  function toggleChannel(channel: string) {
    setChannels((current) => current.includes(channel) ? current.filter((item) => item !== channel) : [...current, channel]);
  }

  async function save(status: BulkMessage["status"]) {
    if (busy) return;
    setBusy(true);
    const payload = {
      title,
      body: textOn ? withSmsOptOut(body) : body,
      audience,
      channels,
      recipients: recipients.map((client) => ({ client_id: client.owner?.id ?? "", client_name: client.owner?.full_name })),
      send_at: when === "schedule" && sendAt ? new Date(sendAt).toISOString() : null,
      idempotency_key: idempotencyRef.current,
      action: status === "sent" ? "send" : status === "scheduled" ? "schedule" : "draft",
    };
    try {
      if (canCallAgentApi()) {
        if (draft?.id) await patchBulkMessage({ id: draft.id, ...payload, action: status === "sent" ? "send" : payload.action });
        else await saveBulkMessage(payload);
      }
      const next = mutateAgentExtras((state) => {
        if (draft?.id && status !== "sent") {
          return { ...state, bulkMessages: state.bulkMessages.map((item) => item.id === draft.id ? { ...item, title, body: payload.body, audience, channels, status, send_at: payload.send_at, updated_at: new Date().toISOString() } : item) };
        }
        return demoSendBulk({
          extras: state,
          title,
          body,
          audience,
          channels,
          recipients,
          sendAt: payload.send_at,
          status,
          idempotencyKey: idempotencyRef.current,
        }).extras;
      });
      onSaved(next);
      onToast(status === "draft" ? "Draft saved" : status === "scheduled" ? "Bulk message scheduled" : "Bulk message sent");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Unable to save bulk message");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="agent-broadcast-page open" data-testid="bulk-composer">
      <div className="abp-header">
        <button type="button" className="abp-back" onClick={onClose}>Back</button>
        <div className="abp-title">Bulk message</div>
      </div>
      <div className="bulk-composer">
        {step === "compose" ? (
          <>
            <div className="bulk-step">
              <h3>Who</h3>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {["Everyone", "Active", "Dormant", "At-risk", "Rate above 6.5%", "Choose people"].map((item) => (
                  <button key={item} type="button" className={`client-filter-btn ${audience === item ? "active" : ""}`} onClick={() => setAudience(item)}>{item}</button>
                ))}
              </div>
              {audience === "Choose people" ? (
                <div style={{ marginTop: 8, maxHeight: 180, overflow: "auto" }}>
                  {clients.map((client) => {
                    const id = client.owner?.id ?? "";
                    return (
                      <label key={id} style={{ display: "flex", gap: 8, fontSize: 13, padding: "4px 0" }}>
                        <input type="checkbox" checked={chosen.includes(id)} onChange={(e) => setChosen((current) => e.target.checked ? [...current, id] : current.filter((item) => item !== id))} />
                        {client.owner?.full_name}
                      </label>
                    );
                  })}
                </div>
              ) : null}
            </div>
            <div className="bulk-step">
              <h3>What</h3>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                {TEMPLATES.map((item) => (
                  <button key={item.id} type="button" className="pill-btn" onClick={() => { setTitle(item.title); setBody(item.body); }}>{item.title}</button>
                ))}
              </div>
              <input className="abp-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
              <textarea className="abp-textarea" style={{ marginTop: 8 }} value={body} onChange={(e) => setBody(e.target.value)} />
              <div className="abp-preview-card" style={{ marginTop: 8 }}>
                <div className="abp-preview-msg">{previewFirstName(textOn ? withSmsOptOut(body) : body, previewName)}</div>
              </div>
            </div>
            <div className="bulk-step">
              <h3>How</h3>
              {[["in_app", "In-app"], ["email", "Email"], ["text", "Text"]].map(([id, label]) => (
                <label key={id} style={{ display: "inline-flex", gap: 6, marginRight: 12, fontSize: 13 }}>
                  <input type="checkbox" checked={channels.includes(id)} onChange={() => toggleChannel(id)} /> {label}
                </label>
              ))}
              {textOn ? <p style={{ fontSize: 12, color: "#8C8478", marginTop: 8 }}>Texts go only to clients with recorded consent who have not replied STOP. Quiet hours 9:00 PM – 8:00 AM in the client&apos;s time zone are skipped. Every text includes “Reply STOP to opt out.” {consented} of {recipients.length} selected clients can receive a text right now.</p> : null}
            </div>
            <div className="bulk-step">
              <h3>When</h3>
              <label style={{ marginRight: 12 }}><input type="radio" checked={when === "now"} onChange={() => setWhen("now")} /> Send now</label>
              <label><input type="radio" checked={when === "schedule"} onChange={() => setWhen("schedule")} /> Schedule</label>
              {when === "schedule" ? <input className="abp-input" type="datetime-local" value={sendAt} onChange={(e) => setSendAt(e.target.value)} style={{ marginTop: 8 }} /> : null}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="agent-topbar-btn" onClick={() => setStep("review")}>Review</button>
              <button type="button" className="pill-btn" onClick={() => void save("draft")}>Save draft</button>
            </div>
          </>
        ) : (
          <>
            <div className="bulk-step">
              <h3>Review</h3>
              <p style={{ fontSize: 14 }}>This will go to <strong>{recipients.length}</strong> recipients via {channels.join(", ") || "no channel"}.</p>
              <p style={{ fontSize: 13, color: "#8C8478" }}>{audience} · {when === "now" ? "Send now" : `Schedule ${sendAt || "later"}`}</p>
              <div className="abp-preview-card"><div className="abp-preview-msg">{previewFirstName(textOn ? withSmsOptOut(body) : body, previewName)}</div></div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="pill-btn" onClick={() => setStep("compose")}>Edit</button>
              <button type="button" className="agent-topbar-btn" disabled={busy} onClick={() => void save(when === "schedule" ? "scheduled" : "sent")}>{when === "schedule" ? "Schedule" : "Send now"}</button>
              <button type="button" className="pill-btn" onClick={() => void save("draft")}>Save draft</button>
            </div>
          </>
        )}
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
          <div style={{ color: "#fff", fontSize: 18, fontWeight: 700 }}>Add a client</div>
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
            <button type="button" className="login-demo-btn" onClick={onClose}>Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AgentProfile({ profile, photoRef, onSave }: { profile: AgentBundle["profile"]; photoRef: React.RefObject<HTMLInputElement | null>; onSave: (patch: Partial<AgentBundle["profile"]>) => Promise<void> }) {
  const demo = isDemoSession();
  const [name, setName] = useState(profile.full_name ?? "");
  const [title, setTitle] = useState(profile.title && profile.title !== "Licensed Real Estate Agent" ? profile.title : "Real Estate Agent");
  const [company, setCompany] = useState(profile.company === "Masco Realty" || (!profile.company && demo) ? "Masco Realty | Utah Key Real Estate" : (profile.company ?? ""));
  const [email, setEmail] = useState(demo ? "" : (profile.email ?? ""));
  const [phone, setPhone] = useState(profile.phone && profile.phone !== "801-555-0199" && profile.phone !== "(801) 555-0182" ? profile.phone : demo ? "(435) 340-1453" : (profile.phone ?? ""));
  const [website, setWebsite] = useState(profile.website && profile.website !== "mascorealty.com" ? profile.website : demo ? "https://www.mascorealty.com/" : (profile.website ?? ""));
  const [bio, setBio] = useState(profile.bio && profile.bio !== "Helping families find their forever homes in the Salt Lake Valley." ? profile.bio : demo ? "Serving South Jordan and Salt Lake, Utah, Davis, and Weber counties." : (profile.bio ?? ""));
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
          <Field label="Email" value={email} onChange={setEmail} placeholder="Add email" />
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
            <div className="brand-preview-card" id="brand-preview" style={{ marginTop: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 42, height: 42, borderRadius: "50%", background: color || "#C4694A", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 14, fontWeight: 600, flexShrink: 0 }}>
                  {initials(name, "RM")}
                </div>
                <div>
                  <div className="brand-preview-name">{name || "Rylar Masco"}</div>
                  <div className="brand-preview-brokerage">{company || "Masco Realty | Utah Key Real Estate"}</div>
                </div>
              </div>
            </div>
          </div>
          <div className="profile-field-group">
            <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 13 }}>Auto-accept connections</span>
              <input type="checkbox" checked={autoAccept} onChange={(e) => setAutoAccept(e.target.checked)} />
            </label>
          </div>
          <PortalSwitch current="agent" />
          <LegalLinks />
        </div>
      </div>
      <button id="agent-save-profile" type="button" className="agent-save-btn" onClick={() => onSave({ full_name: name, title, company, email, phone, website, bio, brand_color: color, auto_accept: autoAccept, photo_url: photo || null })}>Save changes</button>
    </div>
  );
}

function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <div className="profile-field"><div className="profile-field-label">{label}</div><input className="profile-field-input" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /></div>;
}

function ClientsUsedMeter({ plan, clientCount }: { plan: AgentPortalExtras["plan"]; clientCount: number }) {
  const planKey = agentPlanFromStored(plan);
  const planLimit = BILLING_PLANS[planKey].clientLimit;
  if (planLimit == null) {
    return (
      <div style={{ background: "#F4F2EE", borderRadius: 10, padding: "14px 16px", marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
          <span style={{ fontSize: 13, color: "#3D4B5C" }}>Clients used</span>
          <span style={{ fontSize: 13, fontWeight: 600, color: "#22303E" }}>{clientCount} clients</span>
        </div>
      </div>
    );
  }
  const remaining = Math.max(0, planLimit - clientCount);
  const width = Math.min(100, Math.round((clientCount / planLimit) * 100));
  const upgradeCopy = plan === "Elite" ? "" : " Upgrade to Elite for up to 750 clients.";
  return (
    <div style={{ background: "#F4F2EE", borderRadius: 10, padding: "14px 16px", marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
        <span style={{ fontSize: 13, color: "#3D4B5C" }}>Clients used</span>
        <span style={{ fontSize: 13, fontWeight: 600, color: "#22303E" }}>{clientCount} of {planLimit}</span>
      </div>
      <div style={{ background: "#EDE9E2", borderRadius: 20, height: 8, overflow: "hidden" }}>
        <div style={{ background: "#C4694A", height: "100%", width: `${width}%`, borderRadius: 20 }} />
      </div>
      <div style={{ fontSize: 11, color: "#8C8478", marginTop: 6 }}>{remaining} slots remaining.{upgradeCopy}</div>
    </div>
  );
}

function PartnerModal({ partner, onClose, onSave }: { partner: PartnerRecord; onClose: () => void; onSave: (partner: PartnerRecord) => void }) {
  const [status, setStatus] = useState<PartnerRecord["status"]>(partner.status);
  return (
    <div className="install-modal" onClick={onClose}>
      <div className="install-card" onClick={(event) => event.stopPropagation()}>
        <h2>{partner.id ? "Edit partner" : "Add partner"}</h2>
        <select className="caf-select" style={{ marginTop: 8, marginBottom: 8 }} value={status} onChange={(e) => setStatus(e.target.value as PartnerRecord["status"])}>
          <option>Active</option>
          <option>Draft</option>
        </select>
        <PartnerForm
          initial={{
            name: partner.name,
            category: partner.category,
            phone: partner.phone,
            website: partner.website,
            notes: "",
            googlePlaceId: partner.googlePlaceId,
            googlePlaceName: partner.name,
          }}
          phoneOptionalWhenLinked
          showNotes={false}
          showWebsite
          demo={isDemoSession()}
          submitLabel="Save partner"
          onSubmit={async (value) => {
            onSave({
              ...partner,
              name: value.name,
              category: value.category,
              phone: value.phone,
              website: value.website || "",
              initials: initials(value.name),
              googlePlaceId: value.googlePlaceId,
              status,
            });
          }}
        />
      </div>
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

function TaskModal({ clients, clientId, onClose, onSave }: { clients: AgentClient[]; clientId: string | null; onClose: () => void; onSave: (input: { text: string; client_id: string | null; client_name: string | null; due_date: string | null }) => Promise<void> }) {
  const [text, setText] = useState("");
  const [selected, setSelected] = useState(clientId ?? "");
  const [due, setDue] = useState("");
  return (
    <div className="install-modal" onClick={onClose}>
      <form className="install-card" onClick={(event) => event.stopPropagation()} onSubmit={(event) => {
        event.preventDefault();
        const client = clients.find((item) => item.owner?.id === selected);
        void onSave({ text: text.trim(), client_id: selected || null, client_name: client?.owner?.full_name ?? null, due_date: due || null });
      }}>
        <h2>Add a task</h2>
        <input className="login-input" style={{ marginTop: 8 }} placeholder="Task" value={text} onChange={(e) => setText(e.target.value)} required />
        <select className="caf-select" style={{ marginTop: 8 }} value={selected} onChange={(e) => setSelected(e.target.value)}>
          <option value="">No client</option>
          {clients.map((client) => <option key={client.owner?.id} value={client.owner?.id}>{client.owner?.full_name}</option>)}
        </select>
        <input className="login-input" style={{ marginTop: 8 }} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        <button type="submit" className="login-btn">Save task</button>
      </form>
    </div>
  );
}
