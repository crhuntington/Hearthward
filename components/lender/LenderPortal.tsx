"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MessagesBackButton, PortalMobileNav } from "@/components/portal/MobileNav";
import { NotificationBell } from "@/components/portal/NotificationBell";
import { ConfirmModal, PortalSwitch, Toast, tagClass } from "@/components/portal/shared";
import type { NotifyItem } from "@/lib/phase5-types";
import { loadLenderBundle, signOutEverywhere, updateProfile } from "@/lib/data";
import { initials, money } from "@/lib/money";
import {
  downloadFile,
  equityOf,
  equityPct,
  loadLenderExtras,
  mutateLenderExtras,
  toCsv,
  type LenderPortalExtras,
} from "@/lib/portal-store";
import type { Broadcast, LenderBundle, MessageThread } from "@/lib/types";
import { BILLING_PLANS, LENDER_PLAN_KEYS, type BillingPlanKey } from "@/lib/billing-plans";
import { canCallBillingApi, openBillingPortal, startCheckout } from "@/lib/billing-client";
import { isDemoSession } from "@/lib/demo-store";
import { HelpButton } from "@/components/support/HelpButton";

type Tab = "dashboard" | "clients" | "inquiries" | "messages" | "broadcast" | "profile" | "subscription";
type SortKey = "name" | "rate" | "equity" | "balance";

