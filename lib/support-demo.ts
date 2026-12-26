import { evaluateTriage, ticketIsOverdue } from "@/lib/support-triage";
import {
  BOT_AUTHOR_NAME,
  DEFAULT_HANDOFF_RULES,
  DEFAULT_REPLY_TARGETS,
  DEFAULT_SAVED_REPLIES,
  DEFAULT_SUPPORT_EMAIL,
  NEEDS_HUMAN_TAG,
  customerTypeForRole,
  isCustomerVisible,
  type CustomerType,
  type SupportMessage,
  type SupportPriority,
  type SupportSettings,
  type SupportStatus,
  type SupportTicket,
} from "@/lib/support-types";

const STORE_KEY = "toft.support.demo.v1";

type DemoSupportState = {
  tickets: SupportTicket[];
  settings: SupportSettings;
  tags: string[];
  nextNumber: number;
};

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

function msg(
  ticketId: string,
  author_type: SupportMessage["author_type"],
  author_name: string,
  body: string,
  hours: number,
  extra?: Partial<SupportMessage>,
): SupportMessage {
  return {
    id: `${ticketId}-${author_type}-${hours}`,
    ticket_id: ticketId,
    author_type,
    author_id: null,
    author_name,
    body,
    attachment_path: null,
    bot_grade: extra?.bot_grade ?? null,
    created_at: hoursAgo(hours),
  };
}

function seedSettings(): SupportSettings {
  return {
    id: "default",
    bot_on: false,
    handoff_rules: { ...DEFAULT_HANDOFF_RULES },
    support_email: DEFAULT_SUPPORT_EMAIL,
    reply_targets: { ...DEFAULT_REPLY_TARGETS },
    saved_replies: [...DEFAULT_SAVED_REPLIES],
    updated_at: new Date().toISOString(),
  };
}

