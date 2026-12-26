"use client";

import { useMemo, useState } from "react";
import { ModalShell, StatusPill } from "@/components/admin/admin-ui";
import { possibleDuplicateIds } from "@/lib/billing-dup";
import { adminBillingAction, canCallBillingApi } from "@/lib/billing-client";
import { downloadFile, toCsv, type AdminCustomer, type AdminInvoice } from "@/lib/admin-store";
import { ticketLabel, type SupportTicket } from "@/lib/support-types";

type DateRange = "Any date" | "Last 7 days" | "Last 30 days" | "Last 90 days";

type Props = {
  invoices: AdminInvoice[];
  customers: AdminCustomer[];
  tickets: SupportTicket[];
  demo: boolean;
  stripeConfigured: boolean;
  isSuperAdmin: boolean;
  search: string;
  onSearch: (value: string) => void;
  onToast: (value: string) => void;
  onPracticeUpdate: (invoiceId: string, patch: Partial<AdminInvoice>, action: string) => void;
  onViewAccount: (customer: AdminCustomer) => void;
};

function parseAmountCents(item: AdminInvoice): number {
  if (typeof item.amountCents === "number") return item.amountCents;
  const numeric = Number(item.amount.replace(/[^0-9.]/g, ""));
  return Number.isFinite(numeric) ? Math.round(numeric * 100) : 0;
}

function invoiceTime(item: AdminInvoice): number {
  if (item.createdAt) {
    const value = new Date(item.createdAt).getTime();
    if (Number.isFinite(value)) return value;
  }
  const parsed = Date.parse(`${item.date}, 2026`);
  return Number.isFinite(parsed) ? parsed : Date.now();
}

