import type { User } from "@supabase/supabase-js";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { defaultPlanForRole, generateAccountCode, setupLabelsForAdminRole, type AdminAccountRecord } from "@/lib/admin-setup";
import type { AdminRole } from "@/lib/admin-store";
import type { Home, Profile } from "@/lib/types";
import { isValidEmail } from "@/lib/password";
import { isPublicSignupRole } from "@/lib/roles";

export type { AdminAccountRecord };

export function requestOrigin(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  if (configured) return configured;
  return new URL(request.url).origin;
}

export async function writeAuditLog(input: {
  actorId: string;
  actorName: string;
  targetId?: string | null;
  targetName?: string | null;
  action: string;
  detail?: string | null;
}) {
  const service = createServiceSupabase();
  if (!service) return;
  await service.from("audit_log").insert({
    actor_id: input.actorId,
    actor_name: input.actorName,
    target_id: input.targetId ?? null,
    target_name: input.targetName ?? null,
    action: input.action,
    detail: input.detail ?? null,
  });
}

export function actorName(profile: Profile, user: User): string {
  return profile.full_name || user.email || "Admin";
}

export function validateAccountInput(input: { name?: unknown; email?: unknown; role?: unknown; phone?: unknown }) {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const role = input.role;
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  if (!name) return { error: "Enter a name." };
  if (!isValidEmail(email)) return { error: "Enter a valid email." };
  if (!isPublicSignupRole(role)) return { error: "Choose Homeowner, Agent, or Lender." };
  return { name, email, role, phone: phone || null };
}

function daysSince(value: string | null | undefined): number {
  if (!value) return 0;
  const then = new Date(value).getTime();
  if (!Number.isFinite(then)) return 0;
  return Math.max(0, Math.floor((Date.now() - then) / 86_400_000));
}

function formatJoined(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatLastActive(value: string | null | undefined): string {
  if (!value) return "Never";
  const days = daysSince(value);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

export function computeSetupStep(input: {
  profile: Profile;
  authUser: User | null;
  home: Home | null;
  inviteCount: number;
}): number {
  const { profile, authUser, home, inviteCount } = input;
  let step = 1;
  if (authUser?.email_confirmed_at) step = 2;
  const passwordCreated = Boolean(
    (profile.setup_step ?? 0) >= 3 ||
      authUser?.last_sign_in_at ||
      (authUser?.email_confirmed_at && profile.must_change_password === false && (profile.setup_step ?? 0) >= 2),
  );
  if (step >= 2 && passwordCreated) step = 3;
  if (profile.role === "homeowner") {
    if (step >= 3 && home) step = 4;
    if (step >= 4 && (home?.agent_id || home?.lender_connected || home?.agent_connected)) step = 5;
  } else if (profile.role === "agent") {
    if (step >= 3 && (profile.company || profile.license_number || profile.onboarding_completed)) step = 4;
    if (step >= 4 && inviteCount > 0) step = 5;
  } else if (profile.role === "lender") {
    if (step >= 3 && (profile.nmls_number || (profile.company && profile.onboarding_completed))) step = 4;
    if (step >= 4 && (home?.lender_connected || inviteCount > 0)) step = 5;
  }
  if (typeof profile.setup_step === "number" && profile.setup_step > step) {
    step = Math.min(5, profile.setup_step);
  }
  if (profile.onboarding_completed && step < 5 && profile.role !== "homeowner") {
    step = Math.max(step, 4);
  }
  return Math.max(0, Math.min(5, step));
}

export function mapAccount(input: {
  profile: Profile;
  authUser: User | null;
  home: Home | null;
  inviteCount: number;
  agentName: string | null;
}): AdminAccountRecord | null {
  const { profile } = input;
  if (profile.role === "admin") return null;
  const role: AdminRole = profile.role === "agent" || profile.role === "lender" ? profile.role : "homeowner";
  const setup = computeSetupStep(input);
  const labels = setupLabelsForAdminRole(role);
  const idle = daysSince(profile.setup_updated_at || profile.created_at);
  const status = profile.status || (profile.onboarding_completed ? "Active" : "Setting Up");
  const prefix = role === "agent" ? "AGT" : role === "lender" ? "LND" : "HO";
  const fallbackCode = `HW-${prefix}-${profile.id.replace(/-/g, "").slice(-5).toUpperCase()}`;
  const address = input.home ? [input.home.address, input.home.city, input.home.state].filter(Boolean).join(", ") : null;
  return {
    id: profile.id,
    account_code: profile.account_code || fallbackCode,
    name: profile.full_name || profile.email || "New account",
    email: profile.email || "",
    phone: profile.phone,
    role,
    plan: profile.plan || defaultPlanForRole(role),
    status,
    setup_step: setup,
    setup_steps: labels.map((label, index) => ({ label, done: index < setup })),
    idle_days: idle,
    stuck: status === "Setting Up" && idle >= 3,
    joined: formatJoined(profile.created_at),
    last_active: formatLastActive(input.authUser?.last_sign_in_at),
    referrer: profile.referrer || "Unattributed",
    deleted_at: profile.deleted_at ?? null,
    must_change_password: Boolean(profile.must_change_password),
    two_factor_enabled: Boolean(profile.two_factor_enabled),
    password_set: setup >= 3,
    email_verified: Boolean(input.authUser?.email_confirmed_at),
    signed_in_devices: input.authUser?.last_sign_in_at ? 1 : 0,
    connected_agent: input.agentName,
    connected_lender: input.home?.lender_name ?? null,
    address,
    company: profile.company,
    nmls: profile.nmls_number ?? null,
  };
}

export async function nextAccountCode(role: AdminRole): Promise<string> {
  const service = createServiceSupabase();
  if (!service) return generateAccountCode(role, []);
  const { data } = await service.from("profiles").select("account_code").not("account_code", "is", null);
  const codes = (data ?? []).map((row) => String(row.account_code || "")).filter(Boolean);
  return generateAccountCode(role, codes);
}

export async function signOutUserEverywhere(userId: string) {
  const service = createServiceSupabase();
  if (!service) return;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) {
    try {
      await fetch(`${url}/auth/v1/admin/users/${userId}/logout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          apikey: key,
        },
      });
    } catch {
      // Session revoke is best-effort; password/ban updates still proceed.
    }
  }
  try {
    await service.auth.admin.updateUserById(userId, { ban_duration: "none" });
  } catch {
    // Ignore if the user is not banned.
  }
}

export async function banUser(userId: string) {
  const service = createServiceSupabase();
  if (!service) throw new Error("Admin service is not configured.");
  const { error } = await service.auth.admin.updateUserById(userId, { ban_duration: "876000h" });
  if (error) throw error;
}

export async function unbanUser(userId: string) {
  const service = createServiceSupabase();
  if (!service) throw new Error("Admin service is not configured.");
  const { error } = await service.auth.admin.updateUserById(userId, { ban_duration: "none" });
  if (error) throw error;
}

export async function loadAuthUser(userId: string): Promise<User | null> {
  const service = createServiceSupabase();
  if (!service) return null;
  const { data } = await service.auth.admin.getUserById(userId);
  return data.user ?? null;
}