function seedTickets(): SupportTicket[] {
  return [
    {
      id: "t289",
      number: 289,
      user_id: "demo-homeowner",
      guest_name: null,
      guest_email: null,
      customer_type: "Homeowner",
      customer_name: "Sarah Chen",
      customer_email: "sarah@email.com",
      subject: "Can't see my agent's profile",
      topic: "Home & systems",
      priority: "High",
      status: "Open",
      assigned_to: null,
      needs_human: true,
      handoff_reason: "Support bot is off",
      screen: "Home",
      rating: null,
      unread_for_customer: true,
      created_at: hoursAgo(6),
      updated_at: hoursAgo(5),
      closed_at: null,
      close_reason: null,
      tags: [NEEDS_HUMAN_TAG],
      messages: [
        msg("t289", "customer", "Sarah Chen", "Hi, I linked my real estate agent Rylar Masco but I can't see his profile card on my home screen. It just shows a placeholder. Can you help?", 6),
        msg("t289", "admin", "Alex Rivera", "Hi Sarah! Thanks for reaching out. Can you try logging out and back in? If that doesn't work, try going to Profile → scroll to Real Estate Agent → disconnect and reconnect using Rylar's agent code.", 5),
        msg("t289", "event", "System", "Needs human: Support bot is off", 6),
      ],
    },
    {
      id: "t288",
      number: 288,
      user_id: "demo-agent",
      guest_name: null,
      guest_email: null,
      customer_type: "Agent",
      customer_name: "Rylar Masco",
      customer_email: "rylar@mascorealty.com",
      subject: "Billing question — double charged",
      topic: "Billing",
      priority: "High",
      status: "Open",
      assigned_to: "Alex Rivera",
      needs_human: true,
      handoff_reason: "Billing or refunds",
      screen: "Subscription",
      rating: null,
      unread_for_customer: false,
      created_at: hoursAgo(8),
      updated_at: hoursAgo(8),
      closed_at: null,
      close_reason: null,
      tags: [NEEDS_HUMAN_TAG, "Billing"],
      messages: [
        msg("t288", "customer", "Rylar Masco", "I was charged twice this month. Can I get a refund?", 8),
        msg("t288", "event", "System", "Needs human: Billing or refunds", 8),
      ],
    },
    {
      id: "t287",
      number: 287,
      user_id: "demo-ho-jl",
      guest_name: null,
      guest_email: null,
      customer_type: "Homeowner",
      customer_name: "Jennifer Liu",
      customer_email: "jliu@email.com",
      subject: "App crashing on maintenance tab",
      topic: "Maintenance",
      priority: "Normal",
      status: "Waiting on customer",
      assigned_to: "Casey Thompson",
      needs_human: true,
      handoff_reason: "Support bot is off",
      screen: "Maintenance",
      rating: null,
      unread_for_customer: false,
      created_at: hoursAgo(26),
      updated_at: hoursAgo(4),
      closed_at: null,
      close_reason: null,
      tags: [NEEDS_HUMAN_TAG],
      messages: [
        msg("t287", "customer", "Jennifer Liu", "The maintenance tab crashes when I open a system.", 26),
        msg("t287", "bot", BOT_AUTHOR_NAME, "Sorry about that. Try refreshing the Maintenance tab, then open the system again. If it still crashes, a person on our team can take a look.", 20),
        msg("t287", "note", "Casey Thompson", "Reproduced on iOS 18.", 5),
        msg("t287", "admin", "Casey Thompson", "Thanks Jennifer — we reproduced this and are looking at a fix. Can you confirm which phone you're using?", 4),
        msg("t287", "event", "System", "Needs human: Support bot is off", 26),
      ],
    },
    {
      id: "t286",
      number: 286,
      user_id: "demo-lender",
      guest_name: null,
      guest_email: null,
      customer_type: "Lender",
      customer_name: "Rachel Barnes",
      customer_email: "rachel@firstnational.com",
      subject: "How do I export my client list?",
      topic: "Portfolio",
      priority: "Normal",
      status: "Open",
      assigned_to: "Casey Thompson",
      needs_human: true,
      handoff_reason: "Customer asked for a person",
      screen: "Clients",
      rating: null,
      unread_for_customer: true,
      created_at: hoursAgo(30),
      updated_at: hoursAgo(2),
      closed_at: null,
      close_reason: null,
      tags: [NEEDS_HUMAN_TAG],
      messages: [
        msg("t286", "customer", "Rachel Barnes", "Where is CSV export? I'd like to talk to a person.", 30),
        msg("t286", "admin", "Casey Thompson", "Open Clients, then use Export CSV at the top of the list. Happy to walk you through it.", 2),
        msg("t286", "event", "System", "Needs human: Customer asked for a person", 30),
      ],
    },
    {
      id: "t285",
      number: 285,
      user_id: "demo-ho-mr",
      guest_name: null,
      guest_email: null,
      customer_type: "Homeowner",
      customer_name: "Mike Rodriguez",
      customer_email: "mike@email.com",
      subject: "Wrong home value showing",
      topic: "Value & mortgage",
      priority: "Low",
      status: "Closed",
      assigned_to: "Alex Rivera",
      needs_human: true,
      handoff_reason: "Support bot is off",
      screen: "Value",
      rating: null,
      unread_for_customer: false,
      created_at: hoursAgo(72),
      updated_at: hoursAgo(48),
      closed_at: hoursAgo(48),
      close_reason: "Value refreshed after market update",
      tags: [NEEDS_HUMAN_TAG],
      messages: [
        msg("t285", "customer", "Mike Rodriguez", "Value looks too low.", 72),
        msg("t285", "bot", BOT_AUTHOR_NAME, "Home values refresh from the latest market data. Pull down on the Value tab to refresh, and the estimate should update.", 70),
        msg("t285", "event", "System", "Closed: Value refreshed after market update", 48),
      ],
    },
    {
      id: "t290",
      number: 290,
      user_id: null,
      guest_name: "Jamie Guest",
      guest_email: "jamie@email.com",
      customer_type: "Guest",
      customer_name: "Jamie Guest",
      customer_email: "jamie@email.com",
      subject: "Need help logging in",
      topic: "Login",
      priority: "High",
      status: "Open",
      assigned_to: null,
      needs_human: true,
      handoff_reason: "Login or security",
      screen: "Login",
      rating: null,
      unread_for_customer: false,
      created_at: hoursAgo(1),
      updated_at: hoursAgo(1),
      closed_at: null,
      close_reason: null,
      tags: [NEEDS_HUMAN_TAG],
      messages: [
        msg("t290", "customer", "Jamie Guest", "I never got the password email and I can't sign in.", 1),
        msg("t290", "event", "System", "Needs human: Login or security", 1),
      ],
    },
  ];
}

function seedState(): DemoSupportState {
  return {
    tickets: seedTickets(),
    settings: seedSettings(),
    tags: [NEEDS_HUMAN_TAG, "Billing", "Login"],
    nextNumber: 291,
  };
}