export function BillingTab({
  invoices,
  customers,
  tickets,
  demo,
  stripeConfigured,
  isSuperAdmin,
  search,
  onSearch,
  onToast,
  onPracticeUpdate,
  onViewAccount,
}: Props) {
  const [statusFilter, setStatusFilter] = useState("All Statuses");
  const [typeFilter, setTypeFilter] = useState("All Types");
  const [dateFilter, setDateFilter] = useState<DateRange>("Any date");
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [customerKey, setCustomerKey] = useState<string | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);

  const dupIds = useMemo(() => possibleDuplicateIds(invoices), [invoices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    const windowMs = dateFilter === "Last 7 days" ? 7 : dateFilter === "Last 30 days" ? 30 : dateFilter === "Last 90 days" ? 90 : 0;
    return invoices.filter((item) => {
      const hay = `${item.customer} ${item.email ?? ""} ${item.amount} ${item.card ?? ""} ${item.stripeId} ${item.plan}`.toLowerCase();
      if (q && !hay.includes(q)) return false;
      if (statusFilter === "Possible duplicates" && !dupIds.has(item.id)) return false;
      if (statusFilter !== "All Statuses" && statusFilter !== "Possible duplicates" && item.status !== statusFilter) return false;
      if (typeFilter !== "All Types" && item.type !== typeFilter) return false;
      if (windowMs && now - invoiceTime(item) > windowMs * 86_400_000) return false;
      return true;
    });
  }, [invoices, search, statusFilter, typeFilter, dateFilter, dupIds]);

  const paid = invoices.filter((item) => item.status === "Paid");
  const failed = invoices.filter((item) => item.status === "Failed");
  const mrrCents = paid.reduce((sum, item) => sum + parseAmountCents(item), 0);
  const payment = invoices.find((item) => item.id === paymentId) ?? null;
  const billingCustomer = customers.find((item) => item.id === customerKey || item.name === customerKey) ?? null;
  const customerInvoices = billingCustomer
    ? invoices.filter((item) => item.customerId === billingCustomer.id || item.customer === billingCustomer.name)
    : [];

  function clearFilters() {
    onSearch("");
    setStatusFilter("All Statuses");
    setTypeFilter("All Types");
    setDateFilter("Any date");
  }

  function exportCsv() {
    downloadFile(
      "toft-transactions.csv",
      toCsv(filtered.map((item) => ({
        date: item.date,
        customer: item.customer,
        email: item.email ?? "",
        type: item.type,
        plan: item.plan,
        amount: item.amount,
        status: item.status,
        card: item.card ?? "",
        stripeId: item.stripeId,
        duplicate: dupIds.has(item.id) ? "Possible duplicate" : "",
      }))),
      "text/csv",
    );
    onToast("Transactions exported");
  }

  async function runLive(path: string, body: Record<string, unknown>, success: string) {
    try {
      const result = await adminBillingAction(path, body);
      onToast(success);
      return result;
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Unable to complete billing action");
      return null;
    }
  }

  return (
    <div className="admin-tab-view active">
      <div className={`billing-banner ${demo ? "practice" : "sandbox"}`}>
        {demo
          ? "Practice data. Nothing here charges or refunds a real card."
          : stripeConfigured
            ? "Stripe sandbox"
            : "Stripe sandbox is not configured. Live billing actions stay disabled until test keys are set."}
      </div>

      <div className="admin-stat-grid">
        <div className="admin-stat-card"><div className="admin-stat-label">MRR</div><div className="admin-stat-val">{(mrrCents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" })}</div><div className="admin-stat-sub up">Paid invoices in view</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">ARR</div><div className="admin-stat-val">{((mrrCents * 12) / 100).toLocaleString("en-US", { style: "currency", currency: "USD" })}</div><div className="admin-stat-sub">Annualized</div></div>
        <button type="button" className="admin-stat-card billing-stat-btn" onClick={() => setStatusFilter("Failed")}>
          <div className="admin-stat-label">Failed payments</div>
          <div className="admin-stat-val" style={{ color: "#993C1D" }}>{failed.length}</div>
          <div className="admin-stat-sub warn">Click to filter Failed</div>
        </button>
        <div className="admin-stat-card"><div className="admin-stat-label">All-time revenue</div><div className="admin-stat-val">{(paid.reduce((sum, item) => sum + parseAmountCents(item) - (item.amountRefundedCents ?? 0), 0) / 100).toLocaleString("en-US", { style: "currency", currency: "USD" })}</div><div className="admin-stat-sub">Paid minus refunds</div></div>
      </div>

      <div className="admin-filter-row billing-filter-row">
        <input className="admin-search" placeholder="Search name, email, amount, card, or Stripe ID..." value={search} onChange={(event) => onSearch(event.target.value)} />
        <select className="admin-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option>All Statuses</option>
          <option>Paid</option>
          <option>Failed</option>
          <option>Refunded</option>
          <option>Possible duplicates</option>
        </select>
        <select className="admin-select" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
          <option>All Types</option>
          <option>Homeowner</option>
          <option>Agent</option>
          <option>Lender</option>
        </select>
        <select className="admin-select" value={dateFilter} onChange={(event) => setDateFilter(event.target.value as DateRange)}>
          <option>Any date</option>
          <option>Last 7 days</option>
          <option>Last 30 days</option>
          <option>Last 90 days</option>
        </select>
        <button type="button" className="admin-card-action" onClick={clearFilters}>Clear</button>
        <button type="button" className="admin-dark-btn" onClick={exportCsv}>↓ Export</button>
      </div>

      <div className="admin-card" style={{ overflowX: "auto" }}>
        <div className="admin-card-header"><span className="admin-card-title">Recent transactions</span></div>
        <table className="client-table">
          <thead><tr><th>Date</th><th>Customer</th><th>Type</th><th>Plan</th><th>Amount</th><th>Status</th><th>Stripe ID</th><th></th></tr></thead>
          <tbody>
            {filtered.map((item) => (
              <tr key={item.id}>
                <td style={{ fontSize: 12, color: "#8C8478" }}>{item.date}</td>
                <td className="client-name">
                  <button type="button" className="billing-link" onClick={() => setCustomerKey(item.customerId || item.customer)}>{item.customer}</button>
                </td>
                <td><span className={item.type === "Agent" ? "type-agent" : item.type === "Lender" ? "type-lender" : "type-ho"}>{item.type}</span></td>
                <td style={{ fontSize: 12 }}>{item.plan}</td>
                <td style={{ fontWeight: 600, color: item.status === "Failed" ? "#993C1D" : "#22303E" }}>{item.amount}</td>
                <td>
                  <StatusPill status={item.status} />
                  {dupIds.has(item.id) ? <span className="dup-badge">Possible duplicate</span> : null}
                </td>
                <td>
                  <button type="button" className="billing-link" style={{ fontSize: 11 }} onClick={() => setPaymentId(item.id)}>{item.stripeId}</button>
                </td>
                <td>
                  <button type="button" className="admin-card-action" onClick={() => setPaymentId(item.id)}>View/Fix</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {billingCustomer ? (
        <div className="billing-drawer-bg" onClick={() => setCustomerKey(null)}>
          <aside className="billing-drawer" onClick={(event) => event.stopPropagation()}>
            <div className="adp-header">
              <div>
                <div style={{ color: "rgba(255,255,255,.6)", fontSize: 11, fontWeight: 600, letterSpacing: ".05em", textTransform: "uppercase" }}>Customer billing</div>
                <div style={{ color: "#fff", fontSize: 18, fontWeight: 700 }}>{billingCustomer.name}</div>
              </div>
              <button type="button" className="adp-close" onClick={() => setCustomerKey(null)}>✕</button>
            </div>
            <div className="adp-section">
              <div className="adp-row"><span className="adp-label">Plan</span><span className="adp-val">{billingCustomer.plan}</span></div>
              <div className="adp-row"><span className="adp-label">Card</span><span className="adp-val">{customerInvoices[0]?.card || (billingCustomer.stripeCustomerId ? "On file" : "—")}</span></div>
              <div className="adp-row"><span className="adp-label">Total paid</span><span className="adp-val">{(customerInvoices.filter((item) => item.status === "Paid").reduce((sum, item) => sum + parseAmountCents(item), 0) / 100).toLocaleString("en-US", { style: "currency", currency: "USD" })}</span></div>
            </div>
            <div className="adp-section">
              <div className="adp-section-title">Payments</div>
              {customerInvoices.map((item) => (
                <button key={item.id} type="button" className="billing-pay-row" onClick={() => { setCustomerKey(null); setPaymentId(item.id); }}>
                  <span>{item.date}</span><span>{item.amount}</span><span>{item.status}</span>
                </button>
              ))}
            </div>
            <div className="adp-section">
              <div className="adp-section-title">Billing tickets</div>
              {tickets.filter((ticket) => ticket.user_id === billingCustomer.id || ticket.customer_name === billingCustomer.name).length
                ? tickets.filter((ticket) => ticket.user_id === billingCustomer.id || ticket.customer_name === billingCustomer.name).map((ticket) => <div key={ticket.id} style={{ fontSize: 13, marginBottom: 6 }}>{ticketLabel(ticket.number)} · {ticket.subject}</div>)
                : <div style={{ fontSize: 13, color: "#8C8478" }}>No billing tickets</div>}
            </div>
            <div className="adp-section" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <button type="button" className="admin-dark-btn" onClick={() => { setCustomerKey(null); onViewAccount(billingCustomer); }}>View account</button>
              <button type="button" className="admin-card-action" onClick={() => {
                if (demo || !canCallBillingApi()) {
                  onToast("Practice card update link created");
                  return;
                }
                void runLive("/api/admin/billing/card-link", { userId: billingCustomer.id }, "Card update link created").then((result) => {
                  if (result?.url) window.open(String(result.url), "_blank", "noopener,noreferrer");
                });
              }}>Send card update link</button>
              <button type="button" className="admin-card-action" onClick={() => {
                if (demo || !canCallBillingApi()) {
                  onToast("Practice subscription will cancel at period end");
                  return;
                }
                void runLive("/api/admin/billing/cancel", { userId: billingCustomer.id }, "Subscription will cancel at period end");
              }}>Cancel subscription at period end</button>
            </div>
          </aside>
        </div>
      ) : null}

      {payment ? (
        <div className="billing-drawer-bg" onClick={() => { setPaymentId(null); setRefundOpen(false); }}>
          <aside className="billing-drawer" onClick={(event) => event.stopPropagation()}>
            <div className="adp-header">
              <div>
                <div style={{ color: "rgba(255,255,255,.6)", fontSize: 11, fontWeight: 600, letterSpacing: ".05em", textTransform: "uppercase" }}>Payment detail</div>
                <div style={{ color: "#fff", fontSize: 18, fontWeight: 700 }}>{payment.amount}</div>
              </div>
              <button type="button" className="adp-close" onClick={() => setPaymentId(null)}>✕</button>
            </div>
            <div className="adp-section">
              <div className="adp-row"><span className="adp-label">Customer</span><span className="adp-val">{payment.customer}</span></div>
              <div className="adp-row"><span className="adp-label">Plan</span><span className="adp-val">{payment.plan}</span></div>
              <div className="adp-row"><span className="adp-label">Status</span><span className="adp-val">{payment.status}</span></div>
              <div className="adp-row"><span className="adp-label">Card</span><span className="adp-val">{payment.card || "—"}</span></div>
              <div className="adp-row"><span className="adp-label">Stripe ID</span><span className="adp-val" style={{ fontSize: 11 }}>{payment.stripeId}</span></div>
              {dupIds.has(payment.id) ? <div className="dup-badge" style={{ marginTop: 8 }}>Possible duplicate charge for this customer</div> : null}
              {payment.status === "Failed" ? <div style={{ marginTop: 8, color: "#993C1D", fontSize: 13 }}>{payment.failureReason || "Payment failed"}</div> : null}
            </div>
            <div className="adp-section" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {payment.status === "Failed" ? (
                <button type="button" className="admin-dark-btn" onClick={() => {
                  if (demo || !canCallBillingApi()) {
                    onPracticeUpdate(payment.id, { status: "Paid", failureReason: undefined }, "Payment retried");
                    onToast("Practice payment retry succeeded");
                    return;
                  }
                  void runLive("/api/admin/billing/retry", { invoiceId: payment.id }, "Payment retry submitted");
                }}>Retry payment</button>
              ) : null}
              <button type="button" className="admin-card-action" onClick={() => {
                const customer = customers.find((item) => item.id === payment.customerId || item.name === payment.customer);
                if (demo || !canCallBillingApi()) {
                  onToast("Practice card update link created");
                  return;
                }
                if (!customer) {
                  onToast("Customer record not found");
                  return;
                }
                void runLive("/api/admin/billing/card-link", { userId: customer.id }, "Card update link created").then((result) => {
                  if (result?.url) window.open(String(result.url), "_blank", "noopener,noreferrer");
                });
              }}>Send card update link</button>
              <button type="button" className="admin-card-action" onClick={() => {
                if (demo || !canCallBillingApi()) {
                  onToast("Practice receipt ready");
                  return;
                }
                void runLive("/api/admin/billing/receipt", { invoiceId: payment.id }, "Receipt ready").then((result) => {
                  if (result?.url) window.open(String(result.url), "_blank", "noopener,noreferrer");
                });
              }}>Email receipt</button>
              {isSuperAdmin && payment.status === "Paid" ? (
                <button type="button" className="admin-card-action" onClick={() => setRefundOpen(true)}>Refund</button>
              ) : null}
              {payment.stripeId && !payment.stripeId.includes("...") ? (
                <a className="admin-card-action" href={`https://dashboard.stripe.com/test/invoices/${payment.stripeId}`} target="_blank" rel="noreferrer">Open in Stripe</a>
              ) : payment.stripeId ? (
                <a className="admin-card-action" href="https://dashboard.stripe.com/test/invoices" target="_blank" rel="noreferrer">Open in Stripe</a>
              ) : null}
            </div>
            <div className="adp-section">
              <div className="adp-section-title">History</div>
              {(payment.history ?? [{ at: payment.date, actor: "Stripe", action: payment.status }]).map((entry, index) => (
                <div key={index} style={{ fontSize: 13, marginBottom: 6 }}>{entry.at} · {entry.actor} · {entry.action}</div>
              ))}
            </div>
            <div className="adp-section">
              <div className="adp-section-title">Billing tickets</div>
              {tickets.filter((ticket) => ticket.customer_name === payment.customer).length
                ? tickets.filter((ticket) => ticket.customer_name === payment.customer).map((ticket) => <div key={ticket.id} style={{ fontSize: 13 }}>{ticketLabel(ticket.number)} · {ticket.subject}</div>)
                : <div style={{ fontSize: 13, color: "#8C8478" }}>No billing tickets</div>}
            </div>
          </aside>
        </div>
      ) : null}

      {refundOpen && payment ? (
        <RefundModal
          payment={payment}
          onClose={() => setRefundOpen(false)}
          onConfirm={async (amountCents, reason) => {
            const remaining = parseAmountCents(payment) - (payment.amountRefundedCents ?? 0);
            if (amountCents <= 0 || amountCents > remaining) {
              onToast("Refund must be greater than 0 and no more than the remaining amount.");
              return;
            }
            if (demo || !canCallBillingApi()) {
              const nextRefunded = (payment.amountRefundedCents ?? 0) + amountCents;
              onPracticeUpdate(payment.id, {
                amountRefundedCents: nextRefunded,
                status: nextRefunded >= parseAmountCents(payment) ? "Refunded" : payment.status,
              }, `Practice refund ${reason}`);
              setRefundOpen(false);
              onToast("Practice refund recorded");
              return;
            }
            const result = await runLive("/api/admin/billing/refund", { invoiceId: payment.id, amount_cents: amountCents, reason }, "Refund submitted");
            if (result) setRefundOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function RefundModal({
  payment,
  onClose,
  onConfirm,
}: {
  payment: AdminInvoice;
  onClose: () => void;
  onConfirm: (amountCents: number, reason: string) => Promise<void>;
}) {
  const remaining = parseAmountCents(payment) - (payment.amountRefundedCents ?? 0);
  const [mode, setMode] = useState<"full" | "partial">("full");
  const [partial, setPartial] = useState((remaining / 100).toFixed(2));
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  return (
    <ModalShell title="Refund payment" onClose={onClose}>
      <p style={{ fontSize: 13, color: "#8C8478", marginBottom: 12 }}>Remaining refundable amount: {(remaining / 100).toLocaleString("en-US", { style: "currency", currency: "USD" })}</p>
      <label style={{ display: "flex", gap: 8, fontSize: 13, marginBottom: 8 }}>
        <input type="radio" checked={mode === "full"} onChange={() => setMode("full")} /> Full refund
      </label>
      <label style={{ display: "flex", gap: 8, fontSize: 13, marginBottom: 8 }}>
        <input type="radio" checked={mode === "partial"} onChange={() => setMode("partial")} /> Partial refund
      </label>
      {mode === "partial" ? (
        <input className="adp-input" value={partial} onChange={(event) => setPartial(event.target.value)} placeholder="Amount" />
      ) : null}
      <textarea className="caf-textarea" style={{ marginTop: 8 }} placeholder="Reason" value={reason} onChange={(event) => setReason(event.target.value)} />
      {error ? <div className="aa-err">{error}</div> : null}
      <button
        type="button"
        className="login-btn"
        onClick={() => {
          const amountCents = mode === "full" ? remaining : Math.round(Number(partial) * 100);
          if (!reason.trim()) {
            setError("Add a refund reason.");
            return;
          }
          if (!Number.isFinite(amountCents) || amountCents <= 0 || amountCents > remaining) {
            setError("Enter an amount greater than 0 and no more than the remaining balance.");
            return;
          }
          void onConfirm(amountCents, reason.trim());
        }}
      >
        Issue refund
      </button>
    </ModalShell>
  );
}
