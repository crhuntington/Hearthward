"use client";

import { useEffect, useState } from "react";
import { firstName, type AdminTicket, type AdminUser } from "@/lib/admin-store";
import { StatusPill } from "@/components/admin/admin-ui";

type Props = {
  ticket: AdminTicket;
  users: AdminUser[];
  onClose: () => void;
  onAssign: (name: string) => void;
  onPriority: (priority: AdminTicket["priority"]) => void;
  onReply: (body: string, resolve: boolean) => void;
  onResolve: () => void;
  onSaveNotes: (notes: string) => void;
};

export function TicketPanel({ ticket, users, onClose, onAssign, onPriority, onReply, onResolve, onSaveNotes }: Props) {
  const [reply, setReply] = useState("");
  const [notes, setNotes] = useState(ticket.notes);

  useEffect(() => {
    setReply("");
    setNotes(ticket.notes);
  }, [ticket]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div id="admin-ticket-overlay" className="admin-detail-overlay open" onClick={onClose}>
      <div className="admin-detail-panel" onClick={(event) => event.stopPropagation()}>
        <div className="adp-header">
          <div>
            <div className="adp-meta-row">
              <span className="adp-account-id">{ticket.ticketId}</span>
              <StatusPill status={ticket.status} />
              <span className={ticket.priority === "High" ? "priority-high" : ticket.priority === "Low" ? "priority-low" : "priority-normal"}>{ticket.priority}</span>
            </div>
            <div className="adp-name" style={{ fontSize: 18 }}>{ticket.subject}</div>
            <div className="adp-email">{ticket.customerName} • {ticket.created}</div>
          </div>
          <button type="button" className="adp-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="adp-ticket-toolbar">
          <div style={{ fontSize: 12, color: "#8C8478" }}>Assign to:</div>
          <select className="adp-select" style={{ flex: 1, height: 32 }} value={ticket.assignedTo} onChange={(event) => onAssign(event.target.value)}>
            <option>Unassigned</option>
            {users.map((user) => <option key={user.id}>{user.name}</option>)}
          </select>
          <div style={{ fontSize: 12, color: "#8C8478" }}>Priority</div>
          <div style={{ display: "flex", gap: 6 }}>
            {(["High", "Normal", "Low"] as const).map((priority) => (
              <button
                key={priority}
                type="button"
                className={`adp-priority-btn ${ticket.priority === priority ? "sel" : ""} ${priority.toLowerCase()}`}
                onClick={() => onPriority(priority)}
              >
                {priority}
              </button>
            ))}
          </div>
        </div>
        <div className="adp-thread">
          {ticket.messages.map((message, index) => (
            <div key={index} style={{ alignSelf: message.from === "admin" ? "flex-end" : "flex-start" }}>
              <div className={`msg-bubble-admin ${message.from === "admin" ? "from-admin" : "from-customer"}`}>{message.body}</div>
              <div style={{ fontSize: 10, color: "#8C8478", marginTop: 4, textAlign: message.from === "admin" ? "right" : "left" }}>{message.author} • {message.at}</div>
            </div>
          ))}
        </div>
        <div className="adp-reply">
          <textarea
            className="adp-textarea"
            value={reply}
            onChange={(event) => setReply(event.target.value)}
            placeholder={`Reply to ${firstName(ticket.customerName)}...`}
          />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="admin-topbar-btn" style={{ flex: 1 }} onClick={() => { if (!reply.trim()) return; onReply(reply.trim(), false); setReply(""); }}>Send reply</button>
            <button type="button" className="adp-resolve-send" onClick={() => { if (!reply.trim()) return; onReply(reply.trim(), true); setReply(""); }}>Send & Resolve</button>
            <button type="button" className="adp-muted-btn" onClick={onResolve}>Mark Resolved</button>
          </div>
        </div>
        <div className="adp-notes">
          <div className="adp-section-title">Internal notes (not visible to customer)</div>
          <textarea className="adp-textarea" style={{ height: 60, background: "#fff" }} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Add internal note..." />
          <button type="button" className="adp-muted-btn" style={{ marginTop: 8 }} onClick={() => onSaveNotes(notes)}>Save notes</button>
        </div>
      </div>
    </div>
  );
}