function readState(): DemoSupportState {
  if (typeof window === "undefined") return seedState();
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) {
      const seeded = seedState();
      window.localStorage.setItem(STORE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as DemoSupportState;
    if (!Array.isArray(parsed.tickets) || !parsed.settings) {
      const seeded = seedState();
      window.localStorage.setItem(STORE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    parsed.settings.bot_on = Boolean(parsed.settings.bot_on);
    return parsed;
  } catch {
    return seedState();
  }
}

function writeState(state: DemoSupportState) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORE_KEY, JSON.stringify(state));
}

function withOverdue(ticket: SupportTicket, settings: SupportSettings): SupportTicket {
  const lastVisible = [...ticket.messages].reverse().find((item) => isCustomerVisible(item.author_type));
  return {
    ...ticket,
    overdue: ticketIsOverdue({
      status: ticket.status,
      priority: ticket.priority,
      updatedAt: ticket.updated_at,
      createdAt: ticket.created_at,
      lastAuthorType: lastVisible?.author_type ?? "customer",
      targets: settings.reply_targets,
    }),
  };
}

function visibleForCustomer(ticket: SupportTicket): SupportTicket {
  return {
    ...ticket,
    messages: ticket.messages.filter((item) => isCustomerVisible(item.author_type)),
  };
}

export function loadDemoSupport(): DemoSupportState {
  const state = readState();
  return {
    ...state,
    tickets: state.tickets.map((ticket) => withOverdue(ticket, state.settings)),
  };
}

export function demoCustomerTickets(userId: string, name: string): { tickets: SupportTicket[]; unread: number } {
  const state = loadDemoSupport();
  const tickets = state.tickets
    .filter((ticket) => ticket.user_id === userId || ticket.customer_name === name)
    .map(visibleForCustomer);
  return { tickets, unread: tickets.filter((ticket) => ticket.unread_for_customer).length };
}

function mutate(mutator: (state: DemoSupportState) => DemoSupportState): DemoSupportState {
  const next = mutator(readState());
  writeState(next);
  return loadDemoSupport();
}

function touch(ticket: SupportTicket, patch: Partial<SupportTicket>): SupportTicket {
  return { ...ticket, ...patch, updated_at: new Date().toISOString() };
}

