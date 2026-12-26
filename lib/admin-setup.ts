import type { AdminRole } from "@/lib/admin-store";

export type AdminAccountRecord = {
  id: string;
  account_code: string;
  name: string;
  email: string;
  phone: string | null;
  role: AdminRole;
  plan: string;
  status: string;
  setup_step: number;
  setup_steps: { label: string; done: boolean }[];
  idle_days: number;
  stuck: boolean;
  joined: string;
  last_active: string;
  referrer: string;
  deleted_at: string | null;
  must_change_password: boolean;
  two_factor_enabled: boolean;
  password_set: boolean;
  email_verified: boolean;
  signed_in_devices: number;
  connected_agent: string | null;
  connected_lender: string | null;
  address: string | null;
  company: string | null;
  nmls: string | null;
};

export const AA_STEPS: Record<"Homeowner" | "Agent" | "Lender", readonly string[]> = {
  Homeowner: ["Invite sent", "Email verified", "Password created", "Home added", "Agent or lender connected"],
  Agent: ["Invite sent", "Email verified", "Password created", "Profile completed", "First client invited"],
  Lender: ["Invite sent", "Email verified", "Password created", "Profile and NMLS added", "First client linked"],
};

export function setupLabelsForAdminRole(role: AdminRole): readonly string[] {
  if (role === "agent") return AA_STEPS.Agent;
  if (role === "lender") return AA_STEPS.Lender;
  return AA_STEPS.Homeowner;
}

export function defaultPlanForRole(role: AdminRole): string {
  if (role === "agent") return "Agent Essentials";
  if (role === "lender") return "Lender T1";
  return "Homeowner Basic";
}

export function accountCodePrefix(role: AdminRole): string {
  if (role === "agent") return "HW-AGT-";
  if (role === "lender") return "HW-LND-";
  return "HW-HO-";
}

export function generateAccountCode(role: AdminRole, existing: string[]): string {
  const prefix = accountCodePrefix(role);
  const nums = existing
    .filter((code) => code.startsWith(prefix))
    .map((code) => Number(code.slice(prefix.length)))
    .filter((value) => Number.isFinite(value));
  const next = (nums.length ? Math.max(...nums) : role === "homeowner" ? 518 : role === "agent" ? 5230 : 9021) + 1;
  const width = role === "homeowner" ? 5 : 4;
  return `${prefix}${String(next).padStart(width, "0")}`;
}

export function generateTempPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let value = "Tf";
  for (const byte of bytes) value += alphabet[byte % alphabet.length];
  return `${value}9!`;
}

export function csvSafe(value: string | number | null | undefined): string {
  const text = String(value ?? "");
  const prefixed = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${prefixed.replace(/"/g, '""')}"`;
}

export function toSafeCsv(rows: Record<string, string | number | null | undefined>[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  return [headers.map((header) => csvSafe(header)).join(","), ...rows.map((row) => headers.map((key) => csvSafe(row[key])).join(","))].join("\r\n");
}
