"use client";

import { FormEvent, useEffect, useState } from "react";
import { ModalShell, StatusPill } from "@/components/admin/admin-ui";
import type { AdminUser } from "@/lib/admin-store";
import { formatSupportTime, ticketLabel, type SavedReply, type SupportTicket } from "@/lib/support-types";

type Props = {
  ticket: SupportTicket;
  users: AdminUser[];
  savedReplies: SavedReply[];
  botOn: boolean;
  onClose: () => void;
  onAssign: (name: string) => void;
  onPriority: (priority: SupportTicket["priority"]) => void;
  onTopic: (topic: string) => void;
  onTags: (tags: string[]) => void;
  onTakeOver: () => void;
  onGiveToBot: () => void;
  onReply: (body: string, close: boolean) => void;
  onNote: (body: string) => void;
  onCloseTicket: (reason: string) => void;
  onReopen: () => void;
  onGrade: (messageId: string, grade: "good" | "needs_work") => void;
  onViewAccount: () => void;
  onViewBilling: () => void;
};

export function TicketPanel({
  ticket,
  users,
  savedReplies,
  botOn,
  onClose,
  onAssign,
  onPriority,
  onTopic,
  onTags,
  onTakeOver,
  onGiveToBot,
  onReply,
  onNote,
  onCloseTicket,
  onReopen,
  onGrade,
  onViewAccount,
  onViewBilling,
}: Props) {
  const [tab, setTab] = useState<"reply" | "note">("reply");
  const [reply, setReply] = useState("");
  const [note, setNote] = useState("");
  const [tagDraft, setTagDraft] = useState("");
  const [closeOpen, setCloseOpen] = useState(false);
  const [closeReason, setCloseReason] = useState("");

  useEffect(() => {
    setReply("");
    setNote("");
    setTab("reply");
  }, [ticket.id]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function submitReply(close: boolean) {
    if (!reply.trim()) return;
    onReply(reply.trim(), close);
    setReply("");
  }

  function submitNote(event: FormEvent) {
    event.preventDefault();
    if (!note.trim()) return;
    onNote(note.trim());
    setNote("");
  }

  return (
    <div id="admin-ticket-overlay" className="admin-detail-overlay open" onClick={onClose}>
      <div className="admin-detail-panel support-detail-panel" onClick={(event) => event.stopPropagation()}>
        <div className="adp-header">
          <div>
            <div className="adp-meta-row">
              <span className="adp-account-id">{ticketLabel(ticket.number)}</span>
              <StatusPill status={ticket.status} />
              <span className={ticket.priority === "High" ? "priority-high" : ticket.priority === "Low" ? "priority-low" : "priority-normal"}>{ticket.priority}</span>
              {ticket.needs_human ? <span className="needs-human-badge">Needs human</span> : <span className="bot-handling-badge">Bot handling</span>}
            </div>
            <div className="adp-name" style={{ fontSize: 18 }}>{ticket.subject}</div>
            <div className="adp-email">{ticket.customer_name} · {ticket.customer_type} · {formatSupportTime(ticket.created_at)}</div>
          </div>
          <button type="button" className="adp-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className="support-toolbar">
          <label>Assign
            <select className="adp-select" value={ticket.assigned_to || "Unassigned"} onChange={(event) => onAssign(event.target.value)}>
              <option>Unassigned</option>
              {users.map((user) => <option key={user.id}>{user.name}</option>)}
            </select>
          </label>
          <label>Priority
            <div className="support-priority-row">
              {(["High", "Normal", "Low"] as const).map((priority) => (
                <button key={priority} type="button" className={`adp-priority-btn ${ticket.priority === priority ? "sel" : ""} ${priority.toLowerCase()}`} onClick={() => onPriority(priority)}>
                  {priority}
                </button>
              ))}
            </div>
          </label>
          <label>Topic
            <input className="adp-input" value={ticket.topic} onChange={(event) => onTopic(event.target.value)} />
          </label>
          <div>
            <div className="adp-field-label">Tags</div>
            <div className="support-tag-row">
              {ticket.tags.map((tag) => (
                <span key={tag} className={tag === "Needs human" ? "needs-human-badge" : "support-tag"}>{tag}</span>
              ))}
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!tagDraft.trim()) return;
                onTags(Array.from(new Set([...ticket.tags, tagDraft.trim()])));
                setTagDraft("");
              }}
              style={{ display: "flex", gap: 6, marginTop: 6 }}
            >
              <input className="adp-input" placeholder="Add tag" value={tagDraft} onChange={(event) => setTagDraft(event.target.value)} />
              <button type="submit" className="adp-muted-btn">Add</button>
            </form>
          </div>
          <div className="support-action-row">
            <button type="button" className="admin-topbar-btn" onClick={onTakeOver}>Take over</button>
            <button type="button" className="adp-muted-btn" onClick={onGiveToBot} disabled={!botOn}>Give to bot</button>
            {ticket.user_id ? <button type="button" className="adp-muted-btn" onClick={onViewAccount}>View account</button> : null}
            <button type="button" className="adp-muted-btn" onClick={onViewBilling}>View billing</button>
            {ticket.status === "Closed" ? (
              <button type="button" className="adp-muted-btn" onClick={onReopen}>Reopen</button>
            ) : (
              <button type="button" className="adp-muted-btn" onClick={() => setCloseOpen(true)}>Close</button>
            )}
          </div>
          {ticket.handoff_reason ? <div className="support-handoff">Handoff: {ticket.handoff_reason}</div> : null}
        </div>

        <div className="adp-thread support-thread">
          {ticket.messages.map((message) => {
            if (message.author_type === "event") {
              return <div key={message.id} className="support-event">{message.body}</div>;
            }
            if (message.author_type === "note") {
              return (
                <div key={message.id} className="support-note">
                  <div className="support-note-label">Internal note · {message.author_name}</div>
                  <div>{message.body}</div>
                </div>
              );
            }
            const mine = message.author_type === "admin" || message.author_type === "bot";
            return (
              <div key={message.id} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "90%" }}>
                <div className={`msg-bubble-admin ${message.author_type === "customer" ? "from-customer" : message.author_type === "bot" ? "from-bot" : "from-admin"}`}>
                  {message.body}
                </div>
                <div className="support-msg-meta">
                  {message.author_type === "bot" ? "Toft Assistant (automated)" : message.author_name} · {formatSupportTime(message.created_at)}
                  {message.bot_grade ? ` · ${message.bot_grade === "good" ? "Good answer" : "Needs work"}` : ""}
                </div>
                {message.author_type === "bot" ? (
                  <div className="support-grade-row">
                    <button type="button" className={`support-grade-btn ${message.bot_grade === "good" ? "sel" : ""}`} onClick={() => onGrade(message.id, "good")}>Good answer</button>
                    <button type="button" className={`support-grade-btn ${message.bot_grade === "needs_work" ? "sel" : ""}`} onClick={() => onGrade(message.id, "needs_work")}>Needs work</button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="adp-reply">
          <div className="support-compose-tabs">
            <button type="button" className={tab === "reply" ? "sel" : ""} onClick={() => setTab("reply")}>Reply</button>
            <button type="button" className={tab === "note" ? "sel" : ""} onClick={() => setTab("note")}>Internal note</button>
          </div>
          {tab === "reply" ? (
            <>
              {savedReplies.length ? (
                <div className="support-saved-row">
                  {savedReplies.map((item) => (
                    <button key={item.id} type="button" className="support-saved-btn" onClick={() => setReply(item.body)}>{item.title}</button>
                  ))}
                </div>
              ) : null}
              <textarea className="adp-textarea" value={reply} onChange={(event) => setReply(event.target.value)} placeholder={`Reply to ${ticket.customer_name.split(" ")[0]}...`} />
              <div className="support-action-row">
                <button type="button" className="admin-topbar-btn" onClick={() => submitReply(false)}>Send</button>
                <button type="button" className="adp-resolve-send" onClick={() => submitReply(true)}>Send and close</button>
              </div>
            </>
          ) : (
            <form onSubmit={submitNote}>
              <textarea className="adp-textarea" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Internal note — never visible to the customer" />
              <button type="submit" className="adp-muted-btn" style={{ marginTop: 8 }}>Save note</button>
            </form>
          )}
        </div>
      </div>

      {closeOpen ? (
        <ModalShell title="Close ticket" onClose={() => setCloseOpen(false)}>
          <label className="admin-settings-label">Reason
            <input className="adp-input" value={closeReason} onChange={(event) => setCloseReason(event.target.value)} placeholder="Why is this ticket closed?" />
          </label>
          <button
            type="button"
            className="admin-topbar-btn"
            style={{ width: "100%" }}
            onClick={() => {
              if (!closeReason.trim()) return;
              onCloseTicket(closeReason.trim());
              setCloseOpen(false);
              setCloseReason("");
            }}
          >
            Close ticket
          </button>
        </ModalShell>
      ) : null}
    </div>
  );
}