function addMessage(ticket: SupportTicket, message: Omit<SupportMessage, "id" | "ticket_id" | "created_at" | "attachment_path" | "bot_grade" | "author_id"> & Partial<SupportMessage>): SupportTicket {
  const next: SupportMessage = {
    id: `m-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    ticket_id: ticket.id,
    author_id: message.author_id ?? null,
    attachment_path: message.attachment_path ?? null,
    bot_grade: message.bot_grade ?? null,
    created_at: new Date().toISOString(),
    author_type: message.author_type,
    author_name: message.author_name ?? null,
    body: message.body,
  };
  return { ...ticket, messages: [...ticket.messages, next] };
}

function tagNeedsHuman(ticket: SupportTicket, reason: string): SupportTicket {
  const tags = ticket.tags.includes(NEEDS_HUMAN_TAG) ? ticket.tags : [...ticket.tags, NEEDS_HUMAN_TAG];
  return addMessage(touch(ticket, { needs_human: true, handoff_reason: reason, tags }), {
    author_type: "event",
    author_name: "System",
    body: `Needs human: ${reason}`,
  });
}

export function demoCreateCustomerTicket(input: {
  userId: string;
  role: string;
  name: string;
  email?: string | null;
  topic: string;
  subject: string;
  message: string;
  attachmentPath?: string | null;
  screen?: string | null;
  preferHuman?: boolean;
}): SupportTicket {
  const state = mutate((current) => {
    const triage = evaluateTriage({
      topic: input.topic,
      subject: input.subject,
      message: input.message,
      preferHuman: input.preferHuman,
      botOn: current.settings.bot_on,
      rules: current.settings.handoff_rules,
    });
    const id = `t-${Date.now()}`;
    let ticket: SupportTicket = {
      id,
      number: current.nextNumber,
      user_id: input.userId,
      guest_name: null,
      guest_email: null,
      customer_type: customerTypeForRole(input.role),
      customer_name: input.name,
      customer_email: input.email ?? null,
      subject: input.subject,
      topic: input.topic,
      priority: triage.priority ?? "Normal",
      status: "Open",
      assigned_to: null,
      needs_human: triage.needsHuman,
      handoff_reason: triage.handoffReason,
      screen: input.screen ?? null,
      rating: null,
      unread_for_customer: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      closed_at: null,
      close_reason: null,
      tags: triage.needsHuman ? [NEEDS_HUMAN_TAG] : [],
      messages: [],
    };
    ticket = addMessage(ticket, {
      author_type: "customer",
      author_name: input.name,
      body: input.message,
      attachment_path: input.attachmentPath ?? null,
    });
    if (triage.needsHuman) {
      ticket = addMessage(ticket, { author_type: "event", author_name: "System", body: `Needs human: ${triage.handoffReason}` });
    }
    return { ...current, tickets: [ticket, ...current.tickets], nextNumber: current.nextNumber + 1 };
  });
  return visibleForCustomer(state.tickets[0]);
}

export function demoCustomerReply(ticketId: string, userId: string, message: string): SupportTicket | null {
  let found: SupportTicket | null = null;
  mutate((current) => ({
    ...current,
    tickets: current.tickets.map((ticket) => {
      if (ticket.id !== ticketId || ticket.user_id !== userId) return ticket;
      const reopen = ticket.status === "Closed";
      let next = addMessage(touch(ticket, { status: "Open", closed_at: reopen ? null : ticket.closed_at, close_reason: reopen ? null : ticket.close_reason, unread_for_customer: false }), {
        author_type: "customer",
        author_name: ticket.customer_name,
        body: message,
      });
      if (reopen) next = addMessage(next, { author_type: "event", author_name: "System", body: "Ticket reopened by customer reply" });
      if (!current.settings.bot_on) next = tagNeedsHuman(next, "Support bot is off");
      found = next;
      return next;
    }),
  }));
  return found ? visibleForCustomer(found) : null;
}

export function demoRequestHuman(ticketId: string, userId: string): SupportTicket | null {
  let found: SupportTicket | null = null;
  mutate((current) => ({
    ...current,
    tickets: current.tickets.map((ticket) => {
      if (ticket.id !== ticketId || ticket.user_id !== userId) return ticket;
      found = tagNeedsHuman(touch(ticket, { status: ticket.status === "Closed" ? "Open" : ticket.status }), "Customer asked for a person");
      return found;
    }),
  }));
  return found ? visibleForCustomer(found) : null;
}

export function demoRateTicket(ticketId: string, userId: string, rating: "yes" | "no"): SupportTicket | null {
  let found: SupportTicket | null = null;
  mutate((current) => ({
    ...current,
    tickets: current.tickets.map((ticket) => {
      if (ticket.id !== ticketId || ticket.user_id !== userId) return ticket;
      let next = touch(ticket, { rating });
      if (rating === "no" && current.settings.handoff_rules.unsolved) {
        next = tagNeedsHuman(touch(next, { status: "Open", closed_at: null, close_reason: null }), "Bot's answer didn't solve it");
      }
      found = next;
      return next;
    }),
  }));
  return found ? visibleForCustomer(found) : null;
}

export function demoMarkRead(ticketId: string, userId: string) {
  mutate((current) => ({
    ...current,
    tickets: current.tickets.map((ticket) => (ticket.id === ticketId && ticket.user_id === userId ? { ...ticket, unread_for_customer: false } : ticket)),
  }));
}

export function demoCreateGuestTicket(input: { name: string; email: string; message: string }) {
  mutate((current) => {
    const id = `t-${Date.now()}`;
    let ticket: SupportTicket = {
      id,
      number: current.nextNumber,
      user_id: null,
      guest_name: input.name,
      guest_email: input.email,
      customer_type: "Guest",
      customer_name: input.name,
      customer_email: input.email,
      subject: "Need help logging in",
      topic: "Login",
      priority: "High",
      status: "Open",
      assigned_to: null,
      needs_human: true,
      handoff_reason: "Login or security",
      screen: "Login",
      rating: null,
      unread_for_customer: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      closed_at: null,
      close_reason: null,
      tags: [NEEDS_HUMAN_TAG],
      messages: [],
    };
    ticket = addMessage(ticket, { author_type: "customer", author_name: input.name, body: input.message });
    ticket = addMessage(ticket, { author_type: "event", author_name: "System", body: "Needs human: Login or security" });
    return { ...current, tickets: [ticket, ...current.tickets], nextNumber: current.nextNumber + 1 };
  });
}

export function demoAdminCreateTicket(input: {
  customerId?: string;
  customerName: string;
  customerType: CustomerType;
  subject: string;
  topic: string;
  message: string;
  priority: SupportPriority;
  adminName: string;
}): SupportTicket {
  const state = mutate((current) => {
    const id = `t-${Date.now()}`;
    let ticket: SupportTicket = {
      id,
      number: current.nextNumber,
      user_id: input.customerId ?? null,
      guest_name: input.customerType === "Guest" ? input.customerName : null,
      guest_email: null,
      customer_type: input.customerType,
      customer_name: input.customerName,
      customer_email: null,
      subject: input.subject,
      topic: input.topic,
      priority: input.priority,
      status: "Open",
      assigned_to: null,
      needs_human: true,
      handoff_reason: current.settings.bot_on ? "Created by admin" : "Support bot is off",
      screen: null,
      rating: null,
      unread_for_customer: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      closed_at: null,
      close_reason: null,
      tags: [NEEDS_HUMAN_TAG],
      messages: [],
    };
    ticket = addMessage(ticket, { author_type: "admin", author_name: input.adminName, body: input.message || input.subject });
    return { ...current, tickets: [ticket, ...current.tickets], nextNumber: current.nextNumber + 1 };
  });
  return state.tickets[0];
}

export function demoPatchTicket(ticketId: string, patch: Partial<SupportTicket> & { event?: string; tagNeedsHuman?: string; removeNeedsHuman?: boolean }): SupportTicket | null {
  let found: SupportTicket | null = null;
  mutate((current) => ({
    ...current,
    tickets: current.tickets.map((ticket) => {
      if (ticket.id !== ticketId) return ticket;
      let next = touch(ticket, patch);
      if (patch.tagNeedsHuman) next = tagNeedsHuman(next, patch.tagNeedsHuman);
      if (patch.removeNeedsHuman) {
        next = touch(next, { needs_human: false, handoff_reason: null, tags: next.tags.filter((tag) => tag !== NEEDS_HUMAN_TAG) });
      }
      if (patch.event) next = addMessage(next, { author_type: "event", author_name: "System", body: patch.event });
      found = next;
      return next;
    }),
  }));
  return found;
}

export function demoAdminMessage(ticketId: string, input: { body: string; adminName: string; note?: boolean; close?: boolean; closeReason?: string }): SupportTicket | null {
  let found: SupportTicket | null = null;
  mutate((current) => ({
    ...current,
    tickets: current.tickets.map((ticket) => {
      if (ticket.id !== ticketId) return ticket;
      if (input.note) {
        found = addMessage(ticket, { author_type: "note", author_name: input.adminName, body: input.body });
        return found;
      }
      let next = addMessage(touch(ticket, {
        status: input.close ? "Closed" : "Waiting on customer",
        unread_for_customer: true,
        closed_at: input.close ? new Date().toISOString() : ticket.closed_at,
        close_reason: input.close ? input.closeReason || "Closed after reply" : ticket.close_reason,
      }), { author_type: "admin", author_name: input.adminName, body: input.body });
      next = tagNeedsHuman(next, "Admin replied");
      if (input.close) next = addMessage(next, { author_type: "event", author_name: input.adminName, body: `Closed: ${input.closeReason || "Closed after reply"}` });
      found = next;
      return next;
    }),
  }));
  return found;
}

export function demoGradeMessage(messageId: string, grade: "good" | "needs_work"): SupportTicket | null {
  let found: SupportTicket | null = null;
  mutate((current) => ({
    ...current,
    tickets: current.tickets.map((ticket) => {
      if (!ticket.messages.some((item) => item.id === messageId)) return ticket;
      found = {
        ...ticket,
        messages: ticket.messages.map((item) => (item.id === messageId ? { ...item, bot_grade: grade } : item)),
      };
      return found;
    }),
  }));
  return found;
}

export function demoSaveSettings(patch: Partial<SupportSettings>): SupportSettings {
  const state = mutate((current) => {
    const settings = { ...current.settings, ...patch, updated_at: new Date().toISOString() };
    let tickets = current.tickets;
    if (patch.bot_on === false) {
      tickets = tickets.map((ticket) => (ticket.status === "Closed" ? ticket : tagNeedsHuman(ticket, "Support bot is off")));
    }
    return { ...current, settings, tickets };
  });
  return state.settings;
}

export function demoSupportSettings(): SupportSettings {
  return loadDemoSupport().settings;
}

export function isOpenStatus(status: SupportStatus): boolean {
  return status !== "Closed";
}
