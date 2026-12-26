"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CustomerDrawer } from "@/components/admin/CustomerDrawer";
import { TicketPanel } from "@/components/admin/TicketPanel";
import { Avatar, ModalShell, NavIcon, StatusPill, TypePill, activityTagClass, avatarColor } from "@/components/admin/admin-ui";
import { PortalMobileNav } from "@/components/portal/MobileNav";
import { PortalSwitch, Toast } from "@/components/portal/shared";
import {
  canCallAdminApi,
  changeOwnPassword,
  createAdminAccount,
  createAdminTeamUser,
  deleteAdminAccount,
  fetchAdminAccounts,
  fetchAdminAuditLog,
  fetchAdminMe,
  fetchAdminTeam,
  patchAdminAccount,
  patchAdminTeamUser,
  runAdminAccountAction,
} from "@/lib/admin-api";
import { generateTempPassword } from "@/lib/admin-setup";
import {
  PLAN_OPTIONS,
  downloadFile,
  loadAdminState,
  mutateAdminState,
  nextAccountId,
  nextTicketId,
  toCsv,
  defaultSetupSteps,
  completedSetupCount,
  type AdminCustomer,
  type AdminRole,
  type AdminSalesRep,
  type AdminSettings,
  type AdminState,
  type AdminTicket,
  type AdminUser,
} from "@/lib/admin-store";
import { signOutEverywhere } from "@/lib/data";
import { isDemoSession } from "@/lib/demo-store";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";

type Tab = "customers" | "dashboard" | "support" | "referrals" | "billing" | "activity" | "settings" | "users";
type AccountView = "all" | "setup" | "stuck" | "attention";

function isInactive30(lastActive: string) {
  if (lastActive === "Never") return true;
  const match = lastActive.match(/^(\d+)\s+days ago$/);
  return Boolean(match && Number(match[1]) >= 30);
}
const TAB_TITLES: Record<Tab, string> = {
  customers: "Accounts",
  dashboard: "Dashboard",
  support: "Support",
  referrals: "Referrals",
  billing: "Billing",
  activity: "Activity Log",
  settings: "Settings",
  users: "Users",
};
const TAB_CTA: Record<Tab, string> = {
  customers: "+ Add Account",
  dashboard: "View Report",
  support: "+ New Ticket",
  referrals: "Download Report",
  billing: "Export Transactions",
  activity: "Export Log",
  settings: "Save All",
  users: "+ Add user",
};

function isStuck(item: AdminCustomer) {
  return item.status === "Setting Up" && (item.stalledDays ?? 0) >= 3;
}

