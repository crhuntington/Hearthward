"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmModal, PortalSwitch, Toast } from "@/components/portal/shared";
import { signOutEverywhere } from "@/lib/data";
import {
  appendAdminActivity,
  downloadFile,
  loadAdminState,
  mutateAdminState,
  toCsv,
  type AdminCustomer,
  type AdminState,
  type AdminTicket,
  type AdminUser,
} from "@/lib/portal-store";

type Tab = "customers" | "dashboard" | "support" | "referrals" | "billing" | "activity" | "settings" | "users";

export function AdminPortal() {
  const router = useRouter();
  const [state, setState] = useState<AdminState | null>(null);
  const [tab, setTab] = useState<Tab>("customers");
  const [toast, setToast] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [ticketSearch, setTicketSearch] = useState("");
  const [ticketStatus, setTicketStatus] = useState("");
  const [ticketPriority, setTicketPriority] = useState("");
  const [activitySearch, setActivitySearch] = useState("");
  const [activityType, setActivityType] = useState("");
  const [invoiceQuery, setInvoiceQuery] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [reply, setReply] = useState("");

  useEffect(() => {
    setState(loadAdminState());
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const titles: Record<Tab, string> = {
    customers: "Customers",
    dashboard: "Dashboard",
    support: "Support",
    referrals: "Referrals",
    billing: "Billing",
    activity: "Activity Log",
    settings: "Settings",
    users: "Users",
  };

  const customers = useMemo(() => {
    if (!state) return [];
    const q = search.trim().toLowerCase();
    return state.customers.filter((item) => {
      if (q && !`${item.name} ${item.email} ${item.accountId}`.toLowerCase().includes(q)) return false;
      if (roleFilter && item.role !== roleFilter) return false;
      if (statusFilter === "Active" && item.status !== "Active" && item.status !== "Covered") return false;
      if (statusFilter === "Trial" && item.status !== "Trial") return false;
      if (statusFilter === "Suspended" && item.status !== "Suspended") return false;
      return true;
    });
  }, [state, search, roleFilter, statusFilter]);

  if (!state) return <p style={{ padding: 20, color: "#8C8478" }}>Loading admin portal…</p>;

  const customer = state.customers.find((item) => item.id === customerId) ?? null;
  const ticket = state.tickets.find((item) => item.id === ticketId) ?? null;
  const openTickets = state.tickets.filter((item) => item.status !== "Resolved").length;

  function persist(mutator: (current: AdminState) => AdminState) {
    setState(mutateAdminState(mutator));
  }

  function log(action: string, user: string, details: string) {
    setState(appendAdminActivity({ user, action, details, actor: "Alex Rivera (Admin)", category: "Admin Actions" }));
  }

  function updateCustomer(id: string, patch: Partial<AdminCustomer>, action: string) {
    persist((current) => ({
      ...current,
      customers: current.customers.map((item) => item.id === id ? { ...item, ...patch, audit: [{ at: "Just now", actor: "Alex Rivera", action }, ...item.audit] } : item),
    }));
    log(action, state?.customers.find((item) => item.id === id)?.name ?? id, action);
    setToast(action);
  }

  return (
    <div className="admin-portal">
      <aside className="admin-sidebar">
        <div className="admin-sidebar-logo">
          <div className="admin-sidebar-logo-row">
            <div className="admin-sidebar-logo-mark">⛨</div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#fff" }}>Toft</div>
              <div style={{ fontSize: 10, color: "rgba(255,255,255,.4)" }}>Admin Dashboard</div>
            </div>
          </div>
        </div>
        <nav className="admin-nav">
          {(Object.keys(titles) as Tab[]).map((id) => (
            <button key={id} type="button" className={`admin-nav-item ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
              {titles[id]}
              {id === "support" ? <span className="admin-nav-badge">{openTickets}</span> : null}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-footer" style={{ padding: 16, borderTop: ".5px solid rgba(255,255,255,.08)" }}>
          <div style={{ color: "#fff", fontSize: 13 }}>Alex Rivera</div>
          <span className="role-badge-super">Super Admin</span>
          <button type="button" onClick={async () => { await signOutEverywhere(); router.push("/login"); }} style={{ marginTop: 12, width: "100%", background: "rgba(255,255,255,.07)", border: ".5px solid rgba(255,255,255,.1)", borderRadius: 7, padding: 7, fontSize: 12, color: "rgba(255,255,255,.5)" }}>Sign out</button>
        </div>
      </aside>
      <div className="admin-main">
        <div className="admin-topbar">
          <div className="admin-topbar-title">{titles[tab]}</div>
        </div>
        <div className="admin-content">
          {tab === "customers" ? (
            <div className="admin-tab-view active">
              <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
                <input className="login-input" style={{ flex: 1, minWidth: 200 }} placeholder="Search by name, email, account ID..." value={search} onChange={(e) => setSearch(e.target.value)} />
                <select className="client-filter-btn" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                  <option value="">All</option>
                  <option value="homeowner">Homeowner</option>
                  <option value="agent">Agent</option>
                  <option value="lender">Lender</option>
                </select>
                <select className="client-filter-btn" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="">All status</option>
                  <option>Active</option>
                  <option>Trial</option>
                  <option>Suspended</option>
                </select>
              </div>
              <div style={{ fontSize: 12, color: "#8C8478", marginBottom: 10 }}>Showing {customers.length} accounts</div>
              <div className="admin-card" style={{ overflowX: "auto" }}>
                <table className="client-table">
                  <thead><tr><th>Name</th><th>Role</th><th>Plan</th><th>Properties / clients</th><th>Status</th><th></th></tr></thead>
                  <tbody>
                    {customers.map((item) => (
                      <tr key={item.id} onClick={() => setCustomerId(item.id)}>
                        <td><div className="client-name">{item.name}</div><div className="client-addr">{item.email}</div></td>
                        <td><span className={item.role === "agent" ? "type-agent" : item.role === "lender" ? "type-lender" : "type-ho"}>{item.role}</span></td>
                        <td>{item.plan}</td>
                        <td>{item.propertiesOrClients}</td>
                        <td><span className={item.status === "Trial" ? "status-trial" : item.status === "Suspended" ? "status-cancelled" : "status-active"}>{item.status}</span></td>
                        <td><button type="button" className="admin-card-action" onClick={(event) => { event.stopPropagation(); setCustomerId(item.id); }}>View</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === "dashboard" ? (
            <div className="admin-tab-view active">
              <div className="admin-stat-grid">
                <div className="admin-stat-card"><div className="admin-stat-label">Total users</div><div className="admin-stat-val">{state.customers.length}</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">Active homes</div><div className="admin-stat-val">{state.customers.filter((item) => item.role === "homeowner").length}</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">Connected agents / lenders</div><div className="admin-stat-val">{state.customers.filter((item) => item.role !== "homeowner").length}</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">MRR</div><div className="admin-stat-val">$4,820</div></div>
              </div>
              <div className="admin-stat-card" style={{ marginBottom: 16 }}><div className="admin-stat-label">Open tickets</div><div className="admin-stat-val">{openTickets}</div></div>
              <div className="admin-two-col">
                <div className="admin-card">
                  <div className="admin-card-header"><span className="admin-card-title">Role breakdown</span></div>
                  <div style={{ padding: 16 }}>
                    {(["homeowner", "agent", "lender"] as const).map((role) => {
                      const count = state.customers.filter((item) => item.role === role).length;
                      return <div key={role} style={{ marginBottom: 10 }}><div style={{ display: "flex", justifyContent: "space-between" }}><span>{role}</span><span>{count}</span></div><div className="admin-chart-bar"><div className="admin-chart-fill" style={{ background: "#C4694A", width: `${(count / state.customers.length) * 100}%` }} /></div></div>;
                    })}
                  </div>
                </div>
                <div className="admin-card">
                  <div className="admin-card-header"><span className="admin-card-title">Recent platform alerts</span></div>
                  <div style={{ padding: 16, fontSize: 13, lineHeight: 1.8 }}>
                    <div>6 failed payments this month</div>
                    <div>2 trials ending in 7 days</div>
                    <div>{openTickets} support tickets still open</div>
                    {state.settings.maintenanceMode ? <div>Maintenance mode is ON</div> : <div>Platform operating normally</div>}
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {tab === "support" ? (
            <div className="admin-tab-view active">
              <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
                <input className="login-input" style={{ flex: 1 }} placeholder="Search tickets..." value={ticketSearch} onChange={(e) => setTicketSearch(e.target.value)} />
                <select className="client-filter-btn" value={ticketStatus} onChange={(e) => setTicketStatus(e.target.value)}><option value="">All status</option><option>Open</option><option>In progress</option><option>Resolved</option></select>
                <select className="client-filter-btn" value={ticketPriority} onChange={(e) => setTicketPriority(e.target.value)}><option value="">All priority</option><option>Urgent</option><option>Normal</option></select>
              </div>
              <div className="admin-card">
                {state.tickets.filter((item) => {
                  if (ticketSearch && !`${item.subject} ${item.customerName} ${item.ticketId}`.toLowerCase().includes(ticketSearch.toLowerCase())) return false;
                  if (ticketStatus && item.status !== ticketStatus) return false;
                  if (ticketPriority && item.priority !== ticketPriority) return false;
                  return true;
                }).map((item) => (
                  <button key={item.id} type="button" className="ticket-item" onClick={() => setTicketId(item.id)} style={{ width: "100%", border: "none", background: "transparent", textAlign: "left" }}>
                    <div style={{ flex: 1 }}>
                      <div className="client-name">{item.ticketId} · {item.subject}</div>
                      <div className="client-addr">{item.customerName} · {item.status} · {item.priority}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {tab === "referrals" ? (
            <div className="admin-tab-view active">
              <button type="button" className="admin-topbar-btn" style={{ marginBottom: 16 }} onClick={() => setCodeOpen(true)}>Create code</button>
              <div className="admin-card" style={{ overflowX: "auto" }}>
                <table className="client-table">
                  <thead><tr><th>Code</th><th>Owner</th><th>Type</th><th>Conversions</th><th>Attributed</th><th>Status</th><th></th></tr></thead>
                  <tbody>
                    {state.referrals.map((item) => (
                      <tr key={item.id}>
                        <td>{item.code}</td>
                        <td>{item.owner}</td>
                        <td>{item.kind}</td>
                        <td>{item.conversions}</td>
                        <td>{item.attributed}</td>
                        <td>{item.disabled ? "Disabled" : "Active"}</td>
                        <td><button type="button" className="admin-card-action" onClick={() => { persist((current) => ({ ...current, referrals: current.referrals.map((ref) => ref.id === item.id ? { ...ref, disabled: !ref.disabled } : ref) })); log(item.disabled ? "Enabled code" : "Disabled code", item.owner, item.code); }}>{item.disabled ? "Enable" : "Disable"}</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === "billing" ? (
            <div className="admin-tab-view active">
              <div className="admin-stat-grid">
                <div className="admin-stat-card"><div className="admin-stat-label">MRR</div><div className="admin-stat-val">$4,820</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">ARR</div><div className="admin-stat-val">$57,840</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">Failed payments</div><div className="admin-stat-val" style={{ color: "#993C1D" }}>{state.invoices.filter((item) => item.status === "Failed").length}</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">Trial expirations</div><div className="admin-stat-val">{state.customers.filter((item) => item.status === "Trial").length}</div></div>
              </div>
              <input className="login-input" placeholder="Invoice lookup" value={invoiceQuery} onChange={(e) => setInvoiceQuery(e.target.value)} style={{ marginBottom: 12 }} />
              <div className="admin-card" style={{ overflowX: "auto" }}>
                <table className="client-table">
                  <thead><tr><th>Date</th><th>Customer</th><th>Amount</th><th>Status</th><th></th></tr></thead>
                  <tbody>
                    {state.invoices.filter((item) => `${item.customer} ${item.stripeId} ${item.id}`.toLowerCase().includes(invoiceQuery.toLowerCase())).map((item) => (
                      <tr key={item.id}>
                        <td>{item.date}</td>
                        <td>{item.customer}</td>
                        <td>{item.amount}</td>
                        <td>{item.status}</td>
                        <td>
                          <button type="button" className="admin-card-action" onClick={() => { persist((current) => ({ ...current, invoices: current.invoices.map((inv) => inv.id === item.id ? { ...inv, status: "Credited" } : inv) })); log("Credit issued", item.customer, item.amount); setToast("Credit applied"); }}>Credit</button>
                          <button type="button" className="admin-card-action" onClick={() => { persist((current) => ({ ...current, invoices: current.invoices.map((inv) => inv.id === item.id ? { ...inv, status: "Refunded" } : inv) })); log("Refund issued", item.customer, item.amount); setToast("Refund issued"); }}>Refund</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === "activity" ? (
            <div className="admin-tab-view active">
              <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
                <input className="login-input" style={{ flex: 1 }} placeholder="Search activity..." value={activitySearch} onChange={(e) => setActivitySearch(e.target.value)} />
                <select className="client-filter-btn" value={activityType} onChange={(e) => setActivityType(e.target.value)}>
                  <option value="">All event types</option>
                  <option>Admin Actions</option>
                  <option>Logins</option>
                  <option>Support</option>
                  <option>Subscription Changes</option>
                  <option>Account Changes</option>
                </select>
                <button type="button" className="admin-topbar-btn" onClick={() => downloadFile("toft-activity.csv", toCsv(state.activity.map((item) => ({ at: item.at, user: item.user, action: item.action, details: item.details }))), "text/csv")}>Export</button>
              </div>
              <div className="admin-card" style={{ overflowX: "auto" }}>
                <table className="client-table">
                  <thead><tr><th>Timestamp</th><th>User</th><th>Action</th><th>Details</th><th>Performed by</th></tr></thead>
                  <tbody>
                    {state.activity.filter((item) => {
                      if (activityType && item.category !== activityType) return false;
                      if (activitySearch && !`${item.user} ${item.action} ${item.details}`.toLowerCase().includes(activitySearch.toLowerCase())) return false;
                      return true;
                    }).map((item) => (
                      <tr key={item.id}><td>{item.at}</td><td>{item.user}</td><td>{item.action}</td><td>{item.details}</td><td>{item.actor}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === "settings" ? (
            <SettingsForm state={state} onSave={(settings) => { persist((current) => ({ ...current, settings })); log("Settings saved", "Platform", "Admin updated platform settings"); setToast("Settings saved"); }} />
          ) : null}

          {tab === "users" ? (
            <div className="admin-tab-view active">
              <button type="button" className="admin-topbar-btn" style={{ marginBottom: 16 }} onClick={() => setInviteOpen(true)}>+ Invite admin user</button>
              <div className="admin-card" style={{ overflowX: "auto" }}>
                <table className="client-table">
                  <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead>
                  <tbody>
                    {state.users.map((user) => (
                      <tr key={user.id}>
                        <td>{user.name}</td>
                        <td>{user.email}</td>
                        <td>
                          <select className="caf-select" value={user.role} onChange={(e) => { persist((current) => ({ ...current, users: current.users.map((item) => item.id === user.id ? { ...item, role: e.target.value as AdminUser["role"] } : item) })); log("Role changed", user.name, e.target.value); }}>
                            <option>Super Admin</option>
                            <option>Support</option>
                            <option>Billing</option>
                            <option>Read-only</option>
                          </select>
                        </td>
                        <td>{user.status}</td>
                        <td><button type="button" className="admin-card-action" onClick={() => { persist((current) => ({ ...current, users: current.users.map((item) => item.id === user.id ? { ...item, status: "Revoked" } : item) })); log("Access revoked", user.name, user.email); setToast("Access revoked"); }}>Revoke access</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={{ marginTop: 16 }}><PortalSwitch current="admin" /></div>
            </div>
          ) : null}
        </div>
      </div>

      {customer ? (
        <div id="admin-customer-overlay" className="admin-detail-overlay open" onClick={() => setCustomerId(null)}>
          <div className="admin-detail-panel" onClick={(event) => event.stopPropagation()}>
            <div className="adp-header">
              <div>
                <div style={{ color: "#fff", fontSize: 20, fontWeight: 700 }}>{customer.name}</div>
                <div style={{ color: "rgba(255,255,255,.5)", fontSize: 12 }}>{customer.email}</div>
              </div>
              <button type="button" className="adp-close" onClick={() => setCustomerId(null)}>✕</button>
            </div>
            <div style={{ display: "flex", gap: 8, padding: 16, flexWrap: "wrap" }}>
              <button type="button" className="pill-btn" onClick={() => { log("Password reset", customer.name, "Reset password email queued"); setToast("Password reset sent"); }}>Reset password</button>
              <button type="button" className="pill-btn" onClick={() => updateCustomer(customer.id, { status: customer.status === "Suspended" ? "Active" : "Suspended" }, customer.status === "Suspended" ? "Reactivated" : "Suspended")}>{customer.status === "Suspended" ? "Reactivate" : "Suspend"}</button>
              <button type="button" className="pill-btn" onClick={() => setDeleteId(customer.id)}>Delete account</button>
            </div>
            <div className="adp-section">
              <div className="adp-field-label">Change plan</div>
              <select className="adp-select" value={customer.plan} onChange={(e) => updateCustomer(customer.id, { plan: e.target.value }, `Plan changed to ${e.target.value}`)}>
                <option>Covered</option>
                <option>Basic $9.99</option>
                <option>Trial</option>
                <option>Agent Pro $49</option>
                <option>Lender T1 $30</option>
              </select>
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <button type="button" className="pill-btn" onClick={() => updateCustomer(customer.id, { status: "Trial", trialEnds: "+14 days" }, "Trial extended +14 days")}>Extend trial +14 days</button>
                <button type="button" className="pill-btn" onClick={() => updateCustomer(customer.id, { status: "Trial", trialEnds: "+30 days" }, "Trial extended +30 days")}>Extend trial +30 days</button>
              </div>
            </div>
            <div className="adp-section">
              <div className="adp-section-title">Audit log</div>
              {customer.audit.map((item, index) => <div key={index} style={{ fontSize: 12, padding: "6px 0" }}>{item.at} · {item.actor} · {item.action}</div>)}
            </div>
          </div>
        </div>
      ) : null}

      {ticket ? (
        <div id="admin-ticket-overlay" className="admin-detail-overlay open" onClick={() => setTicketId(null)}>
          <div className="admin-detail-panel" onClick={(event) => event.stopPropagation()}>
            <div className="adp-header">
              <div>
                <div style={{ color: "#fff", fontSize: 18, fontWeight: 700 }}>{ticket.subject}</div>
                <div style={{ color: "rgba(255,255,255,.5)", fontSize: 12 }}>{ticket.customerName} · {ticket.customerRole}</div>
              </div>
              <button type="button" className="adp-close" onClick={() => setTicketId(null)}>✕</button>
            </div>
            <div style={{ padding: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
              <select className="adp-select" value={ticket.assignedTo} onChange={(e) => { persist((current) => ({ ...current, tickets: current.tickets.map((item) => item.id === ticket.id ? { ...item, assignedTo: e.target.value } : item) })); log("Ticket assigned", ticket.ticketId, e.target.value); }}>
                <option>Unassigned</option>
                {state.users.map((user) => <option key={user.id}>{user.name}</option>)}
              </select>
              <select className="adp-select" value={ticket.priority} onChange={(e) => persist((current) => ({ ...current, tickets: current.tickets.map((item) => item.id === ticket.id ? { ...item, priority: e.target.value as AdminTicket["priority"] } : item) }))}>
                <option>Urgent</option>
                <option>Normal</option>
              </select>
              <select className="adp-select" value={ticket.status} onChange={(e) => persist((current) => ({ ...current, tickets: current.tickets.map((item) => item.id === ticket.id ? { ...item, status: e.target.value as AdminTicket["status"] } : item) }))}>
                <option>Open</option>
                <option>In progress</option>
                <option>Resolved</option>
              </select>
            </div>
            <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
              {ticket.messages.map((message, index) => (
                <div key={index} className={`msg-bubble-admin ${message.from === "admin" ? "from-admin" : "from-customer"}`}>{message.body}<div style={{ fontSize: 10, opacity: 0.7 }}>{message.author} · {message.at}</div></div>
              ))}
            </div>
            <form onSubmit={(event) => { event.preventDefault(); if (!reply.trim()) return; persist((current) => ({ ...current, tickets: current.tickets.map((item) => item.id === ticket.id ? { ...item, lastReply: "Just now", messages: [...item.messages, { from: "admin", body: reply.trim(), at: "Just now", author: "Alex Rivera" }] } : item) })); log("Support reply", ticket.ticketId, reply.trim()); setReply(""); }} style={{ padding: 16 }}>
              <textarea className="caf-textarea" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Reply" />
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button type="submit" className="admin-topbar-btn">Send reply</button>
                <button type="button" className="pill-btn" onClick={() => { persist((current) => ({ ...current, tickets: current.tickets.map((item) => item.id === ticket.id ? { ...item, status: "Resolved" } : item) })); log("Ticket resolved", ticket.ticketId, ticket.subject); setToast("Ticket resolved"); }}>Resolve ticket</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmModal open={Boolean(deleteId)} title="Delete account?" body="This permanently removes the customer from the admin list." confirmLabel="Delete" onCancel={() => setDeleteId(null)} onConfirm={() => { persist((current) => ({ ...current, customers: current.customers.filter((item) => item.id !== deleteId) })); log("Account deleted", deleteId ?? "", "Customer deleted"); setDeleteId(null); setCustomerId(null); setToast("Account deleted"); }} />
      {inviteOpen ? <InviteAdmin onClose={() => setInviteOpen(false)} onSave={(user) => { persist((current) => ({ ...current, users: [user, ...current.users] })); log("Admin invited", user.name, user.email); setInviteOpen(false); setToast("Admin invited"); }} /> : null}
      {codeOpen ? <CreateCode onClose={() => setCodeOpen(false)} onSave={(code) => { persist((current) => ({ ...current, referrals: [code, ...current.referrals] })); log("Referral code created", code.owner, code.code); setCodeOpen(false); setToast("Code created"); }} /> : null}
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function SettingsForm({ state, onSave }: { state: AdminState; onSave: (settings: AdminState["settings"]) => void }) {
  const [settings, setSettings] = useState(state.settings);
  return (
    <div className="admin-tab-view active" style={{ maxWidth: 640 }}>
      <div className="admin-card" style={{ padding: 20 }}>
        <label style={{ display: "block", marginBottom: 12 }}>Default trial length <input className="login-input" type="number" value={settings.trialDays} onChange={(e) => setSettings({ ...settings, trialDays: Number(e.target.value) })} /></label>
        <label style={{ display: "block", marginBottom: 12 }}>Freddie Mac market rate override <input className="login-input" type="number" step="0.01" value={settings.marketRateOverride ?? ""} onChange={(e) => setSettings({ ...settings, marketRateOverride: e.target.value ? Number(e.target.value) : null })} /></label>
        <label style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>Maintenance mode <input type="checkbox" checked={settings.maintenanceMode} onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })} /></label>
        <label style={{ display: "block", marginBottom: 12 }}>Support email <input className="login-input" value={settings.supportEmail} onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })} /></label>
        {settings.featureFlags.map((flag) => (
          <label key={flag.id} style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
            {flag.label}
            <input type="checkbox" checked={flag.enabled} onChange={(e) => setSettings({ ...settings, featureFlags: settings.featureFlags.map((item) => item.id === flag.id ? { ...item, enabled: e.target.checked } : item) })} />
          </label>
        ))}
        <button type="button" className="admin-topbar-btn" onClick={() => onSave(settings)}>Save settings</button>
      </div>
    </div>
  );
}

function InviteAdmin({ onClose, onSave }: { onClose: () => void; onSave: (user: AdminUser) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AdminUser["role"]>("Support");
  return (
    <div className="install-modal" onClick={onClose}>
      <form className="install-card" onClick={(event) => event.stopPropagation()} onSubmit={(event: FormEvent) => { event.preventDefault(); onSave({ id: `u-${Date.now()}`, name, email, role, status: "Active", lastLogin: "—", created: "Today" }); }}>
        <h2>Invite admin user</h2>
        <input className="login-input" style={{ marginTop: 8 }} placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} required />
        <input className="login-input" style={{ marginTop: 8 }} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <select className="caf-select" style={{ marginTop: 8 }} value={role} onChange={(e) => setRole(e.target.value as AdminUser["role"])}>
          <option>Super Admin</option><option>Support</option><option>Billing</option><option>Read-only</option>
        </select>
        <button type="submit" className="login-btn">Send invite</button>
      </form>
    </div>
  );
}

function CreateCode({ onClose, onSave }: { onClose: () => void; onSave: (code: AdminState["referrals"][number]) => void }) {
  const [code, setCode] = useState("");
  const [owner, setOwner] = useState("");
  const [kind, setKind] = useState<"Agent" | "Lender" | "Household">("Agent");
  return (
    <div className="install-modal" onClick={onClose}>
      <form className="install-card" onClick={(event) => event.stopPropagation()} onSubmit={(event) => { event.preventDefault(); onSave({ id: `ref-${Date.now()}`, code, owner, kind, conversions: 0, attributed: 0, disabled: false }); }}>
        <h2>Create referral code</h2>
        <input className="login-input" style={{ marginTop: 8 }} placeholder="Code" value={code} onChange={(e) => setCode(e.target.value)} required />
        <input className="login-input" style={{ marginTop: 8 }} placeholder="Owner" value={owner} onChange={(e) => setOwner(e.target.value)} required />
        <select className="caf-select" style={{ marginTop: 8 }} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}><option>Agent</option><option>Lender</option><option>Household</option></select>
        <button type="submit" className="login-btn">Create</button>
      </form>
    </div>
  );
}
