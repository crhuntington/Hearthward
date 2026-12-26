"use client";

import { FormEvent, useMemo, useState } from "react";
import { TicketPanel } from "@/components/admin/TicketPanel";
import { Avatar, ModalShell, StatusPill, avatarColor } from "@/components/admin/admin-ui";
import type { AdminCustomer, AdminUser } from "@/lib/admin-store";
import {
  createAdminTicket,
  gradeBotMessage,
  patchAdminTicket,
  postAdminTicketMessage,
} from "@/lib/support-client";
import { formatSupportTime, ticketLabel, type SupportSettings, type SupportTicket } from "@/lib/support-types";

type View = "needs_human" | "bot" | "overdue" | "open" | "closed";

type Props = {
  tickets: SupportTicket[];
  settings: SupportSettings;
  tags: string[];
  users: AdminUser[];
  customers: AdminCustomer[];
  adminName: string;
  ticketId: string | null;
  onTicketId: (id: string | null) => void;
  onReload: () => Promise<void> | void;
  onToast: (value: string) => void;
  onViewAccount: (customerId: string) => void;
  onViewBilling: (name: string) => void;
  addOpen: boolean;
  onAddOpen: (open: boolean) => void;
};

function isOpen(ticket: SupportTicket) {
  return ticket.status !== "Closed";
}

function sortTickets(list: SupportTicket[]) {
  return [...list].sort((a, b) => {
    const overdue = Number(Boolean(b.overdue)) - Number(Boolean(a.overdue));
    if (overdue) return overdue;
    const high = Number(b.priority === "High") - Number(a.priority === "High");
    if (high) return high;
    return new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime();
  });
}

export function supportCounts(tickets: SupportTicket[]) {
  return {
    needsHuman: tickets.filter((ticket) => isOpen(ticket) && ticket.needs_human).length,
    bot: tickets.filter((ticket) => isOpen(ticket) && !ticket.needs_human).length,
    overdue: tickets.filter((ticket) => isOpen(ticket) && ticket.overdue).length,
    open: tickets.filter(isOpen).length,
    closed: tickets.filter((ticket) => ticket.status === "Closed").length,
  };
}