export function AdminPortal() {
  const router = useRouter();
  const [state, setState] = useState<AdminState | null>(null);
  const [tab, setTab] = useState<Tab>("customers");
  const [toast, setToast] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All Types");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [accountView, setAccountView] = useState<AccountView>("all");
  const [showDeleted, setShowDeleted] = useState(false);
  const [deletedAccounts, setDeletedAccounts] = useState<AdminCustomer[]>([]);
  const [inactiveOnly, setInactiveOnly] = useState(false);
  const [trialEndingOnly, setTrialEndingOnly] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(true);
  const [adminName, setAdminName] = useState("Alex Rivera");
  const [billingSearch, setBillingSearch] = useState("");
  const [pwCurrent, setPwCurrent] = useState("");
  const [pwNext, setPwNext] = useState("");
  const [pwConfirm, setPwConfirm] = useState("");
  const [pwError, setPwError] = useState("");
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [ticketSearch, setTicketSearch] = useState("");
  const [ticketStatus, setTicketStatus] = useState("All Status");
  const [ticketType, setTicketType] = useState("All Types");
  const [activitySearch, setActivitySearch] = useState("");
  const [activityType, setActivityType] = useState("All Categories");
  const [addCustomerOpen, setAddCustomerOpen] = useState(false);
  const [addTicketOpen, setAddTicketOpen] = useState(false);
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [editUser, setEditUser] = useState<AdminUser | null>(null);
  const [repModal, setRepModal] = useState<AdminSalesRep | "new" | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<AdminSettings | null>(null);

  useEffect(() => {
    const local = loadAdminState();
    setState(local);
    setSettingsDraft(local.settings);
    if (!canCallAdminApi()) return;
    void Promise.all([fetchAdminAccounts(), fetchAdminTeam(), fetchAdminAuditLog(), fetchAdminMe()])
      .then(([accounts, team, audit, me]) => {
        setIsSuperAdmin(me.isSuperAdmin);
        setAdminName(me.name);
        setState((current) => {
          if (!current) return current;
          return {
            ...current,
            customers: accounts.accounts,
            users: team.team.length ? team.team : current.users,
            activity: audit.length ? audit : current.activity,
          };
        });
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const customers = useMemo(() => {
    if (!state) return [];
    const source = showDeleted ? deletedAccounts : state.customers.filter((item) => !item.deletedAt);
    const q = search.trim().toLowerCase();
    return source.filter((item) => {
      if (q && !`${item.name} ${item.email} ${item.accountId}`.toLowerCase().includes(q)) return false;
      if ((roleFilter === "Homeowner" || roleFilter === "Homeowners") && item.role !== "homeowner") return false;
      if ((roleFilter === "Agent" || roleFilter === "Agents") && item.role !== "agent") return false;
      if ((roleFilter === "Lender" || roleFilter === "Lenders") && item.role !== "lender") return false;
      if (statusFilter !== "All Status" && statusFilter !== "All Statuses" && item.status !== statusFilter) return false;
      if (!showDeleted && accountView === "setup" && item.status !== "Setting Up") return false;
      if (!showDeleted && accountView === "stuck" && !isStuck(item)) return false;
      if (!showDeleted && accountView === "attention" && item.status !== "Past Due" && item.status !== "Suspended") return false;
      if (inactiveOnly && !isInactive30(item.lastActive)) return false;
      if (trialEndingOnly && !(item.status === "Trial" && (item.trialDaysLeft ?? 99) <= 7)) return false;
      return true;
    });
  }, [state, search, roleFilter, statusFilter, inactiveOnly, trialEndingOnly, accountView, showDeleted, deletedAccounts]);

  if (!state || !settingsDraft) return <p style={{ padding: 20, color: "#8C8478" }}>Loading admin portal…</p>;

  const customer = [...state.customers, ...deletedAccounts].find((item) => item.id === customerId) ?? null;
  const ticket = state.tickets.find((item) => item.id === ticketId) ?? null;
  const openTickets = state.tickets.filter((item) => item.status !== "Resolved").length;

  function persist(mutator: (current: AdminState) => AdminState) {
    setState(mutateAdminState(mutator));
  }

  function log(action: string, user: string, details: string, category = "Admin Actions") {
    persist((current) => ({
      ...current,
      activity: [{ id: `act-${Date.now()}`, at: "Just now", user, action, details, actor: `${adminName} (Admin)`, category }, ...current.activity],
    }));
  }

  function patchCustomer(id: string, patch: Partial<AdminCustomer>, actions: string[]) {
    persist((current) => ({
      ...current,
      customers: current.customers.map((item) => item.id === id ? {
        ...item,
        ...patch,
        audit: [...actions.map((action) => ({ at: "Just now", actor: adminName, action })), ...item.audit],
      } : item),
      activity: [
        ...actions.map((action) => ({
          id: `act-${Date.now()}-${action}`,
          at: "Just now",
          user: current.customers.find((item) => item.id === id)?.name ?? id,
          action,
          details: action,
          actor: `${adminName} (Admin)`,
          category: "Admin Actions",
        })),
        ...current.activity,
      ],
    }));
  }

  function exportCustomers() {
    downloadFile("toft-customers.csv", toCsv(customers.map((item) => ({
      accountId: item.accountId,
      name: item.name,
      email: item.email,
      type: item.role,
      plan: item.plan,
      status: item.status,
      referrer: item.referrer,
      joined: item.joined,
      lastActive: item.lastActive,
    }))), "text/csv");
    setToast("Accounts CSV downloaded");
  }

  function exportReferrals() {
    downloadFile("toft-referrals.csv", toCsv(state!.salesReps.map((item) => ({
      salesRep: item.name,
      homeowners: item.homeowners,
      agents: item.agents,
      lenders: item.lenders,
      total: item.total,
      mrr: item.mrr,
    }))), "text/csv");
    setToast("Referral report downloaded");
  }

  function exportBilling() {
    downloadFile("toft-transactions.csv", toCsv(state!.invoices.map((item) => ({
      date: item.date,
      customer: item.customer,
      type: item.type,
      plan: item.plan,
      amount: item.amount,
      status: item.status,
      stripeId: item.stripeId,
    }))), "text/csv");
    setToast("Transactions exported");
  }

  function exportActivity() {
    downloadFile("toft-activity.csv", toCsv(state!.activity.map((item) => ({
      at: item.at,
      user: item.user,
      action: item.action,
      details: item.details,
      actor: item.actor,
      category: item.category,
    }))), "text/csv");
    setToast("Activity log exported");
  }

  function saveSettings() {
    persist((current) => ({ ...current, settings: settingsDraft! }));
    log("Settings saved", "Platform", "Admin updated platform settings");
    setToast("Settings saved");
  }

  function jumpToCustomers(status: string, extras?: { inactive?: boolean; trials?: boolean }) {
    setTab("customers");
    setStatusFilter(status === "All Statuses" ? "All Status" : status);
    setInactiveOnly(Boolean(extras?.inactive));
    setTrialEndingOnly(Boolean(extras?.trials));
    setRoleFilter("All Types");
    setSearch("");
    setAccountView("all");
    setShowDeleted(false);
  }

  async function restoreAccount(item: AdminCustomer) {
    try {
      if (canCallAdminApi()) {
        await patchAdminAccount(item.id, { action: "restore" });
        const live = await fetchAdminAccounts();
        const deleted = await fetchAdminAccounts(true);
        setDeletedAccounts(deleted.accounts);
        setState((current) => current ? { ...current, customers: live.accounts } : current);
      } else {
        persist((current) => ({
          ...current,
          customers: current.customers.map((row) => row.id === item.id ? { ...row, deletedAt: null, status: "Active" } : row),
        }));
        setDeletedAccounts((current) => current.filter((row) => row.id !== item.id));
      }
      log("Account restored", item.name, item.accountId);
      setToast("Account restored");
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Unable to restore account");
    }
  }

  async function saveMyPassword() {
    setPwError("");
    if (!pwCurrent) { setPwError("Enter your current password."); return; }
    if (pwNext.length < MIN_PASSWORD_LENGTH) { setPwError("Use at least 12 characters."); return; }
    if (pwNext === pwCurrent) { setPwError("Choose a different password."); return; }
    if (pwNext !== pwConfirm) { setPwError("Passwords don't match."); return; }
    try {
      if (canCallAdminApi()) await changeOwnPassword({ currentPassword: pwCurrent, newPassword: pwNext });
      else if (!isDemoSession()) { setPwError("Sign in with a real account to change your password."); return; }
      log("Password changed", adminName, "Changed own password");
      setPwCurrent(""); setPwNext(""); setPwConfirm("");
      setToast("Password updated. Other devices signed out.");
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "Unable to update password.");
    }
  }

  async function resetTeamPassword(user: AdminUser) {
    try {
      if (canCallAdminApi()) await patchAdminTeamUser(user.id, { action: "reset_password" });
      log("Password reset", user.name, `Reset link sent to ${user.email}`);
      setToast(`Reset link sent to ${user.email}`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Unable to send reset link");
    }
  }

  async function toggleTeamSuspend(user: AdminUser) {
    const suspend = user.status !== "Revoked";
    try {
      if (canCallAdminApi()) await patchAdminTeamUser(user.id, { action: suspend ? "suspend" : "reactivate" });
      persist((current) => ({ ...current, users: current.users.map((item) => item.id === user.id ? { ...item, status: suspend ? "Revoked" : "Active" } : item) }));
      log(suspend ? "Admin suspended" : "Admin reactivated", user.name, user.email);
      setToast(suspend ? "User suspended" : "User reactivated");
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Unable to update user");
    }
  }

  function onPrimaryAction() {
    if (tab === "customers") setAddCustomerOpen(true);
    if (tab === "dashboard") {
      downloadFile("toft-dashboard-report.csv", toCsv([
        { metric: "MRR", value: "$4,820" },
        { metric: "Total accounts", value: "847" },
        { metric: "Active trials", value: "43" },
        { metric: "Churn this month", value: "8" },
      ]), "text/csv");
      setToast("Dashboard report downloaded");
    }
    if (tab === "support") setAddTicketOpen(true);
    if (tab === "referrals") exportReferrals();
    if (tab === "billing") exportBilling();
    if (tab === "activity") exportActivity();
    if (tab === "settings") saveSettings();
    if (tab === "users") setAddUserOpen(true);
  }

  const tickets = state.tickets.filter((item) => {
    if (ticketSearch && !`${item.subject} ${item.customerName} ${item.ticketId}`.toLowerCase().includes(ticketSearch.toLowerCase())) return false;
    if (ticketStatus !== "All Status" && item.status !== ticketStatus) return false;
    if (ticketType === "Homeowner" && item.customerRole !== "homeowner") return false;
    if (ticketType === "Agent" && item.customerRole !== "agent") return false;
    if (ticketType === "Lender" && item.customerRole !== "lender") return false;
    return true;
  });

  const activity = state.activity.filter((item) => {
    if (activityType !== "All Categories" && item.category !== activityType) return false;
    if (activitySearch && !`${item.user} ${item.action} ${item.details} ${item.actor}`.toLowerCase().includes(activitySearch.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="admin-portal m-portal" style={{ ["--m-accent" as string]: "#B4552F" }}>
      <aside className="admin-sidebar">
        <div className="admin-sidebar-logo">
          <div className="admin-sidebar-logo-row">
            <div className="admin-sidebar-logo-mark">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5"><path d="M12 3l8 4.5v5c0 3.5-3.1 6.8-8 8.5-4.9-1.7-8-5-8-8.5v-5l8-4.5z" /></svg>
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#fff" }}>Toft</div>
              <div style={{ fontSize: 10, color: "rgba(255,255,255,.4)", marginTop: 2 }}>Admin Dashboard</div>
            </div>
          </div>
        </div>
        <nav className="admin-nav">
          {(Object.keys(TAB_TITLES) as Tab[]).map((id) => (
            <button key={id} type="button" className={`admin-nav-item ${tab === id ? "active" : ""}`} onClick={() => { setTab(id); if (id === "customers") { setInactiveOnly(false); setTrialEndingOnly(false); } }}>
              <NavIcon tab={id} />
              {TAB_TITLES[id]}
              {id === "support" ? <span className="admin-nav-badge">{openTickets}</span> : null}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-footer">
          <div className="admin-sidebar-user">
            <div className="admin-ar-badge">AR</div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 500, color: "#fff" }}>{adminName}</div>
              <span className={isSuperAdmin ? "role-badge-super" : "role-badge-cs"}>{isSuperAdmin ? "Super Admin" : "CS Rep"}</span>
            </div>
          </div>
          <div className="admin-switch-portal">
            <PortalSwitch current="admin" />
          </div>
          <button type="button" className="admin-signout" onClick={async () => { await signOutEverywhere(); router.push("/login"); }}>Sign out</button>
        </div>
      </aside>

      <div className="admin-main">
        <div className="admin-topbar">
          <div className="admin-topbar-title">{TAB_TITLES[tab]}</div>
          <div className="admin-topbar-actions">
            <div className="admin-notif-wrap">
              <button type="button" className="agent-topbar-notif" aria-label="Notifications" onClick={() => setNotifOpen((open) => !open)}>
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#3D4B5C" strokeWidth="2"><path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3H4a4 4 0 0 0 2-3v-3a7 7 0 0 1 4-6M9 17v1a3 3 0 0 0 6 0v-1" /></svg>
                <div className="agent-topbar-notif-dot" />
              </button>
              {notifOpen ? (
                <div className="admin-notif-pop">
                  <div className="admin-card-title" style={{ marginBottom: 8 }}>Recent alerts</div>
                  {state.notifications.map((item) => (
                    <div key={item.id} className="admin-notif-item">
                      <div style={{ fontWeight: 600, color: "#22303E" }}>{item.title}</div>
                      <div style={{ color: "#8C8478" }}>{item.detail}</div>
                      <div style={{ color: "#8C8478", fontSize: 11 }}>{item.at}</div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
            <button type="button" className="admin-topbar-btn" onClick={onPrimaryAction}>{TAB_CTA[tab]}</button>
          </div>
        </div>

        <div className="admin-content">
          {tab === "customers" ? (
            <div className="admin-tab-view active" id="admin-tab-customers">
              <div className="aa-stats">
                {([
                  ["all", "All accounts", state.customers.filter((item) => !item.deletedAt).length],
                  ["setup", "Setting up", state.customers.filter((item) => !item.deletedAt && item.status === "Setting Up").length],
                  ["stuck", "Stuck 3+ days", state.customers.filter((item) => !item.deletedAt && isStuck(item)).length],
                  ["attention", "Past due or suspended", state.customers.filter((item) => !item.deletedAt && (item.status === "Past Due" || item.status === "Suspended")).length],
                ] as const).map(([id, label, count]) => (
                  <button key={id} type="button" className={`aa-stat ${accountView === id && !showDeleted ? "on" : ""}`} aria-pressed={accountView === id && !showDeleted} onClick={() => { setAccountView(id); setShowDeleted(false); }}>
                    <span>{label}</span>
                    <b>{count}</b>
                  </button>
                ))}
              </div>
              <div className="admin-filter-row">
                <input className="aa-filter admin-search" aria-label="Search accounts" placeholder="Search by name, email, account ID..." value={search} onChange={(event) => setSearch(event.target.value)} />
                <select className="aa-filter admin-select" aria-label="Account type" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
                  <option>All Types</option>
                  <option>Homeowner</option>
                  <option>Agent</option>
                  <option>Lender</option>
                </select>
                <select className="aa-filter admin-select" aria-label="Account status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setInactiveOnly(false); setTrialEndingOnly(false); }}>
                  <option>All Status</option>
                  <option>Setting Up</option>
                  <option>Active</option>
                  <option>Covered</option>
                  <option>Trial</option>
                  <option>Past Due</option>
                  <option>Suspended</option>
                  <option>Cancelled</option>
                </select>
                <button type="button" className="admin-dark-btn" onClick={exportCustomers}>↓ Download CSV</button>
                <button type="button" className={`aa-btn ${showDeleted ? "pri" : ""}`} onClick={() => {
                  const next = !showDeleted;
                  setShowDeleted(next);
                  if (next && canCallAdminApi()) {
                    void fetchAdminAccounts(true).then((result) => setDeletedAccounts(result.accounts)).catch(() => setDeletedAccounts([]));
                  } else if (next) {
                    setDeletedAccounts(state.customers.filter((item) => item.deletedAt));
                  }
                }}>Deleted (30-day restore)</button>
              </div>
              <div className="admin-count" id="aa-count">
                Showing {customers.length} of {showDeleted ? deletedAccounts.length : state.customers.filter((item) => !item.deletedAt).length} accounts
              </div>
              <div className="admin-card">
                <table className="client-table">
                  <thead>
                    <tr>
                      <th>Account</th>
                      <th>Type</th>
                      <th>Plan</th>
                      <th>Status</th>
                      <th>Setup</th>
                      <th>Last Active</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody id="aa-rows">
                    {customers.length ? customers.map((item) => {
                      const done = completedSetupCount(item);
                      const next = done < 5 ? item.setupSteps[done]?.label : "";
                      return (
                        <tr key={item.id} onClick={() => setCustomerId(item.id)}>
                          <td className="m-title" data-label="Account">
                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                              <Avatar name={item.name} color={avatarColor(item.name)} size={32} />
                              <div>
                                <div className="client-name">{item.name}</div>
                                <div className="aa-sub">{item.email} · {item.accountId}</div>
                              </div>
                            </div>
                          </td>
                          <td className="m-type" data-label="Type"><TypePill role={item.role} /></td>
                          <td className="aa-hide" data-label="Plan" style={{ fontSize: 12, color: "#22303E" }}>{item.plan}</td>
                          <td data-label="Status"><StatusPill status={item.status} /></td>
                          <td className="aa-setup" data-label="Setup">
                            <div className={`aa-bar ${done === 5 ? "done" : ""}`}><i style={{ width: `${done * 20}%` }} /></div>
                            <div className={`aa-sub ${isStuck(item) ? "aa-stuck" : ""}`}>{done === 5 ? "Complete" : `${done} of 5 · ${isStuck(item) ? `Stuck ${item.stalledDays} days` : `Next: ${next}`}`}</div>
                          </td>
                          <td className="aa-hide" data-label="Last Active" style={{ fontSize: 12, color: "#6F685E" }}>{item.lastActive}</td>
                          <td className="m-act aa-hide">
                            {showDeleted ? (
                              <button type="button" className="aa-btn warn" onClick={(event) => { event.stopPropagation(); void restoreAccount(item); }}>Restore</button>
                            ) : (
                              <button type="button" className="admin-card-action" onClick={(event) => { event.stopPropagation(); setCustomerId(item.id); }}>View</button>
                            )}
                          </td>
                        </tr>
                      );
                    }) : (
                      <tr><td colSpan={7} style={{ textAlign: "center", padding: 36, color: "#6F685E", fontSize: 13 }}>No accounts match.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === "dashboard" ? (
            <div className="admin-tab-view active">
              <div className="admin-stat-grid">
                <div className="admin-stat-card"><div className="admin-stat-label">MRR</div><div className="admin-stat-val">$4,820</div><div className="admin-stat-sub up">+12% vs last month</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">Total accounts</div><div className="admin-stat-val">847</div><div className="admin-stat-sub">HO: 712 • AGT: 98 • LND: 37</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">Active trials</div><div className="admin-stat-val">43</div><div className="admin-stat-sub">14-day: 31 • 30-day: 12</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">Churn this month</div><div className="admin-stat-val" style={{ color: "#993C1D" }}>8</div><div className="admin-stat-sub warn">-1.1% churn rate</div></div>
              </div>
              <div className="admin-three-col">
                <div className="admin-stat-card"><div className="admin-stat-label">Trial conversion</div><div className="admin-stat-val">68%</div><div className="admin-stat-sub up">Industry avg: 60%</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">New signups (month)</div><div className="admin-stat-val">34</div><div className="admin-stat-sub">HO: 22 • AGT: 9 • LND: 3</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">Support tickets open</div><div className="admin-stat-val">12</div><div className="admin-stat-sub warn">Avg response: 4.2hrs</div></div>
              </div>
              <div className="admin-two-col">
                <div className="admin-card">
                  <div className="admin-card-header"><span className="admin-card-title">MRR — last 6 months</span></div>
                  <div className="admin-mrr-chart">
                    {[
                      { month: "Dec", value: "$2.4k", height: 50 },
                      { month: "Jan", value: "$2.9k", height: 60 },
                      { month: "Feb", value: "$3.2k", height: 67 },
                      { month: "Mar", value: "$3.8k", height: 79 },
                      { month: "Apr", value: "$4.3k", height: 90 },
                      { month: "May", value: "$4.8k", height: 100, current: true },
                    ].map((bar) => (
                      <div key={bar.month} className="admin-mrr-col">
                        <div className="admin-mrr-bar" style={{ height: bar.height, background: bar.current ? "#22303E" : "#C4694A" }} />
                        <span className="admin-mrr-month">{bar.month}</span>
                        <span className="admin-mrr-value" style={{ fontWeight: bar.current ? 700 : 600 }}>{bar.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div className="admin-card">
                    <div className="admin-card-header"><span className="admin-card-title">Accounts by type</span></div>
                    <div style={{ padding: "16px 20px" }}>
                      <TypeBar label="Homeowners" count="712 (84%)" width="84%" color="#C4694A" />
                      <TypeBar label="Agents" count="98 (12%)" width="12%" color="#3D4B5C" />
                      <TypeBar label="Lenders" count="37 (4%)" width="4%" color="#185FA5" last />
                    </div>
                  </div>
                  <div className="admin-card">
                    <div className="admin-card-header"><span className="admin-card-title">At-risk accounts</span></div>
                    <div className="admin-risk-list">
                      <div><span>Past due payments</span><strong style={{ color: "#993C1D" }}>31</strong></div>
                      <button type="button" className="admin-card-action" onClick={() => jumpToCustomers("Past Due")}>View these accounts ›</button>
                      <div><span>Inactive 30+ days</span><strong style={{ color: "#854F0B" }}>47</strong></div>
                      <button type="button" className="admin-card-action" onClick={() => jumpToCustomers("All Statuses", { inactive: true })}>View these accounts ›</button>
                      <div><span>Trials ending in 7 days</span><strong style={{ color: "#185FA5" }}>14</strong></div>
                      <button type="button" className="admin-card-action" onClick={() => jumpToCustomers("Trial", { trials: true })}>View these accounts ›</button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {tab === "support" ? (
            <div className="admin-tab-view active">
              <div className="admin-filter-row">
                <input className="admin-search" placeholder="Search tickets..." value={ticketSearch} onChange={(event) => setTicketSearch(event.target.value)} />
                <select className="admin-select" value={ticketStatus} onChange={(event) => setTicketStatus(event.target.value)}>
                  <option>All Status</option>
                  <option>Open</option>
                  <option>In Progress</option>
                  <option>Resolved</option>
                </select>
                <select className="admin-select" value={ticketType} onChange={(event) => setTicketType(event.target.value)}>
                  <option>All Types</option>
                  <option>Homeowner</option>
                  <option>Agent</option>
                  <option>Lender</option>
                </select>
              </div>
              <div className="admin-card" style={{ overflowX: "auto" }}>
                <table className="client-table">
                  <thead><tr><th>Ticket ID</th><th>Customer</th><th>Subject</th><th>Status</th><th>Priority</th><th>Assigned To</th><th>Created</th><th>Last Reply</th><th></th></tr></thead>
                  <tbody>
                    {tickets.map((item) => (
                      <tr key={item.id} onClick={() => setTicketId(item.id)}>
                        <td style={{ fontSize: 12, fontWeight: 600, color: "#8C8478" }}>{item.ticketId}</td>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <Avatar name={item.customerName} size={28} color={avatarColor(item.customerName)} />
                            <div>
                              <div className="client-name">{item.customerName}</div>
                              <TypePill role={item.customerRole} />
                            </div>
                          </div>
                        </td>
                        <td style={{ fontSize: 13, color: "#22303E", maxWidth: 200 }}>{item.subject}</td>
                        <td><StatusPill status={item.status} /></td>
                        <td><span className={item.priority === "High" ? "priority-high" : item.priority === "Low" ? "priority-low" : "priority-normal"}>{item.priority}</span></td>
                        <td style={{ fontSize: 12, color: item.assignedTo === "Unassigned" ? "#8C8478" : "#22303E" }}>{item.assignedTo}</td>
                        <td style={{ fontSize: 12, color: "#8C8478" }}>{item.created}</td>
                        <td style={{ fontSize: 12, color: "#8C8478" }}>{item.lastReply}</td>
                        <td><button type="button" className="admin-card-action" onClick={(event) => { event.stopPropagation(); setTicketId(item.id); }}>View</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === "referrals" ? (
            <div className="admin-tab-view active">
              <div className="admin-stat-grid">
                <div className="admin-stat-card"><div className="admin-stat-label">Total referrals (month)</div><div className="admin-stat-val">18</div><div className="admin-stat-sub up">+6 vs last month</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">Top referrer</div><div className="admin-stat-val" style={{ fontSize: 18 }}>Jake Mills</div><div className="admin-stat-sub">8 referrals this month</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">Referred MRR</div><div className="admin-stat-val">$1,240</div><div className="admin-stat-sub up">26% of total MRR</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">Conversion rate</div><div className="admin-stat-val">53%</div><div className="admin-stat-sub">Referred vs total signups</div></div>
              </div>
              <div className="admin-card" style={{ overflowX: "auto" }}>
                <div className="admin-card-header"><span className="admin-card-title">Referrals by sales rep</span><button type="button" className="admin-card-action" onClick={exportReferrals}>↓ Download CSV</button></div>
                <table className="client-table">
                  <thead><tr><th>Sales Rep</th><th>Homeowners</th><th>Agents</th><th>Lenders</th><th>Total</th><th>MRR Generated</th></tr></thead>
                  <tbody>
                    {state.salesReps.map((item) => (
                      <tr key={item.id} style={item.name === "Unattributed" ? { background: "#FAFAF8" } : undefined}>
                        <td className={item.name === "Unattributed" ? undefined : "client-name"} style={item.name === "Unattributed" ? { color: "#8C8478" } : undefined}>{item.name}</td>
                        <td>{item.homeowners}</td>
                        <td>{item.agents}</td>
                        <td>{item.lenders}</td>
                        <td style={{ fontWeight: 700 }}>{item.total}</td>
                        <td style={{ fontWeight: 600, color: item.name === "Unattributed" ? "#8C8478" : "#3B6D11" }}>{item.mrr}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="admin-card" style={{ overflowX: "auto" }}>
                <div className="admin-card-header"><span className="admin-card-title">Manage sales reps</span><button type="button" className="admin-card-action" onClick={() => setRepModal("new")}>+ Add rep</button></div>
                <table className="client-table">
                  <thead><tr><th>Name</th><th>Email</th><th>Added</th><th>Total Referrals</th><th></th></tr></thead>
                  <tbody>
                    {state.salesReps.filter((item) => item.name !== "Unattributed").map((item) => (
                      <tr key={item.id}>
                        <td className="client-name">{item.name}</td>
                        <td style={{ fontSize: 12, color: "#8C8478" }}>{item.email}</td>
                        <td style={{ fontSize: 12, color: "#8C8478" }}>{item.added}</td>
                        <td style={{ fontWeight: 600 }}>{item.totalReferrals}</td>
                        <td><button type="button" className="admin-card-action" onClick={() => setRepModal(item)}>Edit</button></td>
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
                <div className="admin-stat-card"><div className="admin-stat-label">MRR</div><div className="admin-stat-val">$4,820</div><div className="admin-stat-sub up">+12% vs last month</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">ARR</div><div className="admin-stat-val">$57,840</div><div className="admin-stat-sub">Annualized</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">Failed payments</div><div className="admin-stat-val" style={{ color: "#993C1D" }}>6</div><div className="admin-stat-sub warn">This month — needs attention</div></div>
                <div className="admin-stat-card"><div className="admin-stat-label">All-time revenue</div><div className="admin-stat-val">$48,320</div><div className="admin-stat-sub">Since launch</div></div>
              </div>
              <div className="admin-card" style={{ overflowX: "auto" }}>
                <div className="admin-card-header"><span className="admin-card-title">Recent transactions</span><button type="button" className="admin-card-action" onClick={exportBilling}>↓ Export</button></div>
                <table className="client-table">
                  <thead><tr><th>Date</th><th>Customer</th><th>Type</th><th>Plan</th><th>Amount</th><th>Status</th><th>Stripe ID</th><th></th></tr></thead>
                  <tbody>
                    {state.invoices.filter((item) => !billingSearch || item.customer.toLowerCase().includes(billingSearch.toLowerCase())).map((item) => (
                      <tr key={item.id}>
                        <td style={{ fontSize: 12, color: "#8C8478" }}>{item.date}</td>
                        <td className="client-name">{item.customer}</td>
                        <td><span className={item.type === "Agent" ? "type-agent" : item.type === "Lender" ? "type-lender" : "type-ho"}>{item.type}</span></td>
                        <td style={{ fontSize: 12 }}>{item.plan}</td>
                        <td style={{ fontWeight: 600, color: item.status === "Failed" ? "#993C1D" : "#22303E" }}>{item.amount}</td>
                        <td><StatusPill status={item.status} /></td>
                        <td style={{ fontSize: 11, color: "#8C8478" }}>{item.stripeId}</td>
                        <td>
                          {item.status === "Failed" ? (
                            <button type="button" className="admin-card-action" onClick={() => {
                              persist((current) => ({ ...current, invoices: current.invoices.map((inv) => inv.id === item.id ? { ...inv, status: "Paid" } : inv) }));
                              log("Payment retried", item.customer, item.amount, "Subscription Changes");
                              setToast("Payment retry succeeded");
                            }}>Retry</button>
                          ) : (
                            <button type="button" className="admin-card-action" onClick={() => setToast(`Opening Stripe ${item.stripeId}`)}>View in Stripe</button>
                          )}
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
              <div className="admin-filter-row">
                <input className="admin-search" placeholder="Search activity..." value={activitySearch} onChange={(event) => setActivitySearch(event.target.value)} />
                <select className="admin-select" value={activityType} onChange={(event) => setActivityType(event.target.value)}>
                  <option>All Categories</option>
                  <option>Account Changes</option>
                  <option>Subscription Changes</option>
                  <option>Admin Actions</option>
                  <option>Logins</option>
                  <option>Support</option>
                </select>
                <button type="button" className="admin-dark-btn" onClick={exportActivity}>↓ Export CSV</button>
              </div>
              <div className="admin-card" style={{ overflowX: "auto" }}>
                <table className="client-table">
                  <thead><tr><th>Timestamp</th><th>User</th><th>Action</th><th>Details</th><th>Performed By</th></tr></thead>
                  <tbody>
                    {activity.map((item) => (
                      <tr key={item.id}>
                        <td style={{ fontSize: 12, color: "#8C8478", whiteSpace: "nowrap" }}>{item.at}</td>
                        <td className="client-name">{item.user}</td>
                        <td><span className={activityTagClass(item.action)}>{item.action}</span></td>
                        <td style={{ fontSize: 12, color: "#3D4B5C" }}>{item.details}</td>
                        <td style={{ fontSize: 12, color: item.actor.includes("Admin") ? "#C4694A" : "#8C8478", fontWeight: item.actor.includes("Admin") ? 500 : 400 }}>{item.actor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === "settings" ? (
            <div className="admin-tab-view active" style={{ maxWidth: 640 }}>
              <div className="admin-card">
                <div className="admin-card-header"><span className="admin-card-title">Platform controls</span></div>
                <div style={{ padding: 20 }}>
                  <label className="admin-settings-label">Default trial period (days)<input className="admin-settings-input" type="number" value={settingsDraft.trialDays} onChange={(event) => setSettingsDraft({ ...settingsDraft, trialDays: Number(event.target.value) })} /></label>
                  <label className="admin-settings-label">Grace period after payment failure (days)<input className="admin-settings-input" type="number" value={settingsDraft.graceDays} onChange={(event) => setSettingsDraft({ ...settingsDraft, graceDays: Number(event.target.value) })} /></label>
                  <label className="admin-settings-label">Auto-approve pending connections after (days)<input className="admin-settings-input" type="number" value={settingsDraft.autoApproveDays} onChange={(event) => setSettingsDraft({ ...settingsDraft, autoApproveDays: Number(event.target.value) })} /></label>
                  <button type="button" className="admin-topbar-btn" onClick={saveSettings}>Save settings</button>
                </div>
              </div>
              <div className="admin-card">
                <div className="admin-card-header"><span className="admin-card-title">Plan pricing</span><a href="https://dashboard.stripe.com" target="_blank" rel="noreferrer" style={{ fontSize: 12, color: "#185FA5", fontWeight: 500, textDecoration: "none" }}>Manage in Stripe →</a></div>
                <div style={{ padding: 20 }}>
                  <table className="client-table">
                    <thead><tr><th>Plan</th><th>Price</th><th>Billing</th></tr></thead>
                    <tbody>
                      {[
                        ["Homeowner Basic", "$9.99/mo"],
                        ["Agent Starter", "$49/mo"],
                        ["Agent Professional", "$79/mo"],
                        ["Lender Tier 1", "$30/mo"],
                        ["Lender Tier 2", "$40/mo"],
                        ["Lender Tier 3", "$50/mo"],
                      ].map(([plan, price]) => (
                        <tr key={plan}><td className="client-name">{plan}</td><td style={{ fontWeight: 600 }}>{price}</td><td style={{ fontSize: 12, color: "#8C8478" }}>Monthly</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="admin-card">
                <div className="admin-card-header"><span className="admin-card-title">Change my password</span></div>
                <div style={{ padding: 20 }}>
                  <label className="admin-settings-label">Current password<input className="admin-settings-input" type="password" autoComplete="current-password" value={pwCurrent} onChange={(event) => setPwCurrent(event.target.value)} /></label>
                  <label className="admin-settings-label">New password (12+ characters)<input className="admin-settings-input" type="password" autoComplete="new-password" value={pwNext} onChange={(event) => setPwNext(event.target.value)} /></label>
                  <label className="admin-settings-label">Confirm new password<input className="admin-settings-input" type="password" autoComplete="new-password" value={pwConfirm} onChange={(event) => setPwConfirm(event.target.value)} /></label>
                  {pwError ? <div className="aa-err" role="alert">{pwError}</div> : null}
                  <button type="button" className="admin-topbar-btn" onClick={() => void saveMyPassword()}>Update password</button>
                </div>
              </div>
              <div className="admin-card">
                <div className="admin-card-header"><span className="admin-card-title">Admin account</span></div>
                <div style={{ padding: 20 }}>
                  <label className="admin-settings-label">Email<input className="adp-input" type="email" value={settingsDraft.adminEmail} onChange={(event) => setSettingsDraft({ ...settingsDraft, adminEmail: event.target.value })} /></label>
                  <div className="admin-settings-label">
                    Two-factor authentication
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6 }}>
                      <label className="hw-toggle">
                        <input type="checkbox" checked={settingsDraft.twoFactorEnabled} onChange={(event) => setSettingsDraft({ ...settingsDraft, twoFactorEnabled: event.target.checked })} />
                        <span className="hw-toggle-slider" />
                      </label>
                      <span style={{ fontSize: 13, color: settingsDraft.twoFactorEnabled ? "#3B6D11" : "#8C8478", fontWeight: 500 }}>{settingsDraft.twoFactorEnabled ? "Enabled" : "Disabled"}</span>
                    </div>
                  </div>
                  <button type="button" className="admin-topbar-btn" onClick={saveSettings}>Save changes</button>
                </div>
              </div>
            </div>
          ) : null}

          {tab === "users" ? (
            <div className="admin-tab-view active">
              <div className="admin-card" style={{ overflowX: "auto" }}>
                <div className="admin-card-header"><span className="admin-card-title">Admin team</span><button type="button" className="admin-card-action" onClick={() => setAddUserOpen(true)}>+ Add user</button></div>
                <table className="client-table">
                  <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last Login</th><th></th></tr></thead>
                  <tbody id="aa-team">
                    {state.users.map((user) => (
                      <tr key={user.id}>
                        <td className="m-title" data-label="Name">
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <Avatar name={user.name} color={avatarColor(user.name)} />
                            <div className="client-name">{user.name}</div>
                          </div>
                        </td>
                        <td data-label="Email" style={{ fontSize: 12, color: "#8C8478" }}>{user.email}</td>
                        <td data-label="Role"><span className={user.role === "Super Admin" ? "role-badge-super" : "role-badge-cs"}>{user.role}</span></td>
                        <td data-label="Status"><StatusPill status={user.status === "Revoked" ? "Suspended" : user.status} /></td>
                        <td data-label="Last Login" style={{ fontSize: 12, color: "#8C8478" }}>{user.lastLogin}</td>
                        <td className="m-act">
                          <div className="aa-btns">
                            <button type="button" className="aa-btn" onClick={() => setEditUser(user)}>Edit</button>
                            <button type="button" className="aa-btn" onClick={() => void resetTeamPassword(user)}>Reset password</button>
                            {user.name === adminName ? null : (
                              <button type="button" className="aa-btn warn" onClick={() => void toggleTeamSuspend(user)}>{user.status === "Revoked" ? "Reactivate" : "Suspend"}</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="admin-card">
                <div className="admin-card-header"><span className="admin-card-title">Permissions reference</span></div>
                <div className="admin-perms">
                  <div>
                    <div style={{ marginBottom: 10 }}><span className="role-badge-super">Super Admin</span></div>
                    <div className="admin-perm-list">
                      ✓ Full access to all 8 tabs<br />
                      ✓ Delete customer accounts<br />
                      ✓ Issue refunds<br />
                      ✓ Access billing & financials<br />
                      ✓ Change settings<br />
                      ✓ Manage admin users<br />
                      ✓ Full audit log access
                    </div>
                  </div>
                  <div>
                    <div style={{ marginBottom: 10 }}><span className="role-badge-cs">CS Rep</span></div>
                    <div className="admin-perm-list">
                      ✓ View all customer records<br />
                      ✓ Reply to support messages<br />
                      ✓ Modify accounts & subscriptions<br />
                      ✓ Reset passwords<br />
                      ✓ View referrals<br />
                      ✗ No billing access<br />
                      ✗ No delete or refund access
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {customer ? (
        <CustomerDrawer
          customer={customer}
          tickets={state.tickets}
          history={state.activity.filter((item) => item.user === customer.name || item.details.includes(customer.accountId)).map((item) => ({ at: item.at, actor: item.actor, action: item.action }))}
          isSuperAdmin={isSuperAdmin}
          onClose={() => setCustomerId(null)}
          onSave={(patch, changes) => {
            if (!changes.length) {
              setToast("No changes to save");
              return;
            }
            void (async () => {
              try {
                if (canCallAdminApi()) {
                  await patchAdminAccount(customer.id, { name: patch.name, email: patch.email, phone: patch.phone, plan: patch.plan, status: patch.status, referrer: patch.referrer });
                  const live = await fetchAdminAccounts();
                  setState((current) => current ? { ...current, customers: live.accounts } : current);
                } else {
                  patchCustomer(customer.id, patch, changes);
                }
                setToast("Changes saved");
              } catch (err) {
                setToast(err instanceof Error ? err.message : "Unable to save changes");
              }
            })();
          }}
          onAction={async (action, patch, extra) => {
            try {
              if (canCallAdminApi()) {
                if (action === "Invite resent") await runAdminAccountAction(customer.id, { action: "resend_invite" });
                else if (action === "Password reset link sent") await runAdminAccountAction(customer.id, { action: "send_reset_link" });
                else if (action === "Temporary password") {
                  const result = await runAdminAccountAction(customer.id, { action: "set_temp_password", reason: extra?.reason });
                  const live = await fetchAdminAccounts();
                  setState((current) => current ? { ...current, customers: live.accounts } : current);
                  setToast("Temporary password set");
                  return result.temporaryPassword as string;
                } else if (action === "Signed out all devices") await runAdminAccountAction(customer.id, { action: "sign_out_all" });
                else if (action === "2FA reset") await runAdminAccountAction(customer.id, { action: "reset_2fa", verification_method: extra?.verification_method });
                else if (action === "Account suspended") await patchAdminAccount(customer.id, { action: "suspend" });
                else if (action === "Account reactivated") await patchAdminAccount(customer.id, { action: "reactivate" });
                const live = await fetchAdminAccounts();
                const audit = await fetchAdminAuditLog();
                setState((current) => current ? { ...current, customers: live.accounts, activity: audit.length ? audit : current.activity } : current);
              } else {
                if (action === "Temporary password") {
                  const generated = generateTempPassword();
                  patchCustomer(customer.id, { ...(patch ?? {}), passwordSet: true, signedInDevices: 0 }, [`Temporary password set. Reason: ${extra?.reason ?? ""}`]);
                  setToast("Temporary password set");
                  return generated;
                }
                patchCustomer(customer.id, patch ?? {}, [extra?.reason ? `${action}. Reason: ${extra.reason}` : extra?.verification_method ? `${action}. Verified by: ${extra.verification_method}` : action]);
              }
              setToast(action);
            } catch (err) {
              setToast(err instanceof Error ? err.message : "Unable to complete that action");
            }
          }}
          onOpenTicket={(id) => { setCustomerId(null); setTab("support"); setTicketId(id); }}
          onViewBilling={() => { setCustomerId(null); setTab("billing"); setBillingSearch(customer.name); }}
          onRestore={() => void restoreAccount(customer)}
          onDelete={() => {
            void (async () => {
              try {
                if (canCallAdminApi()) {
                  await deleteAdminAccount(customer.id);
                  const live = await fetchAdminAccounts();
                  setState((current) => current ? { ...current, customers: live.accounts } : current);
                } else {
                  persist((current) => ({ ...current, customers: current.customers.map((item) => item.id === customer.id ? { ...item, deletedAt: new Date().toISOString(), status: "Cancelled" } : item) }));
                }
                log("Account deleted", customer.name, "Account deleted, restorable for 30 days");
                setCustomerId(null);
                setToast("Account deleted");
              } catch (err) {
                setToast(err instanceof Error ? err.message : "Unable to delete account");
              }
            })();
          }}
        />
      ) : null}

      {ticket ? (
        <TicketPanel
          ticket={ticket}
          users={state.users}
          onClose={() => setTicketId(null)}
          onAssign={(name) => {
            persist((current) => ({ ...current, tickets: current.tickets.map((item) => item.id === ticket.id ? { ...item, assignedTo: name } : item) }));
            log("Ticket assigned", ticket.ticketId, name, "Support");
            setToast(`Assigned to ${name}`);
          }}
          onPriority={(priority) => {
            persist((current) => ({ ...current, tickets: current.tickets.map((item) => item.id === ticket.id ? { ...item, priority } : item) }));
            log("Priority changed", ticket.ticketId, priority, "Support");
          }}
          onReply={(body, resolve) => {
            persist((current) => ({
              ...current,
              tickets: current.tickets.map((item) => item.id === ticket.id ? {
                ...item,
                lastReply: "Just now",
                status: resolve ? "Resolved" : item.status === "Open" ? "In Progress" : item.status,
                messages: [...item.messages, { from: "admin", body, at: "Just now", author: "Alex Rivera" }],
              } : item),
            }));
            log(resolve ? "Support reply and resolved" : "Support reply", ticket.ticketId, body, "Support");
            setToast(resolve ? "Reply sent and resolved" : "Reply sent");
          }}
          onResolve={() => {
            persist((current) => ({ ...current, tickets: current.tickets.map((item) => item.id === ticket.id ? { ...item, status: "Resolved" } : item) }));
            log("Ticket resolved", ticket.ticketId, ticket.subject, "Support");
            setToast("Ticket resolved");
          }}
          onSaveNotes={(notes) => {
            persist((current) => ({ ...current, tickets: current.tickets.map((item) => item.id === ticket.id ? { ...item, notes } : item) }));
            log("Internal notes saved", ticket.ticketId, notes, "Support");
            setToast("Internal notes saved");
          }}
        />
      ) : null}

      {addCustomerOpen ? (
        <AddCustomerModal
          onClose={() => setAddCustomerOpen(false)}
          onSave={(draft) => {
            void (async () => {
              try {
                if (canCallAdminApi()) {
                  await createAdminAccount({ name: draft.name, email: draft.email, role: draft.role, phone: draft.phone });
                  const live = await fetchAdminAccounts();
                  const audit = await fetchAdminAuditLog();
                  setState((current) => current ? { ...current, customers: live.accounts, activity: audit.length ? audit : current.activity } : current);
                } else {
                  const created: AdminCustomer = {
                    id: `cust-${Date.now()}`,
                    accountId: nextAccountId(draft.role, state.customers),
                    name: draft.name,
                    email: draft.email,
                    phone: draft.phone,
                    role: draft.role,
                    plan: draft.plan,
                    status: "Setting Up",
                    propertiesOrClients: 0,
                    referrer: draft.referrer,
                    joined: "Just now",
                    lastActive: "Never",
                    connectedAgent: draft.role === "homeowner" ? "Rylar Masco" : "None",
                    connectedLender: "None",
                    passwordSet: false,
                    twoFactorEnabled: false,
                    signedInDevices: 0,
                    setupSteps: defaultSetupSteps(draft.role, 1),
                    stalledDays: 0,
                    source: "seed",
                    audit: [{ at: "Just now", actor: adminName, action: "Account created" }],
                  };
                  persist((current) => ({ ...current, customers: [created, ...current.customers] }));
                  log("Account created", created.name, `${created.accountId} invite sent`, "Account Changes");
                }
                setAddCustomerOpen(false);
                setToast(`Invite sent to ${draft.email}`);
              } catch (err) {
                setToast(err instanceof Error ? err.message : "Unable to add account");
              }
            })();
          }}
        />
      ) : null}

      {addTicketOpen ? (
        <AddTicketModal
          customers={state.customers}
          onClose={() => setAddTicketOpen(false)}
          onSave={(draft) => {
            const owner = state.customers.find((item) => item.id === draft.customerId);
            if (!owner) return;
            const created: AdminTicket = {
              id: `t-${Date.now()}`,
              ticketId: nextTicketId(state.tickets),
              customerId: owner.id,
              customerName: owner.name,
              customerRole: owner.role,
              subject: draft.subject,
              status: "Open",
              priority: draft.priority,
              assignedTo: "Unassigned",
              created: "Just now",
              lastReply: "—",
              notes: "",
              messages: [{ from: "admin", body: draft.subject, at: "Just now", author: "Alex Rivera" }],
            };
            persist((current) => ({ ...current, tickets: [created, ...current.tickets] }));
            log("Ticket created", created.ticketId, created.subject, "Support");
            setAddTicketOpen(false);
            setTicketId(created.id);
            setToast("Ticket created");
          }}
        />
      ) : null}

      {addUserOpen || editUser ? (
        <UserModal
          user={editUser}
          onClose={() => { setAddUserOpen(false); setEditUser(null); }}
          onSave={(draft) => {
            void (async () => {
              try {
                if (canCallAdminApi()) {
                  if (editUser) await patchAdminTeamUser(editUser.id, draft);
                  else await createAdminTeamUser(draft);
                  const team = await fetchAdminTeam();
                  setState((current) => current ? { ...current, users: team.team.length ? team.team : current.users } : current);
                } else if (editUser) {
                  persist((current) => ({ ...current, users: current.users.map((item) => item.id === editUser.id ? { ...item, ...draft } : item) }));
                } else {
                  persist((current) => ({ ...current, users: [{ id: `u-${Date.now()}`, ...draft, status: "Active", lastLogin: "—", created: "Today" }, ...current.users] }));
                }
                log(editUser ? "Admin edited" : "Admin added", draft.name, draft.email);
                setToast(editUser ? "User updated" : `Invite sent to ${draft.email}`);
                setAddUserOpen(false);
                setEditUser(null);
              } catch (err) {
                setToast(err instanceof Error ? err.message : "Unable to save user");
              }
            })();
          }}
        />
      ) : null}

      {repModal ? (
        <RepModal
          rep={repModal === "new" ? null : repModal}
          onClose={() => setRepModal(null)}
          onSave={(draft) => {
            if (repModal !== "new") {
              persist((current) => ({ ...current, salesReps: current.salesReps.map((item) => item.id === repModal.id ? { ...item, ...draft } : item) }));
              setToast("Sales rep updated");
            } else {
              persist((current) => ({
                ...current,
                salesReps: [{ id: `rep-${Date.now()}`, ...draft, homeowners: 0, agents: 0, lenders: 0, total: 0, totalReferrals: 0, mrr: "$0/mo" }, ...current.salesReps.filter((item) => item.name !== "Unattributed"), current.salesReps.find((item) => item.name === "Unattributed")!].filter(Boolean),
              }));
              setToast("Sales rep added");
            }
            log(repModal === "new" ? "Sales rep added" : "Sales rep updated", draft.name, draft.email);
            setRepModal(null);
          }}
        />
      ) : null}

      <PortalMobileNav
        accent="#B4552F"
        tab={tab}
        main={["customers", "dashboard", "support", "users"]}
        items={(Object.keys(TAB_TITLES) as Tab[]).map((id) => ({ id, label: TAB_TITLES[id], badge: id === "support" ? openTickets : undefined }))}
        who={adminName}
        sub={isSuperAdmin ? "Super Admin" : "CS Rep"}
        onTab={(id) => setTab(id as Tab)}
        onSignOut={async () => { await signOutEverywhere(); router.push("/login"); }}
      />
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function TypeBar({ label, count, width, color, last }: { label: string; count: string; width: string; color: string; last?: boolean }) {
  return (
    <div style={{ marginBottom: last ? 0 : 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
        <span style={{ fontSize: 13, color: "#22303E" }}>{label}</span>
        <span style={{ fontSize: 13, fontWeight: 600, color: "#22303E" }}>{count}</span>
      </div>
      <div className="admin-chart-bar"><div className="admin-chart-fill" style={{ background: color, width }} /></div>
    </div>
  );
}

function AddCustomerModal({ onClose, onSave }: { onClose: () => void; onSave: (draft: { name: string; email: string; phone: string; role: AdminRole; plan: string; referrer: string }) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<AdminRole>("homeowner");
  const [plan, setPlan] = useState(PLAN_OPTIONS.homeowner[0]);
  return (
    <ModalShell title="Add account" onClose={onClose}>
      <p style={{ fontSize: 13, color: "#3D4B5C", marginBottom: 12 }}>They&apos;ll get an email invite to verify their address and create a password.</p>
      <form onSubmit={(event: FormEvent) => { event.preventDefault(); onSave({ name, email, phone, role, plan, referrer: "Unattributed" }); }}>
        <select className="adp-select" style={{ marginBottom: 8 }} value={role} onChange={(event) => { const next = event.target.value as AdminRole; setRole(next); setPlan(PLAN_OPTIONS[next][0]); }}>
          <option value="homeowner">Homeowner</option>
          <option value="agent">Agent</option>
          <option value="lender">Lender</option>
        </select>
        <input className="adp-input" style={{ marginBottom: 8 }} placeholder="Full name" value={name} onChange={(event) => setName(event.target.value)} required />
        <input className="adp-input" style={{ marginBottom: 8 }} type="email" placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <input className="adp-input" style={{ marginBottom: 12 }} placeholder="Phone (optional)" value={phone} onChange={(event) => setPhone(event.target.value)} />
        <button type="submit" className="admin-topbar-btn" style={{ width: "100%" }}>Send invite</button>
      </form>
    </ModalShell>
  );
}

function AddTicketModal({ customers, onClose, onSave }: { customers: AdminCustomer[]; onClose: () => void; onSave: (draft: { customerId: string; subject: string; priority: AdminTicket["priority"] }) => void }) {
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? "");
  const [subject, setSubject] = useState("");
  const [priority, setPriority] = useState<AdminTicket["priority"]>("Normal");
  return (
    <ModalShell title="New ticket" onClose={onClose}>
      <form onSubmit={(event: FormEvent) => { event.preventDefault(); onSave({ customerId, subject, priority }); }}>
        <select className="adp-select" style={{ marginBottom: 8 }} value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
          {customers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <input className="adp-input" style={{ marginBottom: 8 }} placeholder="Subject" value={subject} onChange={(event) => setSubject(event.target.value)} required />
        <select className="adp-select" style={{ marginBottom: 12 }} value={priority} onChange={(event) => setPriority(event.target.value as AdminTicket["priority"])}>
          <option>High</option>
          <option>Normal</option>
          <option>Low</option>
        </select>
        <button type="submit" className="admin-topbar-btn" style={{ width: "100%" }}>Create ticket</button>
      </form>
    </ModalShell>
  );
}

function UserModal({ user, onClose, onSave }: { user: AdminUser | null; onClose: () => void; onSave: (draft: { name: string; email: string; role: AdminUser["role"] }) => void }) {
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [role, setRole] = useState<AdminUser["role"]>(user?.role ?? "CS Rep");
  return (
    <ModalShell title={user ? "Edit user" : "Add user"} onClose={onClose}>
      <form onSubmit={(event: FormEvent) => { event.preventDefault(); onSave({ name, email, role }); }}>
        <input className="adp-input" style={{ marginBottom: 8 }} placeholder="Name" value={name} onChange={(event) => setName(event.target.value)} required />
        <input className="adp-input" style={{ marginBottom: 8 }} type="email" placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <select className="adp-select" style={{ marginBottom: 12 }} value={role} onChange={(event) => setRole(event.target.value as AdminUser["role"])}>
          <option>Super Admin</option>
          <option>CS Rep</option>
        </select>
        <button type="submit" className="admin-topbar-btn" style={{ width: "100%" }}>{user ? "Save user" : "Add user"}</button>
      </form>
    </ModalShell>
  );
}

function RepModal({ rep, onClose, onSave }: { rep: AdminSalesRep | null; onClose: () => void; onSave: (draft: { name: string; email: string; added: string }) => void }) {
  const [name, setName] = useState(rep?.name ?? "");
  const [email, setEmail] = useState(rep?.email ?? "");
  return (
    <ModalShell title={rep ? "Edit sales rep" : "Add sales rep"} onClose={onClose}>
      <form onSubmit={(event: FormEvent) => { event.preventDefault(); onSave({ name, email, added: rep?.added ?? "Today" }); }}>
        <input className="adp-input" style={{ marginBottom: 8 }} placeholder="Name" value={name} onChange={(event) => setName(event.target.value)} required />
        <input className="adp-input" style={{ marginBottom: 12 }} type="email" placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <button type="submit" className="admin-topbar-btn" style={{ width: "100%" }}>{rep ? "Save rep" : "Add rep"}</button>
      </form>
    </ModalShell>
  );
}
