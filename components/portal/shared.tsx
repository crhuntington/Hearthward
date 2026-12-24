"use client";

import { useRouter } from "next/navigation";
import { switchPortal } from "@/lib/data";
import { portalPath } from "@/lib/portal-store";
import type { DemoRole } from "@/lib/types";

export const PORTAL_ROLES: { id: DemoRole; label: string }[] = [
  { id: "homeowner", label: "Homeowner" },
  { id: "agent", label: "Agent" },
  { id: "lender", label: "Lender" },
  { id: "admin", label: "Admin" },
];

export function PortalSwitch({ current }: { current: DemoRole }) {
  const router = useRouter();
  return (
    <div>
      <div className="sl" style={{ padding: "12px 0 6px" }}>
        Switch portal
      </div>
      <div className="portal-switch">
        {PORTAL_ROLES.map((role) => (
          <button
            key={role.id}
            type="button"
            className={role.id === current ? "sel" : ""}
            onClick={() => {
              switchPortal(role.id);
              router.push(portalPath(role.id));
            }}
          >
            {role.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  if (!message) return null;
  return (
    <button
      type="button"
      onClick={onDone}
      style={{
        position: "fixed",
        bottom: 20,
        left: "50%",
        transform: "translateX(-50%)",
        background: "#22303E",
        color: "#fff",
        border: "none",
        borderRadius: 10,
        padding: "10px 16px",
        fontSize: 13,
        zIndex: 800,
        boxShadow: "0 8px 24px rgba(0,0,0,.2)",
      }}
    >
      {message}
    </button>
  );
}

export function ConfirmModal({
  open,
  title,
  body,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;
  return (
    <div className="install-modal" onClick={onCancel}>
      <div className="install-card" onClick={(event) => event.stopPropagation()}>
        <h2 style={{ fontSize: 18, color: "#22303E" }}>{title}</h2>
        <p style={{ fontSize: 13, color: "#3D4B5C", margin: "10px 0 16px", lineHeight: 1.5 }}>{body}</p>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="login-btn" onClick={onConfirm}>
            {confirmLabel}
          </button>
          <button type="button" className="login-demo-btn" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export function healthLabel(health?: string) {
  if (health === "atrisk") return "At-risk";
  if (health === "attention") return "Needs attention";
  return "Healthy";
}

export function healthColor(health?: string) {
  if (health === "atrisk") return "#993C1D";
  if (health === "attention") return "#C49818";
  return "#3B6D11";
}

export function tagClass(tag: string) {
  const value = tag.toLowerCase();
  if (value.includes("at-risk") || value.includes("high rate")) return "tag-pill tag-red";
  if (value.includes("sell") || value.includes("rate")) return "tag-pill tag-amber";
  if (value.includes("first")) return "tag-pill tag-purple";
  if (value.includes("active") || value.includes("low")) return "tag-pill tag-green";
  return "tag-pill tag-blue";
}
