"use client";

import { useEffect, useState } from "react";
import {
  PLAN_OPTIONS,
  REFERRER_OPTIONS,
  completedSetupCount,
  type AdminCustomer,
} from "@/lib/admin-store";
import { formatSupportTime, ticketLabel, type SupportTicket } from "@/lib/support-types";
import { HeaderRolePill, StatusPill } from "@/components/admin/admin-ui";

type ModalKind = "reset" | "temp" | "signout" | "tfa" | "suspend" | "delete" | "edit" | null;

type Props = {
  customer: AdminCustomer;
  tickets: SupportTicket[];
  history: { at: string; actor: string; action: string }[];
  isSuperAdmin: boolean;
  onClose: () => void;
  onSave: (patch: Pick<AdminCustomer, "name" | "email" | "phone" | "plan" | "referrer" | "status">, changes: string[]) => void;
  onAction: (action: string, patch?: Partial<AdminCustomer>, extra?: Record<string, string>) => Promise<string | void> | string | void;
  onOpenTicket: (ticketId: string) => void;
  onViewBilling: () => void;
  onDelete: () => void;
  onRestore?: () => void;
};

export function CustomerDrawer({
  customer,
  tickets,
  history,
  isSuperAdmin,
  onClose,
  onSave,
  onAction,
  onOpenTicket,
  onViewBilling,
  onDelete,
  onRestore,
}: Props) {
  const [name, setName] = useState(customer.name);
  const [email, setEmail] = useState(customer.email);
  const [phone, setPhone] = useState(customer.phone);
  const [plan, setPlan] = useState(customer.plan);
  const [referrer, setReferrer] = useState(customer.referrer);
  const [status, setStatus] = useState(customer.status);
  const [modal, setModal] = useState<ModalKind>(null);
  const [reason, setReason] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState("");
  const [tempPassword, setTempPassword] = useState<string | null>(null);

  useEffect(() => {
    setName(customer.name);
    setEmail(customer.email);
    setPhone(customer.phone);
    setPlan(customer.plan);
    setReferrer(customer.referrer);
    setStatus(customer.status);
    setModal(null);
    setReason("");
    setConfirmText("");
    setError("");
    setTempPassword(null);
  }, [customer]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (modal) setModal(null);
        else onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modal, onClose]);

  const setupDone = completedSetupCount(customer);
  const hasPassword = setupDone >= 3 || customer.passwordSet;
  const relatedTickets = tickets.filter((ticket) => ticket.user_id === customer.id || ticket.customer_name === customer.name);
  const deleted = Boolean(customer.deletedAt);
  const suspended = customer.status === "Suspended";

  function saveChanges() {
    const changes: string[] = [];
    if (name !== customer.name) changes.push(`Name changed to ${name}`);
    if (email !== customer.email) changes.push(`Email changed to ${email}`);
    if (phone !== customer.phone) changes.push(`Phone changed to ${phone}`);
    if (plan !== customer.plan) changes.push(`Plan changed to ${plan}`);
    if (referrer !== customer.referrer) changes.push(`Referrer changed to ${referrer}`);
    if (status !== customer.status) changes.push(`Status changed to ${status}`);
    onSave({ name, email, phone, plan, referrer, status }, changes);
    setModal(null);
  }

  async function submitModal() {
    setError("");
    if (modal === "temp") {
      if (!reason.trim()) {
        setError("Add a reason for the log.");
        return;
      }
      const result = await onAction("Temporary password", { passwordSet: true, signedInDevices: 0 }, { reason: reason.trim() });
      if (typeof result === "string") setTempPassword(result);
      setModal(null);
      return;
    }
    if (modal === "tfa") {
      if (!reason.trim()) {
        setError("Add how you verified them.");
        return;
      }
      await onAction("2FA reset", { twoFactorEnabled: false }, { verification_method: reason.trim() });
      setModal(null);
      return;
    }
    if (modal === "delete") {
      if (confirmText.trim() !== "DELETE") {
        setError("Type DELETE to confirm.");
        return;
      }
      onDelete();
      setModal(null);
      return;
    }
    if (modal === "reset") {
      await onAction("Password reset link sent");
      setModal(null);
      return;
    }
    if (modal === "signout") {
      await onAction("Signed out all devices", { signedInDevices: 0 });
      setModal(null);
      return;
    }
    if (modal === "suspend") {
      await onAction(suspended ? "Account reactivated" : "Account suspended", { status: suspended ? "Active" : "Suspended" });
      setModal(null);
    }
  }

  return (
    <div id="admin-customer-overlay" className="admin-detail-overlay open" onClick={onClose}>
      <div className="admin-detail-panel" id="aa-panel" role="dialog" aria-label="Account details" onClick={(event) => event.stopPropagation()}>
        <div className="adp-header">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div className="client-av" style={{ width: 44, height: 44, fontSize: 14, background: "#C4694A" }}>
              {customer.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
            </div>
            <div>
              <div className="adp-meta-row">
                <span className="adp-account-id">{customer.accountId}</span>
                <HeaderRolePill role={customer.role} />
                <StatusPill status={customer.status} />
              </div>
              <div className="adp-name">{customer.name}</div>
              <div className="adp-email">{customer.email} · {customer.plan}</div>
            </div>
          </div>
          <button type="button" className="adp-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className="adp-section">
          <div className="adp-section-title">ACCOUNT SETUP · {setupDone} OF 5</div>
          <div className="adp-setup-list">
            {customer.setupSteps.map((step) => (
              <div key={step.label} className="aa-step">
                <span className={`aa-dot ${step.done ? "ok" : ""}`}>{step.done ? "✓" : ""}</span>
                <span style={step.done ? undefined : { color: "#6F685E" }}>{step.label}</span>
              </div>
            ))}
          </div>
          {customer.status === "Setting Up" && (customer.stalledDays ?? 0) >= 3 ? (
            <div className="aa-sub aa-stuck" style={{ marginTop: 6 }}>Stuck {customer.stalledDays} days · No progress in {customer.stalledDays} days</div>
          ) : null}
          {setupDone < 5 ? (
            <div className="aa-btns" style={{ marginTop: 10 }}>
              <button type="button" className="aa-btn pri" onClick={() => void onAction("Invite resent")}>Resend invite</button>
            </div>
          ) : (
            <div className="aa-btns" style={{ marginTop: 10 }}>
              <button type="button" className="aa-btn pri" onClick={() => void onAction("Invite resent")}>Resend invite</button>
            </div>
          )}
        </div>

        <div className="adp-section">
          <div className="adp-section-title">LOGIN & SECURITY</div>
          <div className="adp-row"><span className="adp-label">Password</span><span className="adp-val">{hasPassword ? "Set" : "Not created yet"}</span></div>
          <div className="adp-row"><span className="adp-label">Two-factor authentication</span><span className="adp-val">{customer.twoFactorEnabled ? "On" : "Off"}</span></div>
          <div className="adp-row"><span className="adp-label">Signed-in devices</span><span className="adp-val">{suspended ? 0 : customer.signedInDevices}</span></div>
          <div className="adp-row"><span className="adp-label">Last active</span><span className="adp-val">{customer.lastActive}</span></div>
          <div className="aa-btns" style={{ marginTop: 12 }}>
            <button type="button" className="aa-btn pri" disabled={!hasPassword} onClick={() => { setModal("reset"); setError(""); }}>Send reset link</button>
            {isSuperAdmin ? (
              <button type="button" className="aa-btn" onClick={() => { setModal("temp"); setReason(""); setError(""); setTempPassword(null); }}>Set temporary password</button>
            ) : null}
            <button type="button" className="aa-btn" disabled={!hasPassword || suspended || customer.signedInDevices === 0} onClick={() => { setModal("signout"); setError(""); }}>Sign out all devices</button>
            {isSuperAdmin ? (
              <button type="button" className="aa-btn" disabled={!customer.twoFactorEnabled || !hasPassword} onClick={() => { setModal("tfa"); setReason(""); setError(""); }}>Reset 2FA</button>
            ) : null}
          </div>
          {tempPassword ? (
            <div className="adp-temp-box">
              <div className="adp-field-label">Temporary password (copy now — it will not be shown again)</div>
              <input className="adp-input" readOnly value={tempPassword} />
            </div>
          ) : null}
        </div>

        <div className="adp-section">
          <div className="adp-section-title">ACCOUNT INFORMATION</div>
          <div className="adp-row"><span className="adp-label">Full name</span><span className="adp-val">{customer.name}</span></div>
          <div className="adp-row"><span className="adp-label">Email</span><span className="adp-val">{customer.email}</span></div>
          <div className="adp-row"><span className="adp-label">Phone</span><span className="adp-val">{customer.phone}</span></div>
          <div className="adp-row"><span className="adp-label">Plan</span><span className="adp-val">{customer.plan}</span></div>
          <div className="aa-btns" style={{ marginTop: 10 }}>
            <button type="button" className="aa-btn" onClick={() => setModal("edit")}>Edit details</button>
          </div>
        </div>

        <div className="adp-section">
          <div className="adp-section-title">DETAILS</div>
          <div className="adp-row"><span className="adp-label">Joined</span><span className="adp-val">{customer.joined}</span></div>
          {customer.address ? <div className="adp-row"><span className="adp-label">Address</span><span className="adp-val">{customer.address}</span></div> : null}
          {customer.role === "homeowner" ? (
            <>
              <div className="adp-row"><span className="adp-label">Connected agent</span><span className="adp-val">{customer.connectedAgent || "None"}</span></div>
              <div className="adp-row"><span className="adp-label">Connected lender</span><span className="adp-val">{customer.connectedLender || "None"}</span></div>
            </>
          ) : null}
        </div>

        <div className="adp-section">
          <div className="aa-btns">
            <button type="button" className="aa-btn" onClick={onViewBilling}>View billing</button>
          </div>
        </div>

        {relatedTickets.length ? (
          <div className="adp-section">
            <div className="adp-section-title">SUPPORT TICKETS</div>
            {relatedTickets.map((ticket) => (
              <button key={ticket.id} type="button" className="adp-ticket-row" onClick={() => onOpenTicket(ticket.id)}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 500, color: "#22303E" }}>{ticket.subject}</div>
                  <div style={{ fontSize: 11, color: "#8C8478" }}>{ticketLabel(ticket.number)} • {formatSupportTime(ticket.created_at)}</div>
                </div>
                <StatusPill status={ticket.status} />
              </button>
            ))}
          </div>
        ) : (
          <div className="adp-section">
            <div className="adp-section-title">SUPPORT TICKETS</div>
            <div style={{ fontSize: 12, color: "#8C8478" }}>No support tickets for this account.</div>
          </div>
        )}

        <div className="adp-section">
          <div className="adp-section-title">ACCOUNT HISTORY</div>
          {(history.length ? history : customer.audit).map((item, index) => (
            <div key={`${item.at}-${index}`} className="adp-history-row">{item.at} • {item.actor} • {item.action}</div>
          ))}
        </div>

        <div className="adp-section">
          <div className="aa-btns">
            {deleted ? (
              <button type="button" className="aa-btn warn" onClick={onRestore}>Restore</button>
            ) : (
              <>
                <button type="button" className="aa-btn warn" onClick={() => { setModal("suspend"); setError(""); }}>{suspended ? "Reactivate" : "Suspend"}</button>
                <button type="button" className="aa-btn bad" onClick={() => { setModal("delete"); setConfirmText(""); setError(""); }}>Delete</button>
              </>
            )}
          </div>
        </div>
      </div>

      {modal ? (
        <div className="aa-modal-bg open" onClick={() => setModal(null)}>
          <div className="aa-modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            {modal === "reset" ? (
              <>
                <h3>Send password reset link?</h3>
                <p>We&apos;ll email a one-time link to <b>{customer.email}</b>. Their current password works until they choose a new one.</p>
              </>
            ) : null}
            {modal === "temp" ? (
              <>
                <h3>Set temporary password</h3>
                <p>For {customer.name}. They&apos;ll be signed out everywhere and must choose a new password at next login. The password is generated once and never stored.</p>
                <div className="adp-field"><label className="adp-field-label">Reason</label><input className="adp-input" value={reason} onChange={(event) => setReason(event.target.value)} /></div>
              </>
            ) : null}
            {modal === "signout" ? (
              <>
                <h3>Sign out all devices?</h3>
                <p>{customer.name} will need to log in again everywhere.</p>
              </>
            ) : null}
            {modal === "tfa" ? (
              <>
                <h3>Reset two-factor authentication?</h3>
                <p>Verify you&apos;re talking to {customer.name} first. They&apos;ll set up 2FA again at next login.</p>
                <div className="adp-field"><label className="adp-field-label">How did you verify them?</label><input className="adp-input" value={reason} onChange={(event) => setReason(event.target.value)} /></div>
              </>
            ) : null}
            {modal === "suspend" ? (
              <>
                <h3>{suspended ? "Reactivate account?" : "Suspend account?"}</h3>
                <p>{customer.name}{suspended ? " will be able to log in again." : " will be signed out and can't log in. Nothing is deleted, and billing is not changed."}</p>
              </>
            ) : null}
            {modal === "delete" ? (
              <>
                <h3>Delete account?</h3>
                <p>Access ends now. The account can be restored for 30 days, then it&apos;s permanently deleted.</p>
                <div className="adp-field"><label className="adp-field-label">Type DELETE to confirm</label><input className="adp-input" value={confirmText} onChange={(event) => setConfirmText(event.target.value)} /></div>
              </>
            ) : null}
            {modal === "edit" ? (
              <>
                <h3>Edit details</h3>
                <p>Update this account&apos;s name, email, phone, plan, and status.</p>
                <div className="adp-field"><label className="adp-field-label">Full name</label><input className="adp-input" value={name} onChange={(event) => setName(event.target.value)} /></div>
                <div className="adp-field"><label className="adp-field-label">Email</label><input className="adp-input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></div>
                <div className="adp-field"><label className="adp-field-label">Phone</label><input className="adp-input" value={phone} onChange={(event) => setPhone(event.target.value)} /></div>
                <div className="adp-field">
                  <label className="adp-field-label">Plan</label>
                  <select className="adp-select" value={plan} onChange={(event) => setPlan(event.target.value)}>
                    {PLAN_OPTIONS[customer.role].map((option) => <option key={option}>{option}</option>)}
                    {!PLAN_OPTIONS[customer.role].includes(plan) ? <option>{plan}</option> : null}
                  </select>
                </div>
                <div className="adp-field">
                  <label className="adp-field-label">Referrer</label>
                  <select className="adp-select" value={referrer} onChange={(event) => setReferrer(event.target.value)}>
                    {REFERRER_OPTIONS.map((option) => <option key={option}>{option}</option>)}
                  </select>
                </div>
                <div className="adp-field">
                  <label className="adp-field-label">Status</label>
                  <select className="adp-select" value={status} onChange={(event) => setStatus(event.target.value as AdminCustomer["status"])}>
                    {["Setting Up", "Active", "Covered", "Trial", "Past Due", "Suspended", "Cancelled"].map((option) => <option key={option}>{option}</option>)}
                  </select>
                </div>
              </>
            ) : null}
            {error ? <div className="aa-err" role="alert">{error}</div> : null}
            <div className="aa-btns" style={{ justifyContent: "flex-end", marginTop: 8 }}>
              <button type="button" className="aa-btn" onClick={() => setModal(null)}>Cancel</button>
              {modal === "edit" ? (
                <button type="button" className="aa-btn pri" onClick={saveChanges}>Save changes</button>
              ) : (
                <button type="button" className="aa-btn pri" style={modal === "delete" ? { background: "#993C1D", borderColor: "#993C1D" } : undefined} onClick={() => void submitModal()}>
                  {modal === "reset" ? "Send link" : modal === "temp" ? "Set password" : modal === "signout" ? "Sign out" : modal === "tfa" ? "Reset 2FA" : modal === "delete" ? "Delete account" : suspended ? "Reactivate" : "Suspend"}
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
