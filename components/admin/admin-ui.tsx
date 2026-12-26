import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { initials } from "@/lib/money";
import type { AdminCustomerStatus, AdminRole } from "@/lib/admin-store";
import { roleLabel } from "@/lib/admin-store";

export function statusClass(status: AdminCustomerStatus | string): string {
  if (status === "Active" || status === "Covered" || status === "Paid" || status === "Resolved" || status === "Closed") return "status-active";
  if (status === "Setting Up" || status === "In Progress" || status === "Waiting on customer") return "status-setup";
  if (status === "Trial") return "status-admin-trial";
  if (status === "Past Due" || status === "Failed" || status === "Open") return "status-admin-pastdue";
  if (status === "Suspended") return "status-suspended";
  return "status-cancelled";
}

export function typeClass(role: AdminRole): string {
  if (role === "agent") return "type-agent";
  if (role === "lender") return "type-lender";
  return "type-ho";
}

export function StatusPill({ status }: { status: string }) {
  return <span className={statusClass(status)}>{status}</span>;
}

export function TypePill({ role }: { role: AdminRole }) {
  return <span className={typeClass(role)}>{roleLabel(role)}</span>;
}

export function HeaderRolePill({ role }: { role: AdminRole }) {
  return <span className="adp-role-pill">{roleLabel(role)}</span>;
}

export function Avatar({ name, size = 30, color = "#3D4B5C" }: { name: string; size?: number; color?: string }) {
  return (
    <div className="client-av" style={{ background: color, width: size, height: size, fontSize: size > 28 ? 11 : 10 }}>
      {initials(name)}
    </div>
  );
}

const AVATAR_COLORS = ["#C4694A", "#3D4B5C", "#534AB7", "#854F0B", "#3B6D11", "#185FA5", "#8C8478"];

export function avatarColor(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash + char.charCodeAt(0)) % AVATAR_COLORS.length;
  return AVATAR_COLORS[hash];
}

export function activityTagClass(action: string): string {
  const value = action.toLowerCase();
  if (value.includes("login")) return "tag-pill tag-green";
  if (value.includes("refund") || value.includes("cancel") || value.includes("delete") || value.includes("suspend")) return "tag-pill tag-red";
  if (value.includes("subscription") || value.includes("trial") || value.includes("plan")) return "tag-pill tag-amber";
  if (value.includes("support") || value.includes("ticket") || value.includes("reply")) return "tag-pill tag-purple";
  return "tag-pill tag-blue";
}

export function NavIcon({ tab }: { tab: string }) {
  const common = { className: "admin-nav-icon", xmlns: "http://www.w3.org/2000/svg", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2 } as const;
  if (tab === "customers") {
    return <svg {...common}><path d="M9 7m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 3.13a4 4 0 0 1 0 7.75M21 21v-2a4 4 0 0 0-3-3.85" /></svg>;
  }
  if (tab === "dashboard") {
    return <svg {...common}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>;
  }
  if (tab === "support") {
    return <svg {...common}><path d="M8 9h8M8 13h6M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-5l-5 3v-3h-2a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h12z" /></svg>;
  }
  if (tab === "tips") {
    return <svg {...common}><path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3H4a4 4 0 0 0 2-3v-3a7 7 0 0 1 4-6M9 17v1a3 3 0 0 0 6 0v-1" /></svg>;
  }
  if (tab === "referrals") {
    return <svg {...common}><path d="M7 17m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M17 7m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 7m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 15v-6M15 8H9M17 9v6M15 16H9" /></svg>;
  }
  if (tab === "billing") {
    return <svg {...common}><path d="M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6zM3 10h18" /></svg>;
  }
  if (tab === "activity") {
    return <svg {...common}><path d="M3 12h4l3-9l4 18l3-9h4" /></svg>;
  }
  if (tab === "settings") {
    return <svg {...common}><path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 0 0-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 0 0-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 0 0-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 0 0-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 0 0 1.066-2.573c-.94-1.543.826-3.31 2.37-2.37a1.724 1.724 0 0 0 2.572-1.065z" /><circle cx="12" cy="12" r="3" /></svg>;
  }
  return <svg {...common}><path d="M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 20a8 8 0 0 1 16 0" /></svg>;
}

export function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  if (!mounted) return null;
  return createPortal(
    <div className="aa-modal-bg open install-modal" onClick={onClose}>
      <div className="aa-modal install-card admin-modal-card" onClick={(event) => event.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h2 style={{ fontSize: 18, color: "#22303E" }}>{title}</h2>
          <button type="button" className="adp-close" style={{ background: "#F4F2EE", color: "#22303E" }} onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function moneyLabel(value?: number) {
  if (value == null) return "—";
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}
