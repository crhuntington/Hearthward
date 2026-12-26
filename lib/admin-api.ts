import { isDemoSession } from "@/lib/demo-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { AdminAccountRecord } from "@/lib/admin-setup";
import type { AdminActivity, AdminCustomer, AdminUser } from "@/lib/admin-store";
import { defaultSetupSteps, type AdminCustomerStatus, type AdminRole } from "@/lib/admin-store";

export function canCallAdminApi(): boolean {
  return typeof window !== "undefined" && !isDemoSession() && isSupabaseConfigured();
}

async function adminFetch(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export function mapRecordToCustomer(record: AdminAccountRecord): AdminCustomer {
  const role: AdminRole = record.role;
  const status = (record.status || "Setting Up") as AdminCustomerStatus;
  return {
    id: record.id,
    accountId: record.account_code,
    name: record.name,
    email: record.email,
    phone: record.phone || "—",
    role,
    plan: record.plan,
    status,
    propertiesOrClients: 0,
    referrer: record.referrer,
    joined: record.joined,
    lastActive: record.last_active,
    address: record.address ?? undefined,
    connectedAgent: record.connected_agent ?? "None",
    connectedLender: record.connected_lender ?? "None",
    company: record.company ?? undefined,
    nmls: record.nmls ?? undefined,
    passwordSet: record.password_set,
    twoFactorEnabled: record.two_factor_enabled,
    signedInDevices: record.signed_in_devices,
    setupSteps: record.setup_steps?.length ? record.setup_steps : defaultSetupSteps(role, record.setup_step),
    stalledDays: record.stuck ? record.idle_days : record.idle_days,
    deletedAt: record.deleted_at,
    source: "supabase",
    audit: [],
  };
}

export async function fetchAdminAccounts(includeDeleted = false): Promise<{ accounts: AdminCustomer[]; isSuperAdmin: boolean }> {
  if (!canCallAdminApi()) return { accounts: [], isSuperAdmin: true };
  const data = await adminFetch(`/api/admin/accounts${includeDeleted ? "?include_deleted=1" : ""}`);
  return {
    accounts: ((data.accounts ?? []) as AdminAccountRecord[]).map(mapRecordToCustomer),
    isSuperAdmin: Boolean(data.isSuperAdmin),
  };
}

export async function createAdminAccount(input: { name: string; email: string; role: AdminRole; phone?: string }) {
  return adminFetch("/api/admin/accounts", { method: "POST", body: JSON.stringify(input) });
}

export async function patchAdminAccount(id: string, body: Record<string, unknown>) {
  return adminFetch(`/api/admin/accounts/${id}`, { method: "PATCH", body: JSON.stringify(body) });
}

export async function deleteAdminAccount(id: string) {
  return adminFetch(`/api/admin/accounts/${id}`, { method: "DELETE", body: JSON.stringify({ confirm: "DELETE" }) });
}

export async function runAdminAccountAction(id: string, body: Record<string, unknown>) {
  return adminFetch(`/api/admin/accounts/${id}/actions`, { method: "POST", body: JSON.stringify(body) });
}

export async function fetchAdminTeam(): Promise<{ team: AdminUser[]; isSuperAdmin: boolean }> {
  if (!canCallAdminApi()) return { team: [], isSuperAdmin: true };
  const data = await adminFetch("/api/admin/team");
  const team = ((data.team ?? []) as Array<Record<string, string>>).map((item) => ({
    id: item.id,
    name: item.name,
    email: item.email,
    role: (item.role === "CS Rep" ? "CS Rep" : "Super Admin") as AdminUser["role"],
    status: (item.status === "Suspended" ? "Revoked" : "Active") as AdminUser["status"],
    lastLogin: item.lastLogin,
    created: "—",
  }));
  return { team, isSuperAdmin: Boolean(data.isSuperAdmin) };
}

export async function createAdminTeamUser(input: { name: string; email: string; role: AdminUser["role"] }) {
  return adminFetch("/api/admin/team", { method: "POST", body: JSON.stringify(input) });
}

export async function patchAdminTeamUser(id: string, body: Record<string, unknown>) {
  return adminFetch(`/api/admin/team/${id}`, { method: "PATCH", body: JSON.stringify(body) });
}

export async function fetchAdminAuditLog(): Promise<AdminActivity[]> {
  if (!canCallAdminApi()) return [];
  const data = await adminFetch("/api/admin/audit-log");
  return (data.rows ?? []) as AdminActivity[];
}

export async function changeOwnPassword(input: { currentPassword: string; newPassword: string }) {
  return adminFetch("/api/account/change-password", { method: "POST", body: JSON.stringify(input) });
}

export async function fetchAdminMe(): Promise<{ isSuperAdmin: boolean; name: string }> {
  if (!canCallAdminApi()) return { isSuperAdmin: true, name: "Alex Rivera" };
  const data = await adminFetch("/api/admin/me");
  return { isSuperAdmin: Boolean(data.isSuperAdmin), name: data.profile?.full_name || "Admin" };
}

export async function fetchSalesReps(): Promise<Array<{ id: string; name: string; email: string; status: string; created_at: string }>> {
  if (!canCallAdminApi()) return [];
  const data = await adminFetch("/api/admin/sales-reps");
  return (data.reps ?? []) as Array<{ id: string; name: string; email: string; status: string; created_at: string }>;
}

export async function createSalesRep(input: { name: string; email: string }) {
  return adminFetch("/api/admin/sales-reps", { method: "POST", body: JSON.stringify(input) });
}

export async function patchSalesRep(id: string, patch: Record<string, unknown>) {
  return adminFetch("/api/admin/sales-reps", { method: "PATCH", body: JSON.stringify({ id, ...patch }) });
}
