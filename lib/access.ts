import type { MemberRole, SharedAccessMember } from "@/lib/types";

export const MEMBER_ROLES: MemberRole[] = ["Owner", "Partner", "Family", "Tenant", "Property Manager"];

export type MemberPermissions = Pick<
  SharedAccessMember,
  | "tab_home"
  | "tab_maint"
  | "tab_value"
  | "tab_partners"
  | "tab_profile"
  | "doc_inspection"
  | "doc_closing"
  | "doc_insurance"
  | "notify_maint"
  | "notify_agent"
  | "notify_equity"
>;

export function defaultsForRole(role: MemberRole): MemberPermissions {
  if (role === "Owner" || role === "Partner") {
    return {
      tab_home: true,
      tab_maint: true,
      tab_value: true,
      tab_partners: true,
      tab_profile: true,
      doc_inspection: true,
      doc_closing: true,
      doc_insurance: true,
      notify_maint: true,
      notify_agent: role === "Owner",
      notify_equity: true,
    };
  }
  if (role === "Family") {
    return {
      tab_home: true,
      tab_maint: true,
      tab_value: false,
      tab_partners: true,
      tab_profile: false,
      doc_inspection: true,
      doc_closing: false,
      doc_insurance: true,
      notify_maint: true,
      notify_agent: false,
      notify_equity: false,
    };
  }
  if (role === "Property Manager") {
    return {
      tab_home: true,
      tab_maint: true,
      tab_value: false,
      tab_partners: true,
      tab_profile: true,
      doc_inspection: true,
      doc_closing: false,
      doc_insurance: true,
      notify_maint: true,
      notify_agent: false,
      notify_equity: false,
    };
  }
  return {
    tab_home: true,
    tab_maint: true,
    tab_value: false,
    tab_partners: true,
    tab_profile: false,
    doc_inspection: true,
    doc_closing: false,
    doc_insurance: false,
    notify_maint: true,
    notify_agent: false,
    notify_equity: false,
  };
}

export function accessSummary(member: SharedAccessMember): { label: string; className: string } {
  const tabs = [member.tab_home, member.tab_maint, member.tab_value, member.tab_partners, member.tab_profile];
  const on = tabs.filter(Boolean).length;
  if (member.role === "Tenant" || on <= 2) return { label: "View only", className: "access-view" };
  if (on >= 5 && member.doc_closing) return { label: "Full access", className: "access-full" };
  return { label: "Limited", className: "access-limited" };
}

export function roleChipClass(role: MemberRole): string {
  if (role === "Owner") return "role-owner";
  if (role === "Partner") return "role-partner";
  if (role === "Family") return "role-family";
  if (role === "Property Manager") return "role-manager";
  return "role-tenant";
}

export function propertyLabel(home: { nickname?: string | null; name?: string | null; address?: string | null; property_type?: string | null }): string {
  return home.nickname || home.name || home.address || "Property";
}

export function propertyMeta(home: {
  address?: string | null;
  city?: string | null;
  state?: string | null;
  property_type?: string | null;
}): string {
  const place = [home.address, [home.city, home.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
  const type = home.property_type ? ` · ${home.property_type}` : "";
  return `${place}${type}` || "No address yet";
}
