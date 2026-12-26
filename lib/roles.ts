import type { Role } from "@/lib/types";

export const PUBLIC_SIGNUP_ROLES = ["homeowner", "agent", "lender"] as const;
export type PublicSignupRole = (typeof PUBLIC_SIGNUP_ROLES)[number];

export function isPublicSignupRole(value: unknown): value is PublicSignupRole {
  return value === "homeowner" || value === "agent" || value === "lender";
}

/** Public sign-up and client metadata may never create or claim admin. */
export function sanitizePublicRole(value: unknown): PublicSignupRole {
  return isPublicSignupRole(value) ? value : "homeowner";
}

export function isAdminRole(role: Role | string | null | undefined): boolean {
  return role === "admin";
}