export function SupportTab({
  tickets,
  settings,
  tags,
  users,
  customers,
  adminName,
  ticketId,
  onTicketId,
  onReload,
  onToast,
  onViewAccount,
  onViewBilling,
  addOpen,
  onAddOpen,
}: Props) {
  const [view, setView] = useState<View>("needs_human");
  const [search, setSearch] = useState("");
  const [assigned, setAssigned] = useState("Everyone's");
  const [type, setType] = useState("All Types");
  const [priority, setPriority] = useState("All Priorities");
  const [tag, setTag] = useState("All Tags");
  const counts = supportCounts(tickets);
  const ticket = tickets.find((item) => item.id === ticketId) ?? null;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortTickets(tickets.filter((item) => {
      if (view === "needs_human" && !(isOpen(item) && item.needs_human)) return false;
      if (view === "bot" && !(isOpen(item) && !item.needs_human)) return false;
      if (view === "overdue" && !(isOpen(item) && item.overdue)) return false;
      if (view === "open" && !isOpen(item)) return false;
      if (view === "closed" && item.status !== "Closed") return false;
      if (assigned === "Assigned to me" && item.assigned_to !== adminName) return false;
      if (assigned === "Unassigned" && item.assigned_to) return false;
      if (type !== "All Types" && item.customer_type !== type) return false;
      if (priority !== "All Priorities" && item.priority !== priority) return false;
      if (tag !== "All Tags" && !item.tags.includes(tag)) return false;
      if (q) {
        const hay = `${item.subject} ${item.customer_name} ${ticketLabel(item.number)} ${item.messages.map((message) => message.body).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }));
  }, [tickets, view, search, assigned, type, priority, tag, adminName]);

  async function run(action: () => Promise<unknown>, toast: string) {
    try {
      await action();
      await onReload();
      onToast(toast);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Unable to update ticket");
    }
  }

  return (
    <div className="admin-tab-view active">
      <div className="support-view-grid">
        {([
          ["needs_human", "Needs human", counts.needsHuman],
          ["bot", "Bot handling", counts.bot],
          ["overdue", "Overdue", counts.overdue],
          ["open", "All open", counts.open],
          ["closed", "Closed", counts.closed],
        ] as const).map(([id, label, count]) => (
          <button key={id} type="button" className={`admin-stat-card support-view-card ${view === id ? "sel" : ""}`} onClick={() => setView(id)}>
            <div className="admin-stat-label">{label}</div>
            <div className="admin-stat-val">{count}</div>
          </button>
        ))}
      </div>
      <div className="admin-filter-row support-filter-row">
        <input className="admin-search" placeholder="Search subject, customer, ticket # or message..." value={search} onChange={(event) => setSearch(event.target.value)} />
        <select className="admin-select" value={assigned} onChange={(event) => setAssigned(event.target.value)}>
          <option>Everyone&apos;s</option>
          <option>Assigned to me</option>
          <option>Unassigned</option>
        </select>
        <select className="admin-select" value={type} onChange={(event) => setType(event.target.value)}>
          <option>All Types</option>
          <option>Homeowner</option>
          <option>Agent</option>
          <option>Lender</option>
          <option>Guest</option>
        </select>
        <select className="admin-select" value={priority} onChange={(event) => setPriority(event.target.value)}>
          <option>All Priorities</option>
          <option>High</option>
          <option>Normal</option>
          <option>Low</option>
        </select>
        <select className="admin-select" value={tag} onChange={(event) => setTag(event.target.value)}>
          <option>All Tags</option>
          {tags.map((item) => <option key={item}>{item}</option>)}
        </select>
        <button type="button" className="admin-topbar-btn" onClick={() => onAddOpen(true)}>+ New ticket</button>
      </div>
      <div className="admin-card" style={{ overflowX: "auto" }}>
        <table className="client-table">
          <thead><tr><th>Ticket</th><th>Customer</th><th>Subject</th><th>Status</th><th>Priority</th><th>Assigned</th><th>Updated</th></tr></thead>
          <tbody>
            {filtered.length ? filtered.map((item) => (
              <tr key={item.id} onClick={() => onTicketId(item.id)}>
                <td data-label="Ticket" style={{ fontSize: 12, fontWeight: 600, color: "#8C8478" }}>{ticketLabel(item.number)}</td>
                <td data-label="Customer">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Avatar name={item.customer_name} size={28} color={avatarColor(item.customer_name)} />
                    <div>
                      <div className="client-name">{item.customer_name}</div>
                      <div style={{ fontSize: 11, color: "#8C8478" }}>{item.customer_type}</div>
                    </div>
                  </div>
                </td>
                <td data-label="Subject" style={{ fontSize: 13, color: "#22303E" }}>
                  {item.subject}
                  {item.needs_human ? <span className="needs-human-badge" style={{ marginLeft: 6 }}>Needs human</span> : null}
                  {item.overdue ? <span className="priority-high" style={{ marginLeft: 6 }}>Overdue</span> : null}
                </td>
                <td data-label="Status"><StatusPill status={item.status} /></td>
                <td data-label="Priority"><span className={item.priority === "High" ? "priority-high" : item.priority === "Low" ? "priority-low" : "priority-normal"}>{item.priority}</span></td>
                <td data-label="Assigned" style={{ fontSize: 12, color: item.assigned_to ? "#22303E" : "#8C8478" }}>{item.assigned_to || "Unassigned"}</td>
                <td data-label="Updated" style={{ fontSize: 12, color: "#8C8478" }}>{formatSupportTime(item.updated_at)}</td>
              </tr>
            )) : (
              <tr><td colSpan={7} style={{ textAlign: "center", padding: 36, color: "#6F685E", fontSize: 13 }}>No tickets match.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {ticket ? (
        <TicketPanel
          ticket={ticket}
          users={users}
          savedReplies={settings.saved_replies}
          botOn={settings.bot_on}
          onClose={() => onTicketId(null)}
          onAssign={(name) => void run(() => patchAdminTicket(ticket.id, { action: "assign", assigned_to: name }), `Assigned to ${name}`)}
          onPriority={(next) => void run(() => patchAdminTicket(ticket.id, { action: "priority", priority: next }), "Priority updated")}
          onTopic={(topic) => void run(() => patchAdminTicket(ticket.id, { action: "topic", topic }), "Topic updated")}
          onTags={(next) => void run(() => patchAdminTicket(ticket.id, { action: "tags", tags: next }), "Tags updated")}
          onTakeOver={() => void run(() => patchAdminTicket(ticket.id, { action: "take_over", assigned_to: adminName }), "Took over ticket")}
          onGiveToBot={() => void run(() => patchAdminTicket(ticket.id, { action: "give_to_bot" }), "Given to bot")}
          onReply={(body, close) => void run(() => postAdminTicketMessage(ticket.id, { body, close }, adminName), close ? "Reply sent and closed" : "Reply sent")}
          onNote={(body) => void run(() => postAdminTicketMessage(ticket.id, { body, kind: "note" }, adminName), "Internal note saved")}
          onCloseTicket={(reason) => void run(() => patchAdminTicket(ticket.id, { action: "close", close_reason: reason }), "Ticket closed")}
          onReopen={() => void run(() => patchAdminTicket(ticket.id, { action: "reopen" }), "Ticket reopened")}
          onGrade={(messageId, grade) => void run(() => gradeBotMessage(messageId, grade), grade === "good" ? "Marked good answer" : "Marked needs work")}
          onViewAccount={() => { if (ticket.user_id) onViewAccount(ticket.user_id); }}
          onViewBilling={() => onViewBilling(ticket.customer_name)}
        />
      ) : null}

      {addOpen ? (
        <NewTicketModal
          customers={customers}
          onClose={() => onAddOpen(false)}
          onSave={(draft) => {
            void run(async () => {
              const created = await createAdminTicket({ ...draft, adminName });
              onTicketId(created.id);
              onAddOpen(false);
            }, "Ticket created");
          }}
        />
      ) : null}
    </div>
  );
}

function NewTicketModal({
  customers,
  onClose,
  onSave,
}: {
  customers: AdminCustomer[];
  onClose: () => void;
  onSave: (draft: { customerId?: string; customerName: string; customerType: SupportTicket["customer_type"]; subject: string; topic: string; message: string; priority: SupportTicket["priority"] }) => void;
}) {
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? "");
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("Account");
  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState<SupportTicket["priority"]>("Normal");
  const owner = customers.find((item) => item.id === customerId);
  return (
    <ModalShell title="New ticket" onClose={onClose}>
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          onSave({
            customerId: owner?.id,
            customerName: owner?.name ?? "Customer",
            customerType: owner?.role === "agent" ? "Agent" : owner?.role === "lender" ? "Lender" : "Homeowner",
            subject,
            topic,
            message: message || subject,
            priority,
          });
        }}
      >
        <select className="adp-select" style={{ marginBottom: 8 }} value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
          {customers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <input className="adp-input" style={{ marginBottom: 8 }} placeholder="Subject" value={subject} onChange={(event) => setSubject(event.target.value)} required />
        <input className="adp-input" style={{ marginBottom: 8 }} placeholder="Topic" value={topic} onChange={(event) => setTopic(event.target.value)} />
        <textarea className="adp-textarea" style={{ marginBottom: 8 }} placeholder="Message" value={message} onChange={(event) => setMessage(event.target.value)} />
        <select className="adp-select" style={{ marginBottom: 12 }} value={priority} onChange={(event) => setPriority(event.target.value as SupportTicket["priority"])}>
          <option>High</option>
          <option>Normal</option>
          <option>Low</option>
        </select>
        <button type="submit" className="admin-topbar-btn" style={{ width: "100%" }}>Create ticket</button>
      </form>
    </ModalShell>
  );
}
