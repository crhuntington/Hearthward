"use client";

import { useEffect, useState } from "react";
import {
  PLAN_OPTIONS,
  REFERRER_OPTIONS,
  completedSetupCount,
  type AdminCustomer,
  type AdminTicket,
} from "@/lib/admin-store";
import { HeaderRolePill, StatusPill, moneyLabel } from "@/components/admin/admin-ui";

type Props = {
  customer: AdminCustomer;
  tickets: AdminTicket[];
  onClose: () => void;
  onSave: (patch: Pick<AdminCustomer, "name" | "email" | "phone" | "plan" | "referrer">, changes: string[]) => void;
  onAction: (action: string, patch?: Partial<AdminCustomer>) => void;
  onOpenTicket: (ticketId: string) => void;
  onDelete: () => void;
};

export function CustomerDrawer({ customer, tickets, onClose, onSave, onAction, onOpenTicket, onDelete }: Props) {
  const [name, setName] = useState(customer.name);
  const [email, setEmail] = useState(customer.email);
  const [phone, setPhone] = useState(customer.phone);
  const [plan, setPlan] = useState(customer.plan);
  const [referrer, setReferrer] = useState(customer.referrer);
  const [tempOpen, setTempOpen] = useState(false);
  const [tempPassword, setTempPassword] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setName(customer.name);
    setEmail(customer.email);
    setPhone(customer.phone);
    setPlan(customer.plan);
    setReferrer(customer.referrer);
    setTempOpen(false);
    setTempPassword("");
    setConfirmDelete(false);
  }, [customer]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const setupDone = completedSetupCount(customer);
  const showSetup = customer.status === "Setting Up";
  const showSubscription = customer.status === "Trial" || customer.status === "Active" || customer.status === "Covered" || customer.status === "Past Due";
  const equity = Math.max(0, (customer.homeValue ?? 0) - (customer.balance ?? 0));
  const relatedTickets = tickets.filter((ticket) => ticket.customerId === customer.id);

  function saveChanges() {
    const changes: string[] = [];
    if (name !== customer.name) changes.push(`Name changed to ${name}`);
    if (email !== customer.email) changes.push(`Email changed to ${email}`);
    if (phone !== customer.phone) changes.push(`Phone changed to ${phone}`);
    if (plan !== customer.plan) changes.push(`Plan changed to ${plan}`);
    if (referrer !== customer.referrer) changes.push(`Referrer changed to ${referrer}`);
    onSave({ name, email, phone, plan, referrer }, changes);
  }

  return (
    <div id="admin-customer-overlay" className="admin-detail-overlay open" onClick={onClose}>
      <div className="admin-detail-panel" onClick={(event) => event.stopPropagation()}>
        <div className="adp-header">
          <div>
            <div className="adp-meta-row">
              <span className="adp-account-id">{customer.accountId}</span>
              <HeaderRolePill role={customer.role} />
              <StatusPill status={customer.status} />
            </div>
            <div className="adp-name">{customer.name}</div>
            <div className="adp-email">{customer.email}</div>
          </div>
          <button type="button" className="adp-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {showSetup ? (
          <div className="adp-section">
            <div className="adp-section-title">ACCOUNT SETUP · {setupDone} OF 5</div>
            <div className="adp-setup-list">
              {customer.setupSteps.map((step) => (
                <div key={step.label} className="adp-setup-row">
                  <span className={`adp-setup-dot ${step.done ? "done" : ""}`}>{step.done ? "✓" : ""}</span>
                  <span>{step.label}</span>
                </div>
              ))}
            </div>
            {customer.stalledDays ? (
              <div className="adp-stalled">No progress in {customer.stalledDays} days</div>
            ) : null}
            <button type="button" className="adp-resend" onClick={() => onAction("Invite resent")}>Resend invite</button>
          </div>
        ) : null}

        <div className="adp-section">
          <div className="adp-section-title">LOGIN & SECURITY</div>
          <div className="adp-row"><span className="adp-label">Password</span><span className="adp-val">{customer.passwordSet ? "Set" : "Not created yet"}</span></div>
          <div className="adp-row"><span className="adp-label">Two-factor authentication</span><span className="adp-val">{customer.twoFactorEnabled ? "On" : "Off"}</span></div>
          <div className="adp-row"><span className="adp-label">Signed-in devices</span><span className="adp-val">{customer.signedInDevices}</span></div>
          <div className="adp-row"><span className="adp-label">Last active</span><span className="adp-val">{customer.lastActive}</span></div>
          <div className="adp-security-actions">
            <button type="button" className="adp-muted-btn" onClick={() => onAction("Password reset link sent")}>Send reset link</button>
            <button type="button" className="adp-muted-btn" onClick={() => { setTempOpen((open) => !open); setTempPassword(`Toft-${Math.random().toString(36).slice(2, 8)}`); }}>Set temporary password</button>
            <button
              type="button"
              className="adp-muted-btn"
              disabled={customer.signedInDevices === 0}
              onClick={() => onAction("Signed out all devices", { signedInDevices: 0, lastActive: customer.lastActive })}
            >
              Sign out all devices
            </button>
            <button
              type="button"
              className="adp-muted-btn"
              disabled={!customer.twoFactorEnabled}
              onClick={() => onAction("Two-factor authentication reset", { twoFactorEnabled: false })}
            >
              Reset 2FA
            </button>
          </div>
          {tempOpen ? (
            <div className="adp-temp-box">
              <div className="adp-field-label">Temporary password</div>
              <input className="adp-input" value={tempPassword} onChange={(event) => setTempPassword(event.target.value)} />
              <button
                type="button"
                className="adp-resend"
                style={{ marginTop: 8 }}
                onClick={() => {
                  onAction("Temporary password set", { passwordSet: true });
                  setTempOpen(false);
                }}
              >
                Save temporary password
              </button>
            </div>
          ) : null}
        </div>

        <div className="adp-section">
          <div className="adp-section-title">ACCOUNT INFORMATION</div>
          <div className="adp-field"><div className="adp-field-label">Full name</div><input className="adp-input" value={name} onChange={(event) => setName(event.target.value)} /></div>
          <div className="adp-field"><div className="adp-field-label">Email</div><input className="adp-input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></div>
          <div className="adp-field"><div className="adp-field-label">Phone</div><input className="adp-input" value={phone} onChange={(event) => setPhone(event.target.value)} /></div>
          <div className="adp-field">
            <div className="adp-field-label">Plan</div>
            <select className="adp-select" value={plan} onChange={(event) => setPlan(event.target.value)}>
              {PLAN_OPTIONS[customer.role].map((option) => <option key={option}>{option}</option>)}
              {!PLAN_OPTIONS[customer.role].includes(plan) ? <option>{plan}</option> : null}
            </select>
          </div>
          <div className="adp-field">
            <div className="adp-field-label">Referrer</div>
            <select className="adp-select" value={referrer} onChange={(event) => setReferrer(event.target.value)}>
              {REFERRER_OPTIONS.map((option) => <option key={option}>{option}</option>)}
              {!REFERRER_OPTIONS.includes(referrer as typeof REFERRER_OPTIONS[number]) ? <option>{referrer}</option> : null}
            </select>
          </div>
          <button type="button" className="adp-save" onClick={saveChanges}>Save changes</button>
        </div>

        {showSubscription ? (
          <div className="adp-section">
            <div className="adp-section-title">SUBSCRIPTION & TRIAL</div>
            <div className="adp-row"><span className="adp-label">Status</span><StatusPill status={customer.status} /></div>
            {customer.coveredBy || customer.status === "Covered" ? (
              <div className="adp-row"><span className="adp-label">Covered by</span><span className="adp-val">{customer.coveredBy ?? `${customer.connectedAgent} (Agent)`}</span></div>
            ) : null}
            <div className="adp-row"><span className="adp-label">Stripe Customer ID</span><span className="adp-val" style={{ fontSize: 11, color: "#185FA5" }}>{customer.stripeCustomerId ?? "—"}</span></div>
            {customer.trialEnds ? <div className="adp-row"><span className="adp-label">Trial ends</span><span className="adp-val">{customer.trialEnds}</span></div> : null}
            <div className="adp-trial-actions">
              <button type="button" onClick={() => onAction("Trial extended +7 days", { status: customer.status === "Covered" ? "Covered" : "Trial", trialEnds: "+7 days", trialDaysLeft: (customer.trialDaysLeft ?? 0) + 7 })}>+7 days</button>
              <button type="button" onClick={() => onAction("Trial extended +14 days", { status: customer.status === "Covered" ? "Covered" : "Trial", trialEnds: "+14 days", trialDaysLeft: (customer.trialDaysLeft ?? 0) + 14 })}>+14 days</button>
              <button type="button" onClick={() => onAction("Trial extended +30 days", { status: customer.status === "Covered" ? "Covered" : "Trial", trialEnds: "+30 days", trialDaysLeft: (customer.trialDaysLeft ?? 0) + 30 })}>+30 days</button>
              <button type="button" className="cancel" onClick={() => onAction("Subscription cancelled", { status: "Cancelled", plan: "Cancelled" })}>Cancel sub</button>
            </div>
          </div>
        ) : null}

        <div className="adp-section">
          <div className="adp-section-title">DETAILS</div>
          <div className="adp-row"><span className="adp-label">Joined</span><span className="adp-val">{customer.joined}</span></div>
          <div className="adp-row"><span className="adp-label">Connected agent</span><span className="adp-val">{customer.connectedAgent || "None"}</span></div>
          <div className="adp-row"><span className="adp-label">Connected lender</span><span className="adp-val">{customer.connectedLender || "None"}</span></div>
          {customer.role === "homeowner" && customer.address ? (
            <>
              <div className="adp-row"><span className="adp-label">Address</span><span className="adp-val" style={{ fontSize: 12 }}>{customer.address}</span></div>
              <div className="adp-row"><span className="adp-label">Home value</span><span className="adp-val" style={{ color: "#C4694A", fontWeight: 700 }}>{moneyLabel(customer.homeValue)}</span></div>
              <div className="adp-row"><span className="adp-label">Mortgage rate</span><span className="adp-val">{customer.rate != null ? `${customer.rate}%` : "—"}</span></div>
              <div className="adp-row"><span className="adp-label">Balance</span><span className="adp-val">{moneyLabel(customer.balance)}</span></div>
              <div className="adp-row"><span className="adp-label">Est. equity</span><span className="adp-val" style={{ color: "#185FA5", fontWeight: 700 }}>{moneyLabel(equity)}</span></div>
            </>
          ) : null}
          {customer.role === "agent" ? (
            <>
              <div className="adp-row"><span className="adp-label">Brokerage</span><span className="adp-val">{customer.brokerage || "—"}</span></div>
              <div className="adp-row"><span className="adp-label">License #</span><span className="adp-val">{customer.licenseNumber || "—"}</span></div>
              <div className="adp-row"><span className="adp-label">Clients connected</span><span className="adp-val">{customer.clientsConnected ?? customer.propertiesOrClients}</span></div>
            </>
          ) : null}
          {customer.role === "lender" ? (
            <>
              <div className="adp-row"><span className="adp-label">Company</span><span className="adp-val">{customer.company || "—"}</span></div>
              <div className="adp-row"><span className="adp-label">NMLS #</span><span className="adp-val">{customer.nmls || "—"}</span></div>
              <div className="adp-row"><span className="adp-label">Clients connected</span><span className="adp-val">{customer.clientsConnected ?? customer.propertiesOrClients}</span></div>
            </>
          ) : null}
        </div>

        {relatedTickets.length ? (
          <div className="adp-section">
            <div className="adp-section-title">SUPPORT HISTORY</div>
            {relatedTickets.map((ticket) => (
              <button key={ticket.id} type="button" className="adp-ticket-row" onClick={() => onOpenTicket(ticket.id)}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 500, color: "#22303E" }}>{ticket.subject}</div>
                  <div style={{ fontSize: 11, color: "#8C8478" }}>{ticket.ticketId} • {ticket.created}</div>
                </div>
                <StatusPill status={ticket.status} />
              </button>
            ))}
          </div>
        ) : null}

        <div className="adp-section">
          <div className="adp-section-title">ACCOUNT HISTORY</div>
          {customer.audit.map((item, index) => (
            <div key={`${item.at}-${index}`} className="adp-history-row">{item.at} • {item.actor} • {item.action}</div>
          ))}
        </div>

        <div className="adp-danger">
          <button
            type="button"
            className="adp-suspend"
            onClick={() => onAction(customer.status === "Suspended" ? "Account reactivated" : "Account suspended", { status: customer.status === "Suspended" ? "Active" : "Suspended" })}
          >
            {customer.status === "Suspended" ? "Reactivate account" : "Suspend account"}
          </button>
          {confirmDelete ? (
            <div className="adp-delete-confirm">
              <div>Delete this account permanently?</div>
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button type="button" className="adp-delete" onClick={onDelete}>Delete account</button>
                <button type="button" className="adp-muted-btn" onClick={() => setConfirmDelete(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <button type="button" className="adp-delete" onClick={() => setConfirmDelete(true)}>Delete account</button>
          )}
        </div>
      </div>
    </div>
  );
}
