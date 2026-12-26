"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  createCustomerTicket,
  fetchCustomerTickets,
  replyCustomerTicket,
} from "@/lib/support-client";
import {
  formatSupportTime,
  ticketLabel,
  topicsForRole,
  type SupportTicket,
} from "@/lib/support-types";

type Props = {
  role: "homeowner" | "agent" | "lender";
  userId: string;
  name: string;
  email?: string | null;
  screen?: string;
};

export function HelpButton({ role, userId, name, email, screen }: Props) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [unread, setUnread] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const topics = topicsForRole(role);
  const [topic, setTopic] = useState(topics[0] ?? "Something else");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [preferHuman, setPreferHuman] = useState(false);
  const [attachment, setAttachment] = useState<string | null>(null);

  async function reload() {
    try {
      const data = await fetchCustomerTickets(userId, name);
      setTickets(data.tickets);
      setUnread(data.unread);
    } catch {
      setTickets([]);
      setUnread(0);
    }
  }

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    void reload();
    // Ticket lists reload when the signed-in customer changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, name]);

  const active = useMemo(() => tickets.find((item) => item.id === activeId) ?? null, [tickets, activeId]);

  async function openTicket(ticket: SupportTicket) {
    setActiveId(ticket.id);
    setComposing(false);
    setReply("");
    if (ticket.unread_for_customer) {
      await replyCustomerTicket(ticket.id, userId, { action: "mark_read" }).catch(() => undefined);
      await reload();
    }
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const ticket = await createCustomerTicket({
        userId,
        role,
        name,
        email,
        topic,
        subject,
        message,
        attachment_path: attachment,
        screen: screen ?? null,
        prefer_human: preferHuman,
      });
      setSubject("");
      setMessage("");
      setPreferHuman(false);
      setAttachment(null);
      setComposing(false);
      await reload();
      setActiveId(ticket.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send your question.");
    } finally {
      setBusy(false);
    }
  }

  async function onReply(event: FormEvent) {
    event.preventDefault();
    if (!active || !reply.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await replyCustomerTicket(active.id, userId, { message: reply.trim() });
      setReply("");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send reply.");
    } finally {
      setBusy(false);
    }
  }

  async function onFile(file: File | null) {
    if (!file) {
      setAttachment(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setAttachment(typeof reader.result === "string" ? reader.result : file.name);
    reader.readAsDataURL(file);
  }

  return (
    <>
      <button type="button" className="help-inline" aria-label="Help and support" onClick={() => { setOpen(true); void reload(); }}>
        ?
        {unread > 0 ? <span className="help-inline-badge">{unread}</span> : null}
      </button>
      {mounted && open ? createPortal(
        <div className="help-drawer-overlay" onClick={() => setOpen(false)}>
          <div className="help-drawer" onClick={(event) => event.stopPropagation()} role="dialog" aria-labelledby="help-drawer-title">
            <div className="help-drawer-header">
              <div>
                <div id="help-drawer-title" className="help-drawer-title">{active ? ticketLabel(active.number) : composing ? "New question" : "Help"}</div>
                <div className="help-drawer-sub">{active ? active.subject : "Ask Toft support a question"}</div>
              </div>
              <button type="button" className="adp-close" onClick={() => setOpen(false)} aria-label="Close">✕</button>
            </div>

            {!active && !composing ? (
              <div className="help-drawer-body">
                <button type="button" className="admin-topbar-btn" style={{ width: "100%", marginBottom: 12 }} onClick={() => setComposing(true)}>
                  New question
                </button>
                {tickets.length ? tickets.map((ticket) => (
                  <button key={ticket.id} type="button" className="help-ticket-row" onClick={() => void openTicket(ticket)}>
                    <div>
                      <div className="help-ticket-subject">{ticket.subject}</div>
                      <div className="help-ticket-meta">{ticketLabel(ticket.number)} · {ticket.status}{ticket.unread_for_customer ? " · New reply" : ""}</div>
                    </div>
                    <span>›</span>
                  </button>
                )) : <div className="help-empty">No questions yet. Send a new one and we will reply here.</div>}
              </div>
            ) : null}

            {composing ? (
              <form className="help-drawer-body" onSubmit={(event) => void onCreate(event)}>
                <label className="admin-settings-label">Topic
                  <select className="adp-select" value={topic} onChange={(event) => setTopic(event.target.value)}>
                    {topics.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
                <label className="admin-settings-label">Subject
                  <input className="adp-input" value={subject} onChange={(event) => setSubject(event.target.value)} required />
                </label>
                <label className="admin-settings-label">Message
                  <textarea className="adp-textarea" value={message} onChange={(event) => setMessage(event.target.value)} required />
                </label>
                <label className="admin-settings-label">Screenshot (optional)
                  <input type="file" accept="image/*" onChange={(event) => void onFile(event.target.files?.[0] ?? null)} />
                </label>
                <label className="help-check">
                  <input type="checkbox" checked={preferHuman} onChange={(event) => setPreferHuman(event.target.checked)} />
                  I&apos;d rather talk to a person
                </label>
                {error ? <div className="aa-err">{error}</div> : null}
                <div className="help-actions">
                  <button type="button" className="adp-muted-btn" onClick={() => setComposing(false)}>Back</button>
                  <button type="submit" className="admin-topbar-btn" disabled={busy}>{busy ? "Sending…" : "Send"}</button>
                </div>
              </form>
            ) : null}

            {active ? (
              <div className="help-drawer-body">
                <button type="button" className="adp-muted-btn" style={{ marginBottom: 12 }} onClick={() => setActiveId(null)}>Back to questions</button>
                <div className="help-thread">
                  {active.messages.map((item) => (
                    <div key={item.id} className={`help-bubble ${item.author_type === "customer" ? "from-customer" : item.author_type === "bot" ? "from-bot" : "from-admin"}`}>
                      <div>{item.body}</div>
                      <div className="help-bubble-meta">{item.author_type === "bot" ? "Toft Assistant (automated)" : item.author_name} · {formatSupportTime(item.created_at)}</div>
                    </div>
                  ))}
                </div>
                {active.status !== "Closed" ? (
                  <>
                    <button type="button" className="login-help-btn" onClick={() => void replyCustomerTicket(active.id, userId, { action: "request_human" }).then(() => reload())}>
                      I&apos;d like to talk to a person
                    </button>
                    <form onSubmit={(event) => void onReply(event)}>
                      <textarea className="adp-textarea" value={reply} onChange={(event) => setReply(event.target.value)} placeholder="Write a reply..." />
                      {error ? <div className="aa-err">{error}</div> : null}
                      <button type="submit" className="admin-topbar-btn" style={{ width: "100%", marginTop: 8 }} disabled={busy}>Send reply</button>
                    </form>
                  </>
                ) : (
                  <div className="help-rate">
                    <div style={{ fontWeight: 600, marginBottom: 8 }}>Did this solve it?</div>
                    {active.rating ? (
                      <div className="help-ticket-meta">Thanks — you answered {active.rating === "yes" ? "Yes" : "No"}.</div>
                    ) : (
                      <div className="help-actions">
                        <button type="button" className="admin-topbar-btn" onClick={() => void replyCustomerTicket(active.id, userId, { action: "rate", rating: "yes" }).then(() => reload())}>Yes</button>
                        <button type="button" className="adp-muted-btn" onClick={() => void replyCustomerTicket(active.id, userId, { action: "rate", rating: "no" }).then(() => reload())}>No</button>
                      </div>
                    )}
                    <form onSubmit={(event) => void onReply(event)} style={{ marginTop: 12 }}>
                      <textarea className="adp-textarea" value={reply} onChange={(event) => setReply(event.target.value)} placeholder="Reply to reopen this question..." />
                      <button type="submit" className="admin-topbar-btn" style={{ width: "100%", marginTop: 8 }} disabled={busy}>Send reply</button>
                    </form>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