export function LenderPortal() {
  const router = useRouter();
  const [bundle, setBundle] = useState<LenderBundle | null>(null);
  const [extras, setExtras] = useState<LenderPortalExtras | null>(null);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterRows, setFilterRows] = useState<Array<{ field: string; op: string; value: string }>>([{ field: "rate", op: "greater than", value: "" }]);
  const [chips, setChips] = useState<Array<{ field: string; op: string; value: string }>>([]);
  const [addClientOpen, setAddClientOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [clientId, setClientId] = useState<string | null>(null);
  const [inquiryId, setInquiryId] = useState<string | null>(null);
  const [inqFilter, setInqFilter] = useState<"all" | "new" | "replied" | "archived">("all");
  const [threadId, setThreadId] = useState<string | null>(null);
  const [threadOpen, setThreadOpen] = useState(false);
  const [msgSearch, setMsgSearch] = useState("");
  const [reply, setReply] = useState("");
  const [inqReply, setInqReply] = useState("");
  const [composerPrefill, setComposerPrefill] = useState<{ audience: string; subject: string; body: string } | null>(null);
  const [billingOpen, setBillingOpen] = useState(false);
  const [upgradePlan, setUpgradePlan] = useState<LenderPortalExtras["plan"] | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [crmOpen, setCrmOpen] = useState(false);
  const [emailFollow, setEmailFollow] = useState(false);
  const [bulkMsg, setBulkMsg] = useState<"inapp" | "email" | null>(null);
  const [bulkTag, setBulkTag] = useState(false);

  async function reload() {
    try {
      const next = await loadLenderBundle();
      setBundle(next);
      const portal = loadLenderExtras();
      setExtras(portal);
      setThreadId((current) => current ?? portal.messages[0]?.id ?? null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load the lender portal.");
    }
  }

  useEffect(() => { void reload(); }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const clients = useMemo(() => extras?.clients ?? [], [extras]);
  const inquiries = extras?.inquiries ?? [];
  const messages = extras?.messages ?? [];
  const broadcasts = extras?.broadcasts ?? [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((client) => {
      const hay = `${client.owner?.full_name ?? ""} ${client.home.address ?? ""} ${client.owner?.email ?? ""}`.toLowerCase();
      if (q && !hay.includes(q)) return false;
      for (const chip of chips) {
        if (!chip.value) continue;
        if (chip.field === "rate") {
          const rate = client.home.interest_rate ?? 0;
          const target = Number(chip.value);
          if (chip.op === "greater than" && !(rate > target)) return false;
          if (chip.op === "less than" && !(rate < target)) return false;
          if (chip.op === "equals" && rate !== target) return false;
        }
        if (chip.field === "equity") {
          const equity = equityPct(client);
          const target = Number(chip.value);
          if (chip.op === "greater than" && !(equity > target)) return false;
          if (chip.op === "less than" && !(equity < target)) return false;
        }
        if (chip.field === "balance") {
          const balance = client.home.mortgage_balance ?? 0;
          const target = Number(chip.value);
          if (chip.op === "greater than" && !(balance > target)) return false;
          if (chip.op === "less than" && !(balance < target)) return false;
        }
        if (chip.field === "term" && !(client.loanTerm ?? "").includes(chip.value.replace("yr", ""))) return false;
        if (chip.field === "tag" && !(client.tags ?? []).some((tag) => tag.toLowerCase().includes(chip.value.toLowerCase()))) return false;
        if (chip.field === "name" && !(client.owner?.full_name ?? "").toLowerCase().includes(chip.value.toLowerCase())) return false;
      }
      return true;
    }).sort((a, b) => {
      if (sortKey === "rate") return (a.home.interest_rate ?? 0) - (b.home.interest_rate ?? 0);
      if (sortKey === "equity") return equityOf(a) - equityOf(b);
      if (sortKey === "balance") return (a.home.mortgage_balance ?? 0) - (b.home.mortgage_balance ?? 0);
      return (a.owner?.full_name ?? "").localeCompare(b.owner?.full_name ?? "");
    });
  }, [clients, search, chips, sortKey]);

  if (error) return <p style={{ padding: 20 }}>{error}</p>;
  if (!bundle || !extras) return <p style={{ padding: 20, color: "#8C8478" }}>Loading lender portal…</p>;

  const titles: Record<Tab, string> = { dashboard: "Dashboard", clients: "Clients", inquiries: "Inquiries", messages: "Messages", broadcast: "Broadcast", profile: "Profile", subscription: "Subscription" };
  const avgRate = clients.length ? clients.reduce((sum, item) => sum + (item.home.interest_rate ?? 0), 0) / clients.length : 0;
  const refi = clients.filter((item) => (item.home.interest_rate ?? 0) > 6.5 || equityPct(item) >= 40);
  const highRate = clients.filter((item) => (item.home.interest_rate ?? 0) > 6.5);
  const equity = clients.reduce((sum, item) => sum + equityOf(item), 0);
  const unreadInq = inquiries.filter((item) => item.unread && !item.archived).length;
  const client = clientId ? clients.find((item) => (item.owner?.id ?? item.home.id) === clientId) ?? null : null;
  const inquiry = inquiryId ? inquiries.find((item) => item.id === inquiryId) ?? null : null;
  const inquiryClient = inquiry?.clientId ? clients.find((item) => (item.owner?.id ?? item.home.id) === inquiry.clientId) ?? null : null;
  const thread = threadId ? messages.find((item) => item.id === threadId) ?? null : null;
  const lenderNotes: NotifyItem[] = [
    ...inquiries.filter((item) => item.unread && !item.archived).map((item) => ({ id: item.id, title: `Inquiry from ${item.name}`, detail: item.detail, tab: "inquiries", targetId: item.id })),
    ...messages.filter((item) => item.unread).map((item) => ({ id: item.id, title: `Unread message from ${item.name}`, detail: item.preview, tab: "messages", targetId: item.id })),
  ];
  const visibleInq = inquiries.filter((item) => {
    if (inqFilter === "archived") return item.archived;
    if (item.archived) return false;
    if (inqFilter === "new") return item.status === "new";
    if (inqFilter === "replied") return item.status !== "new";
    return true;
  });

  function persist(mutator: (state: LenderPortalExtras) => LenderPortalExtras) {
    setExtras(mutateLenderExtras(mutator));
  }

  function exportCsv(rows = filtered) {
    downloadFile("toft-lender-clients.csv", toCsv(rows.map((item) => ({
      name: item.owner?.full_name,
      email: item.owner?.email,
      address: item.home.address,
      rate: item.home.interest_rate,
      equity: equityOf(item),
      balance: item.home.mortgage_balance,
      status: item.connection,
    }))), "text/csv");
    setToast("CSV downloaded");
  }

  return (
    <div className="lender-portal m-portal" style={{ ["--m-accent" as string]: "#185FA5" }}>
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
              {id === "inquiries" ? <span className="lender-nav-badge">{unreadInq}</span> : null}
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
          <button type="button" onClick={async () => { await signOutEverywhere(); router.push("/login"); }} style={{ marginTop: 12, width: "100%", background: "rgba(255,255,255,.07)", border: ".5px solid rgba(255,255,255,.1)", borderRadius: 7, padding: 7, fontSize: 12, color: "rgba(255,255,255,.5)" }}>Sign out</button>
        </div>
      </aside>
      <div className="lender-main">
        <div className="lender-topbar">
          <div className="lender-topbar-title">{titles[tab]}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <NotificationBell
              items={lenderNotes}
              onOpen={(item) => {
                setTab(item.tab as Tab);
                if (item.tab === "inquiries" && item.targetId) setInquiryId(item.targetId);
                if (item.tab === "messages" && item.targetId) { setThreadId(item.targetId); setThreadOpen(true); }
              }}
            />
            <HelpButton role="lender" userId={bundle.profile.id} name={bundle.profile.full_name || "Lender"} email={bundle.profile.email} screen={tab} />
            {tab === "clients" ? <button type="button" className="lender-topbar-btn" onClick={() => setAddClientOpen(true)}>+ Add Client</button> : <button type="button" className="lender-topbar-btn" onClick={() => { setComposerPrefill(null); setTab("broadcast"); }}>+ New Broadcast</button>}
          </div>
        </div>
        <div className="lender-content">
          {tab === "dashboard" ? (
            <div className="lender-tab-view active">
              <div className="lender-stat-grid">
                <div className="lender-stat-card"><div className="lender-stat-label">Total clients</div><div className="lender-stat-val">{clients.length}</div></div>
                <div className="lender-stat-card"><div className="lender-stat-label">Portfolio equity</div><div className="lender-stat-val" style={{ fontSize: 22 }}>{money(equity)}</div></div>
                <div className="lender-stat-card"><div className="lender-stat-label">Avg interest rate vs market</div><div className="lender-stat-val">{avgRate.toFixed(2)}%</div><div className="lender-stat-sub warn">Market rate: {extras.marketRate}%</div></div>
                <div className="lender-stat-card"><div className="lender-stat-label">Refi opportunities</div><div className="lender-stat-val" style={{ color: "#185FA5" }}>{refi.length}</div></div>
              </div>
              <div className="lender-two-col">
                <div className="lender-card">
                  <div className="lender-card-header"><span className="lender-card-title">Recent inquiries</span><button type="button" className="lender-card-action" onClick={() => setTab("inquiries")}>View all</button></div>
                  {inquiries.filter((item) => !item.archived).slice(0, 4).map((item) => (
                    <button key={item.id} type="button" className={`inq-item ${item.unread ? "unread" : ""}`} onClick={() => { setTab("inquiries"); setInquiryId(item.id); }} style={{ width: "100%", border: "none", background: "transparent", textAlign: "left" }}>
                      <div className="client-av">{item.initials}</div>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: "flex", gap: 6, alignItems: "center" }}><strong>{item.name}</strong><span className="inq-badge inq-refi">{item.type}</span></div>
                        <div style={{ fontSize: 12, color: "#8C8478" }}>{item.detail}</div>
                      </div>
                    </button>
                  ))}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div className="lender-card">
                    <div className="lender-card-header"><span className="lender-card-title">Portfolio health</span></div>
                    <div style={{ padding: 16 }}>
                      <div>Active {clients.filter((item) => item.health === "healthy").length}</div>
                      <div>Dormant {clients.filter((item) => item.health === "attention").length}</div>
                      <div>At-risk {clients.filter((item) => item.health === "atrisk").length}</div>
                    </div>
                    <div style={{ padding: "10px 20px", background: "#EFF6FF" }}>
                      <button type="button" className="lender-card-action" onClick={() => { setChips([{ field: "equity", op: "greater than", value: "40" }]); setTab("clients"); }}>View these clients ›</button>
                    </div>
                  </div>
                  <div className="lender-card">
                    <div className="lender-card-header"><span className="lender-card-title">Rate opportunity alert</span></div>
                    <div style={{ padding: 16 }}>
                      <div style={{ fontSize: 13, lineHeight: 1.6, marginBottom: 10 }}>Market rate is <strong>{extras.marketRate}%</strong>. You have <strong>{highRate.length} clients</strong> with rates above 6.5%.</div>
                      <button type="button" className="lender-topbar-btn" onClick={() => { setComposerPrefill({ audience: "Rate > 6.5%", subject: "Refinance opportunity", body: "Rates have moved. You may qualify for a lower payment — reply for a quote." }); setTab("broadcast"); }}>Send refinance alert</button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {tab === "clients" ? (
            <div className="lender-tab-view active">
              <div className="lender-filter-row">
                <div className="lender-search-wrap"><input className="lender-search-input" placeholder="Search by name, address..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
                <button type="button" className={`lender-filter-btn ${filterOpen ? "active" : ""}`} onClick={() => setFilterOpen((open) => !open)}>Build filter</button>
                <button type="button" className="lender-filter-btn" onClick={() => exportCsv()}>Export CSV</button>
              </div>
              {filterOpen ? (
                <div className="filter-panel lender-filter-builder">
                  {filterRows.map((row, index) => (
                    <div key={index} className="lender-filter-line">
                      <select className="filter-select" value={row.field} onChange={(e) => setFilterRows((current) => current.map((item, i) => i === index ? { ...item, field: e.target.value } : item))}>
                        <option value="rate">Interest rate</option>
                        <option value="equity">Equity %</option>
                        <option value="balance">Loan balance</option>
                        <option value="term">Loan term</option>
                        <option value="tag">Tag</option>
                        <option value="name">Name</option>
                      </select>
                      <select className="filter-select" value={row.op} onChange={(e) => setFilterRows((current) => current.map((item, i) => i === index ? { ...item, op: e.target.value } : item))}>
                        <option>greater than</option>
                        <option>less than</option>
                        <option>equals</option>
                        <option>contains</option>
                      </select>
                      <input className="filter-input" value={row.value} onChange={(e) => setFilterRows((current) => current.map((item, i) => i === index ? { ...item, value: e.target.value } : item))} placeholder="Value" />
                      <button type="button" className="pill-btn" onClick={() => setFilterRows((current) => current.filter((_, i) => i !== index))}>Remove</button>
                    </div>
                  ))}
                  <button type="button" className="pill-btn" onClick={() => setFilterRows((current) => [...current, { field: "rate", op: "greater than", value: "" }])}>Add condition</button>
                  <button type="button" className="lender-topbar-btn" onClick={() => { setChips(filterRows.filter((row) => row.value.trim())); setFilterOpen(false); }}>Apply filter</button>
                </div>
              ) : null}
              <div>{chips.map((chip, index) => <span key={`${chip.field}-${index}`} className="filter-chip">{chip.field} {chip.op} {chip.value} <button type="button" className="filter-chip-remove" onClick={() => setChips((current) => current.filter((_, i) => i !== index))}>×</button></span>)}</div>
              {extras.pending.length ? (
                <div className="lender-card" style={{ marginBottom: 12 }}>
                  <div className="lender-card-header"><span className="lender-card-title">Pending connections</span></div>
                  {extras.pending.map((item) => (
                    <div key={item.id} className="pending-row" style={{ padding: 12 }}>
                      <div style={{ flex: 1 }}><div>{item.name}</div><div style={{ fontSize: 11, color: "#8C8478" }}>{item.address}</div></div>
                      <button type="button" className="lender-topbar-btn" onClick={() => persist((state) => ({ ...state, pending: state.pending.filter((row) => row.id !== item.id) }))}>Approve</button>
                      <button type="button" className="pill-btn" onClick={() => persist((state) => ({ ...state, pending: state.pending.filter((row) => row.id !== item.id) }))}>Deny</button>
                    </div>
                  ))}
                </div>
              ) : null}
              {selected.length ? (
                <div className="lender-bulk-bar">
                  <span className="lender-bulk-bar-count">{selected.length} selected</span>
                  <button type="button" className="lender-bulk-btn" onClick={() => setBulkMsg("inapp")}>In-app message</button>
                  <button type="button" className="lender-bulk-btn" onClick={() => setBulkMsg("email")}>Email template</button>
                  <button type="button" className="lender-bulk-btn" onClick={() => setBulkTag(true)}>Assign tag</button>
                  <button type="button" className="lender-bulk-btn" onClick={() => exportCsv(clients.filter((item) => selected.includes(item.owner?.id ?? "")))}>Export CSV</button>
                  <button type="button" className="lender-bulk-btn" style={{ marginLeft: "auto" }} onClick={() => setSelected([])}>Clear</button>
                </div>
              ) : null}
              <div className="lender-card" style={{ overflowX: "auto" }}>
                <table className="client-table" style={{ minWidth: 760 }}>
                  <thead>
                    <tr>
                      <th><input type="checkbox" checked={filtered.length > 0 && selected.length === filtered.length} onChange={(e) => setSelected(e.target.checked ? filtered.map((item) => item.owner?.id ?? "") : [])} /></th>
                      <th onClick={() => setSortKey("name")} style={{ cursor: "pointer" }}>Client</th>
                      <th onClick={() => setSortKey("rate")} style={{ cursor: "pointer" }}>Rate</th>
                      <th onClick={() => setSortKey("equity")} style={{ cursor: "pointer" }}>Equity %</th>
                      <th onClick={() => setSortKey("balance")} style={{ cursor: "pointer" }}>Loan Balance</th>
                      <th>Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((item) => {
                      const id = item.owner?.id ?? item.home.id;
                      return (
                        <tr key={id} onClick={() => setClientId(id)}>
                          <td onClick={(event) => event.stopPropagation()}><input type="checkbox" checked={selected.includes(id)} onChange={(e) => setSelected((current) => e.target.checked ? [...current, id] : current.filter((value) => value !== id))} /></td>
                          <td><div className="client-name">{item.owner?.full_name}</div><div className="client-addr">{item.home.address}</div></td>
                          <td>{item.home.interest_rate}%</td>
                          <td>{equityPct(item)}%</td>
                          <td>{money(item.home.mortgage_balance)}</td>
                          <td><span className="broadcast-status bs-sent">{item.connection}</span></td>
                          <td><button type="button" className="lender-card-action" onClick={(event) => { event.stopPropagation(); setClientId(id); }}>View</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === "inquiries" ? (
            <div className="lender-tab-view active">
              <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
                {(["all", "new", "replied", "archived"] as const).map((id) => (
                  <button key={id} type="button" className={`lender-filter-btn ${inqFilter === id ? "active" : ""}`} onClick={() => setInqFilter(id)}>{id[0].toUpperCase() + id.slice(1)}{id === "new" ? ` (${unreadInq})` : ""}</button>
                ))}
                <span className="lender-nav-badge">{unreadInq} unread</span>
              </div>
              <div className="lender-card">
                {visibleInq.map((item) => (
                  <button key={item.id} type="button" className={`inq-item ${item.unread ? "unread" : ""}`} onClick={() => { setInquiryId(item.id); persist((state) => ({ ...state, inquiries: state.inquiries.map((inq) => inq.id === item.id ? { ...inq, unread: false } : inq) })); }} style={{ width: "100%", border: "none", background: "transparent", textAlign: "left" }}>
                    <div className="client-av">{item.initials}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><strong>{item.name}</strong><span className="inq-badge inq-refi">{item.type}</span><span className="inq-status-new">{item.status}</span></div>
                      <div style={{ fontSize: 12, color: "#3D4B5C" }}>{item.detail}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {tab === "messages" ? (
            <div className="lender-tab-view active">
              <div className={`lender-card lender-msg-grid m-split ${threadOpen ? "m-open" : ""}`} style={{ display: "grid", gridTemplateColumns: "minmax(200px, 280px) 1fr", minHeight: 480 }}>
                <div>
                  <div style={{ padding: 12 }}><input className="lender-search-input" style={{ paddingLeft: 12 }} placeholder="Search conversations..." value={msgSearch} onChange={(e) => setMsgSearch(e.target.value)} /></div>
                  {messages.filter((item) => item.name.toLowerCase().includes(msgSearch.toLowerCase())).map((item) => (
                    <button key={item.id} type="button" className="inq-item" onClick={() => { setThreadId(item.id); setThreadOpen(true); }} style={{ width: "100%", border: "none", background: thread?.id === item.id ? "#F0F6FF" : "transparent", textAlign: "left" }}>
                      <div><div style={{ fontWeight: 600 }}>{item.name}</div><div className="msg-preview">{item.preview}</div><div style={{ fontSize: 10, color: "#8C8478" }}>{item.messages.at(-1)?.at}</div></div>
                    </button>
                  ))}
                </div>
                <MessagePane thread={thread ?? undefined} reply={reply} setReply={setReply} onBack={() => setThreadOpen(false)} onSend={() => {
                  if (!thread || !reply.trim()) return;
                  persist((state) => ({ ...state, messages: state.messages.map((item) => item.id === thread.id ? { ...item, unread: false, preview: reply.trim(), messages: [...item.messages, { from: "me", body: reply.trim(), at: "Just now" }] } : item) }));
                  setReply("");
                  setToast("Message sent");
                }} />
              </div>
            </div>
          ) : null}

          {tab === "broadcast" ? (
            <LenderBroadcast
              prefill={composerPrefill}
              broadcasts={broadcasts}
              onSave={(item) => { persist((state) => ({ ...state, broadcasts: [item, ...state.broadcasts] })); setToast(item.status === "draft" ? "Draft saved" : item.status === "scheduled" ? "Broadcast scheduled" : "Broadcast sent"); setComposerPrefill(null); }}
            />
          ) : null}

          {tab === "profile" ? (
            <LenderProfile
              profile={bundle.profile}
              extras={extras}
              onSave={async (patch) => { await updateProfile(patch); await reload(); setToast("Profile saved"); }}
              onPending={(id, approve) => persist((state) => ({ ...state, pending: state.pending.filter((item) => item.id !== id), clients: approve ? state.clients : state.clients }))}
            />
          ) : null}

          {tab === "subscription" ? (
            <div className="lender-tab-view active">
              <div className="lender-card">
                <div className="lender-card-header"><span className="lender-card-title">Current plan</span><button type="button" className="lender-card-action" onClick={() => {
                  if (!canCallBillingApi()) {
                    setBillingOpen(true);
                    return;
                  }
                  void openBillingPortal().then((url) => { window.location.href = url; }).catch((err) => setToast(err instanceof Error ? err.message : "Unable to open billing"));
                }}>Manage card / billing portal</button></div>
                <div style={{ padding: 20 }}>
                  <div style={{ fontSize: 22, fontWeight: 700 }}>{extras.plan}</div>
                  <div style={{ fontSize: 13, color: "#8C8478", marginTop: 4 }}>{extras.plan === "Tier 2" ? "$40/mo" : extras.plan === "Tier 3" ? "$50/mo" : "$30/mo"}</div>
                  <div style={{ background: "#F4F2EE", borderRadius: 10, padding: 14, marginTop: 12 }}>
                    <div>{clients.length} / {extras.plan === "Tier 3" ? "500+" : extras.plan === "Tier 2" ? 500 : 200} borrowers</div>
                    <div style={{ background: "#EDE9E2", height: 8, borderRadius: 20, marginTop: 6 }}><div style={{ background: "#185FA5", height: "100%", width: `${Math.min(100, clients.length)}%` }} /></div>
                  </div>
                </div>
              </div>
              <p style={{ fontSize: 13, color: "#8C8478", margin: "12px 0" }}>14-day free trial on lender plans. Checkout uses Stripe sandbox for real accounts.</p>
              <div className="plan-grid">
                {LENDER_PLAN_KEYS.map((key) => {
                  const plan = BILLING_PLANS[key];
                  const selected = extras.plan === plan.shortLabel;
                  return (
                    <button key={key} type="button" onClick={() => {
                      if (isDemoSession() || !canCallBillingApi()) {
                        setUpgradePlan(plan.shortLabel as LenderPortalExtras["plan"]);
                        return;
                      }
                      void startCheckout(key as BillingPlanKey).then((url) => { window.location.href = url; }).catch((err) => setToast(err instanceof Error ? err.message : "Unable to start checkout"));
                    }} style={{ background: selected ? "#22303E" : "#fff", color: selected ? "#fff" : "#22303E", borderRadius: 12, padding: 20, textAlign: "left" }}>
                      <div style={{ fontWeight: 700 }}>{plan.shortLabel}</div>
                      <div>{plan.priceLabel}</div>
                      <div style={{ fontSize: 12, marginTop: 8 }}>{plan.detail}</div>
                      <div style={{ fontSize: 12, marginTop: 8 }}>{selected ? "Current" : "Start checkout"}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {client ? (
        <div id="lender-client-overlay" className="lender-detail-overlay open" onClick={() => setClientId(null)}>
          <div className="lender-detail-panel" onClick={(event) => event.stopPropagation()}>
            <div className="ldp-header"><div><div style={{ color: "#fff", fontSize: 18, fontWeight: 700 }}>{client.owner?.full_name}</div><div style={{ color: "rgba(255,255,255,.6)", fontSize: 12 }}>{client.home.address}</div></div><button type="button" className="ldp-close" onClick={() => setClientId(null)}>✕</button></div>
            <div className="ldp-section" data-testid="lender-client-panel">
              <div className="ldp-section-title">Loan breakdown</div>
              <div className="ldp-row"><span className="ldp-label">Rate</span><span className="ldp-val">{client.home.interest_rate}%</span></div>
              <div className="ldp-row"><span className="ldp-label">Balance</span><span className="ldp-val">{money(client.home.mortgage_balance)}</span></div>
              <div className="ldp-row"><span className="ldp-label">Value</span><span className="ldp-val">{money(client.home.estimated_value)}</span></div>
              <div className="ldp-row"><span className="ldp-label">Equity</span><span className="ldp-val">{money(equityOf(client))} ({equityPct(client)}%)</span></div>
              <div className="ldp-row"><span className="ldp-label">Est. refi savings</span><span className="ldp-val">{money(Math.max(0, ((client.home.interest_rate ?? 0) - extras.marketRate) * (client.home.mortgage_balance ?? 0) / 100 / 12))}/mo</span></div>
            </div>
            <div className="ldp-section"><div className="ldp-section-title">Tags</div>{(client.tags ?? []).map((tag) => <span key={tag} className={tagClass(tag)}>{tag}</span>)}</div>
            <div className="ldp-section"><div className="ldp-section-title">Activity</div><div className="ldp-row"><span className="ldp-label">Last active</span><span className="ldp-val">{client.lastActive}</span></div></div>
            <div style={{ padding: 16, display: "flex", gap: 8 }}>
              <button type="button" className="lender-topbar-btn" onClick={() => { setTab("messages"); setClientId(null); }}>Message</button>
              <button type="button" className="login-demo-btn" onClick={() => setRemoveId(client.owner?.id ?? null)}>Remove from portfolio</button>
            </div>
          </div>
        </div>
      ) : null}

      {inquiry ? (
        <div id="lender-inquiry-overlay" className="lender-detail-overlay open" onClick={() => setInquiryId(null)}>
          <div className="lender-detail-panel" onClick={(event) => event.stopPropagation()}>
            <div className="ldp-header"><div><div style={{ color: "#fff", fontSize: 18, fontWeight: 700 }}>{inquiryClient?.owner?.full_name ?? inquiry.name}</div><div style={{ color: "rgba(255,255,255,.6)", fontSize: 12 }}>{inquiry.type}</div></div><button type="button" className="ldp-close" onClick={() => setInquiryId(null)}>✕</button></div>
            <div className="ldp-section" data-testid="lender-inquiry-panel">
              <div className="ldp-section-title">Auto-filled homeowner loan / equity</div>
              <div className="ldp-row"><span className="ldp-label">Detail</span><span className="ldp-val" style={{ fontSize: 12 }}>{inquiry.detail}</span></div>
              {inquiryClient ? (
                <>
                  <div className="ldp-row"><span className="ldp-label">Rate</span><span className="ldp-val">{inquiryClient.home.interest_rate}%</span></div>
                  <div className="ldp-row"><span className="ldp-label">Value</span><span className="ldp-val">{money(inquiryClient.home.estimated_value)}</span></div>
                  <div className="ldp-row"><span className="ldp-label">Equity</span><span className="ldp-val">{money(equityOf(inquiryClient))}</span></div>
                </>
              ) : null}
            </div>
            <div className="ldp-section">
              <div className="ldp-section-title">Contact</div>
              <div className="ldp-row"><span className="ldp-label">Phone</span><span className="ldp-val">{inquiryClient?.owner?.phone ?? inquiry.phone}</span></div>
              <div className="ldp-row"><span className="ldp-label">Email</span><span className="ldp-val">{inquiryClient?.owner?.email ?? inquiry.email}</span></div>
            </div>
            <div style={{ display: "flex", gap: 6, padding: "0 24px 12px", flexWrap: "wrap" }}>
              {(["new", "contacted", "application", "closed"] as const).map((status) => (
                <button key={status} type="button" className={`pill-btn ${inquiry.status === status ? "pill-btn-primary" : ""}`} onClick={() => persist((state) => ({ ...state, inquiries: state.inquiries.map((item) => item.id === inquiry.id ? { ...item, status } : item) }))}>{status}</button>
              ))}
            </div>
            <div className="msg-thread">
              {(inquiry.messages ?? []).map((message, index) => (
                <div key={index} className={`msg-bubble ${message.from === "me" ? "from-lender" : "from-client"}`}>{message.body}<div className="msg-bubble-meta">{message.at}</div></div>
              ))}
            </div>
            <form onSubmit={(event) => { event.preventDefault(); if (!inqReply.trim()) return; persist((state) => ({ ...state, inquiries: state.inquiries.map((item) => item.id === inquiry.id ? { ...item, status: item.status === "new" ? "contacted" : item.status, messages: [...(item.messages ?? []), { from: "me", body: inqReply.trim(), at: "Just now" }] } : item) })); setInqReply(""); }} style={{ padding: 16, display: "flex", gap: 8 }}>
              <input className="login-input" value={inqReply} onChange={(e) => setInqReply(e.target.value)} placeholder="Reply" />
              <button type="submit" className="lender-topbar-btn">Send</button>
            </form>
            <div style={{ padding: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="pill-btn" onClick={() => setCrmOpen(true)}>Forward to CRM</button>
              <button type="button" className="pill-btn" onClick={() => { downloadFile(`${inquiry.name}-inquiry.txt`, `${inquiry.name}\n${inquiry.type}\n${inquiry.detail}\n${(inquiry.messages ?? []).map((item) => item.body).join("\n")}`); window.print(); setToast("Inquiry summary ready to print"); }}>Export PDF</button>
              <button type="button" className="pill-btn" onClick={() => setEmailFollow(true)}>Send email follow-up</button>
              <a className="pill-btn" href={`tel:${inquiryClient?.owner?.phone ?? inquiry.phone ?? ""}`}>Call</a>
              <a className="pill-btn" href={`mailto:${inquiryClient?.owner?.email ?? inquiry.email ?? ""}`}>Email</a>
              <button type="button" className="pill-btn" onClick={() => { downloadFile(`${inquiry.name}-inquiry.csv`, toCsv([{ name: inquiryClient?.owner?.full_name ?? inquiry.name, type: inquiry.type, detail: inquiry.detail, phone: inquiryClient?.owner?.phone ?? inquiry.phone, email: inquiryClient?.owner?.email ?? inquiry.email }]), "text/csv"); setToast("Inquiry CSV exported"); }}>Export CSV</button>
              {inquiry.archived ? (
                <button type="button" className="pill-btn" onClick={() => { persist((state) => ({ ...state, inquiries: state.inquiries.map((item) => item.id === inquiry.id ? { ...item, archived: false } : item) })); setToast("Moved to inbox"); }}>Move to inbox</button>
              ) : (
                <button type="button" className="pill-btn" onClick={() => { persist((state) => ({ ...state, inquiries: state.inquiries.map((item) => item.id === inquiry.id ? { ...item, archived: true, unread: false } : item) })); setInquiryId(null); setToast("Inquiry archived"); }}>Archive</button>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {billingOpen ? <div className="install-modal" onClick={() => setBillingOpen(false)}><div className="install-card" onClick={(event) => event.stopPropagation()}><h2>Manage billing</h2><p style={{ fontSize: 13, margin: "8px 0" }}>Visa ending 4242 (placeholder)</p>{extras.invoices.map((item) => <div key={item.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}><span>{item.date}</span><span>{item.amount}</span><span>{item.status}</span></div>)}<button type="button" className="login-btn" onClick={() => setBillingOpen(false)}>Close</button></div></div> : null}
      {crmOpen ? <ConfirmModal open title="Forward to CRM" body="This inquiry will be marked as forwarded to your CRM." confirmLabel="Forward" onCancel={() => setCrmOpen(false)} onConfirm={() => { setCrmOpen(false); setToast("Forwarded to CRM"); }} /> : null}
      {emailFollow ? <ConfirmModal open title="Send email follow-up" body={`Send a follow-up email to ${inquiry?.email ?? "the client"}?`} confirmLabel="Send email" onCancel={() => setEmailFollow(false)} onConfirm={() => { setEmailFollow(false); setToast("Follow-up email queued"); }} /> : null}
      {upgradePlan ? <ConfirmModal open title={`Upgrade to ${upgradePlan}?`} body={`Practice checkout: switch from ${extras.plan} to ${upgradePlan}. Demo Mode never calls Stripe.`} confirmLabel="Confirm upgrade" onCancel={() => setUpgradePlan(null)} onConfirm={() => { persist((state) => ({ ...state, plan: upgradePlan })); setUpgradePlan(null); setToast(`Practice plan updated to ${upgradePlan}`); }} /> : null}
      <ConfirmModal open={Boolean(removeId)} title="Remove from portfolio?" body="This client will be removed from your lender portfolio." confirmLabel="Remove" onCancel={() => setRemoveId(null)} onConfirm={() => { persist((state) => ({ ...state, clients: state.clients.filter((item) => item.owner?.id !== removeId) })); setRemoveId(null); setClientId(null); setToast("Client removed"); }} />
      {bulkMsg ? <Prompt title={bulkMsg === "email" ? "Email template" : "In-app message"} onClose={() => setBulkMsg(null)} onSubmit={(text) => { persist((state) => ({ ...state, messages: [{ id: `b-${Date.now()}`, name: `${selected.length} clients`, initials: "BC", preview: text, type: "general", unread: false, messages: [{ from: "me", body: text, at: "Just now" }] }, ...state.messages] })); setBulkMsg(null); setToast("Message sent"); }} /> : null}
      {addClientOpen ? <AddClientModal onClose={() => setAddClientOpen(false)} onSave={(draft) => {
        persist((state) => ({
          ...state,
          clients: [{
            owner: { id: `l-${Date.now()}`, email: draft.email, full_name: draft.name, role: "homeowner", company: null, phone: draft.phone, onboarding_completed: true, created_at: new Date().toISOString() },
            home: { id: `lh-${Date.now()}`, owner_id: `l-${Date.now()}`, agent_id: null, name: draft.address, address: draft.address, city: "Salt Lake City", state: "UT", zip: "84100", year_built: 2008, sqft: 1800, home_type: "Single family", created_at: new Date().toISOString(), estimated_value: 450000, mortgage_balance: 280000, interest_rate: 6.1 },
            health: "healthy",
            tags: [],
            lastActive: "Today",
            lastActiveDays: 0,
            connection: "pending",
            loanType: "Fixed",
            loanTerm: "30yr",
          }, ...state.clients],
        }));
        setAddClientOpen(false);
        setToast("Client added");
      }} /> : null}
      {bulkTag ? <Prompt title="Assign tag" onClose={() => setBulkTag(false)} onSubmit={(tag) => { persist((state) => ({ ...state, clients: state.clients.map((item) => selected.includes(item.owner?.id ?? "") ? { ...item, tags: Array.from(new Set([...(item.tags ?? []), tag])) } : item) })); setBulkTag(false); setToast("Tag assigned"); }} /> : null}
      <PortalMobileNav
        accent="#185FA5"
        tab={tab}
        main={["dashboard", "clients", "inquiries", "messages"]}
        items={(Object.keys(titles) as Tab[]).map((id) => ({
          id,
          label: titles[id],
          badge: id === "inquiries" ? unreadInq : undefined,
        }))}
        who={bundle.profile.full_name || "Lender"}
        sub={bundle.profile.company || "Lender Portal"}
        onTab={(id) => { setTab(id as Tab); setThreadOpen(false); }}
        onSignOut={async () => { await signOutEverywhere(); router.push("/login"); }}
      />
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function MessagePane({ thread, reply, setReply, onSend, onBack }: { thread?: MessageThread; reply: string; setReply: (value: string) => void; onSend: () => void; onBack?: () => void }) {
  if (!thread) return <div style={{ padding: 20 }}>Select a conversation</div>;
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {onBack ? <MessagesBackButton onBack={onBack} /> : null}
      <div style={{ padding: 16, borderBottom: ".5px solid rgba(0,0,0,.07)", fontWeight: 600 }}>{thread.name}</div>
      <div className="msg-thread" style={{ flex: 1 }}>
        {thread.messages.map((message, index) => (
          <div key={index} className={`msg-bubble ${message.from === "me" ? "from-lender" : "from-client"}`}>{message.body}<div className="msg-bubble-meta">{message.at}</div></div>
        ))}
      </div>
      <form onSubmit={(event) => { event.preventDefault(); onSend(); }} style={{ padding: 12, display: "flex", gap: 8 }}>
        <input className="login-input" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Type a message..." />
        <button type="submit" className="lender-topbar-btn">Send</button>
      </form>
    </div>
  );
}

function LenderBroadcast({ prefill, broadcasts, onSave }: { prefill: { audience: string; subject: string; body: string } | null; broadcasts: Broadcast[]; onSave: (item: Broadcast) => void }) {
  const [audience, setAudience] = useState(prefill?.audience ?? "All clients");
  const [channels, setChannels] = useState<string[]>(["In-app", "Email"]);
  const [subject, setSubject] = useState(prefill?.subject ?? "Rate update — refinance opportunity available");
  const [body, setBody] = useState(prefill?.body ?? "Hi, rates have recently moved. Reply if you want a refinance review.");
  const [date, setDate] = useState("");

  useEffect(() => {
    if (!prefill) return;
    setAudience(prefill.audience);
    setSubject(prefill.subject);
    setBody(prefill.body);
  }, [prefill]);

  function save(status: Broadcast["status"]) {
    onSave({ id: `lbc-${Date.now()}`, title: subject, subject, body, audience, status, created_at: new Date().toISOString(), recipients: audience === "All clients" ? 15 : 6, channels, scheduledFor: date || null, openRate: status === "sent" ? 0 : null });
  }

  return (
    <div className="lender-tab-view active">
      <div className="broadcast-composer">
        <div style={{ fontWeight: 600, marginBottom: 12 }}>+ New broadcast</div>
        <select className="abp-select" value={audience} onChange={(e) => setAudience(e.target.value)} style={{ marginBottom: 8 }}>
          <option>All clients</option>
          <option>Rate &gt; 6.5%</option>
          <option>High equity</option>
          <option>New buyers</option>
        </select>
        <div style={{ display: "flex", gap: 10, marginBottom: 8 }}>
          {["In-app", "Email", "SMS"].map((channel) => (
            <label key={channel} style={{ fontSize: 13 }}><input type="checkbox" checked={channels.includes(channel)} onChange={() => setChannels((current) => current.includes(channel) ? current.filter((item) => item !== channel) : [...current, channel])} /> {channel}</label>
          ))}
        </div>
        <input className="abp-input" value={subject} onChange={(e) => setSubject(e.target.value)} style={{ marginBottom: 8 }} />
        <textarea className="abp-textarea" value={body} onChange={(e) => setBody(e.target.value)} />
        <input className="abp-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ marginTop: 8 }} />
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button type="button" className="lender-topbar-btn" onClick={() => save("sent")}>Send now</button>
          <button type="button" className="pill-btn" onClick={() => save("scheduled")}>Schedule</button>
          <button type="button" className="pill-btn" onClick={() => save("draft")}>Save draft</button>
        </div>
      </div>
      <div className="lender-card" style={{ overflowX: "auto" }}>
        <table className="client-table">
          <thead><tr><th>Subject</th><th>Recipients</th><th>Status</th><th>Open rate</th></tr></thead>
          <tbody>
            {broadcasts.map((item) => (
              <tr key={item.id}><td>{item.title}</td><td>{item.recipients}</td><td>{item.status}</td><td>{item.openRate != null ? `${item.openRate}%` : "—"}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LenderProfile({ profile, extras, onSave, onPending }: { profile: LenderBundle["profile"]; extras: LenderPortalExtras; onSave: (patch: Partial<LenderBundle["profile"]>) => Promise<void>; onPending: (id: string, approve: boolean) => void }) {
  const [name, setName] = useState(profile.full_name ?? "");
  const [company, setCompany] = useState(profile.company ?? "");
  const [email, setEmail] = useState(profile.email ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [nmls, setNmls] = useState(profile.nmls_number ?? "204817");
  const [areas, setAreas] = useState((profile.service_areas ?? "Salt Lake County, Utah County, Davis County").split(",").map((item) => item.trim()).filter(Boolean));
  const [areaDraft, setAreaDraft] = useState("");
  const [autoAccept, setAutoAccept] = useState(profile.auto_accept ?? true);
  const [notifyEmail, setNotifyEmail] = useState(profile.notification_email ?? profile.email ?? "");
  const [n1, setN1] = useState(profile.notify_inquiries ?? true);
  const [n2, setN2] = useState(profile.notify_rate_drop ?? true);
  const [n3, setN3] = useState(profile.notify_digest ?? false);
  const nmlsOk = /^\d{4,12}$/.test(nmls);

  return (
    <div className="lender-tab-view active">
      <div className="profile-grid">
        <div className="lender-profile-group">
          <div className="lender-profile-title">Account details</div>
          <input className="lender-profile-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
          <input className="lender-profile-input" style={{ marginTop: 8 }} value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company" />
          <input className="lender-profile-input" style={{ marginTop: 8 }} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
          <input className="lender-profile-input" style={{ marginTop: 8 }} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" />
          <input className="lender-profile-input" style={{ marginTop: 8, borderColor: nmlsOk ? undefined : "#993C1D" }} value={nmls} onChange={(e) => setNmls(e.target.value)} placeholder="NMLS #" />
          {!nmlsOk ? <div style={{ fontSize: 12, color: "#993C1D" }}>NMLS must be 4–12 digits.</div> : null}
          <div style={{ marginTop: 10, display: "flex", gap: 6, flexWrap: "wrap" }}>
            {areas.map((area) => <button key={area} type="button" className="filter-chip" onClick={() => setAreas((current) => current.filter((item) => item !== area))}>{area} ×</button>)}
          </div>
          <form onSubmit={(event: FormEvent) => { event.preventDefault(); if (areaDraft.trim()) { setAreas((current) => [...current, areaDraft.trim()]); setAreaDraft(""); } }} style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <input className="lender-profile-input" value={areaDraft} onChange={(e) => setAreaDraft(e.target.value)} placeholder="Add service area" />
            <button type="submit" className="pill-btn">Add</button>
          </form>
        </div>
        <div>
          <div className="lender-profile-group">
            <label style={{ display: "flex", justifyContent: "space-between" }}>Auto-accept connections <input type="checkbox" checked={autoAccept} onChange={(e) => setAutoAccept(e.target.checked)} /></label>
            {!autoAccept ? extras.pending.map((item) => (
              <div key={item.id} className="pending-row">
                <div style={{ flex: 1 }}><div>{item.name}</div><div style={{ fontSize: 11, color: "#8C8478" }}>{item.address}</div></div>
                <button type="button" className="lender-topbar-btn" onClick={() => onPending(item.id, true)}>Approve</button>
                <button type="button" className="pill-btn" onClick={() => onPending(item.id, false)}>Deny</button>
              </div>
            )) : null}
          </div>
          <div className="lender-profile-group">
            <div className="lender-profile-title">Notifications</div>
            <input className="lender-profile-input" value={notifyEmail} onChange={(e) => setNotifyEmail(e.target.value)} />
            <label style={{ display: "flex", justifyContent: "space-between", marginTop: 10 }}>New inquiries <input type="checkbox" checked={n1} onChange={(e) => setN1(e.target.checked)} /></label>
            <label style={{ display: "flex", justifyContent: "space-between", marginTop: 10 }}>Rate-drop opportunities <input type="checkbox" checked={n2} onChange={(e) => setN2(e.target.checked)} /></label>
            <label style={{ display: "flex", justifyContent: "space-between", marginTop: 10 }}>Weekly portfolio digest <input type="checkbox" checked={n3} onChange={(e) => setN3(e.target.checked)} /></label>
          </div>
          <PortalSwitch current="lender" />
        </div>
      </div>
      <button type="button" className="lender-topbar-btn" disabled={!nmlsOk} onClick={() => onSave({ full_name: name, company, email, phone, nmls_number: nmls, service_areas: areas.join(", "), auto_accept: autoAccept, notification_email: notifyEmail, notify_inquiries: n1, notify_rate_drop: n2, notify_digest: n3 })}>Save changes</button>
    </div>
  );
}

function AddClientModal({ onClose, onSave }: { onClose: () => void; onSave: (draft: { name: string; email: string; phone: string; address: string }) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  return (
    <div className="install-modal" onClick={onClose}>
      <form className="install-card" onClick={(event) => event.stopPropagation()} onSubmit={(event) => { event.preventDefault(); onSave({ name, email, phone, address }); }}>
        <h2>Add Client</h2>
        <input className="login-input" style={{ marginTop: 8 }} placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} required />
        <input className="login-input" style={{ marginTop: 8 }} placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="login-input" style={{ marginTop: 8 }} placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <input className="login-input" style={{ marginTop: 8 }} placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
        <button type="submit" className="login-btn">Save client</button>
      </form>
    </div>
  );
}

function Prompt({ title, onClose, onSubmit }: { title: string; onClose: () => void; onSubmit: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <div className="install-modal" onClick={onClose}>
      <form className="install-card" onClick={(event) => event.stopPropagation()} onSubmit={(event) => { event.preventDefault(); if (value.trim()) onSubmit(value.trim()); }}>
        <h2>{title}</h2>
        <input className="login-input" style={{ marginTop: 8 }} value={value} onChange={(e) => setValue(e.target.value)} required />
        <button type="submit" className="login-btn">Save</button>
      </form>
    </div>
  );
}
