export const SUPPORT_STATUSES = ["Open", "Waiting on customer", "Closed"] as const;
export const SUPPORT_PRIORITIES = ["High", "Normal", "Low"] as const;
export const CUSTOMER_TYPES = ["Homeowner", "Agent", "Lender", "Guest"] as const;
export const CUSTOMER_VISIBLE_AUTHORS = ["customer", "admin", "bot"] as const;
export const NEEDS_HUMAN_TAG = "Needs human";
export const BOT_AUTHOR_NAME = "Toft Assistant (automated)";
export const DEFAULT_SUPPORT_EMAIL = "operations@hholdingsllc.com";

export type SupportStatus = (typeof SUPPORT_STATUSES)[number];
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number];
export type CustomerType = (typeof CUSTOMER_TYPES)[number];
export type SupportAuthorType = "customer" | "admin" | "bot" | "note" | "event";
export type BotGrade = "good" | "needs_work";

export type HandoffRules = {
  billing: boolean;
  login: boolean;
  upset: boolean;
  deletion: boolean;
  unsolved: boolean;
  overdue: boolean;
};

export type ReplyTargets = {
  High: number;
  Normal: number;
  Low: number;
};

export type SavedReply = {
  id: string;
  title: string;
  body: string;
};

export type SupportSettings = {
  id: string;
  bot_on: boolean;
  handoff_rules: HandoffRules;
  support_email: string;
  reply_targets: ReplyTargets;
  saved_replies: SavedReply[];
  updated_at: string;
};

export type SupportMessage = {
  id: string;
  ticket_id: string;
  author_type: SupportAuthorType;
  author_id: string | null;
  author_name: string | null;
  body: string;
  attachment_path: string | null;
  bot_grade: BotGrade | null;
  created_at: string;
};

export type SupportTag = {
  id: string;
  name: string;
  color: string | null;
};

export type SupportTicket = {
  id: string;
  number: number;
  user_id: string | null;
  guest_name: string | null;
  guest_email: string | null;
  customer_type: CustomerType;
  customer_name: string;
  customer_email: string | null;
  subject: string;
  topic: string;
  priority: SupportPriority;
  status: SupportStatus;
  assigned_to: string | null;
  needs_human: boolean;
  handoff_reason: string | null;
  screen: string | null;
  rating: string | null;
  unread_for_customer: boolean;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  close_reason: string | null;
  tags: string[];
  messages: SupportMessage[];
  overdue?: boolean;
};

export const DEFAULT_HANDOFF_RULES: HandoffRules = {
  billing: true,
  login: true,
  upset: true,
  deletion: true,
  unsolved: true,
  overdue: true,
};

export const DEFAULT_REPLY_TARGETS: ReplyTargets = {
  High: 4,
  Normal: 24,
  Low: 72,
};

export const DEFAULT_SAVED_REPLIES: SavedReply[] = [
  { id: "sr-1", title: "Thanks, looking into it", body: "Thanks for writing in. I'm looking into this and will follow up shortly." },
  { id: "sr-2", title: "Try signing out", body: "Please sign out of Toft, close the app, then sign back in. Let me know if that helps." },
  { id: "sr-3", title: "Need a screenshot", body: "Could you send a screenshot of the screen you're seeing? That will help us fix this faster." },
];

export const HOMEOWNER_TOPICS = ["Home & systems", "Maintenance", "Value & mortgage", "Partners", "Account", "Billing", "Something else"] as const;
export const AGENT_TOPICS = ["Clients", "Invites", "Messages", "Account", "Billing", "Something else"] as const;
export const LENDER_TOPICS = ["Portfolio", "Inquiries", "Broadcasts", "Account", "Billing", "Something else"] as const;

export function topicsForRole(role: string): readonly string[] {
  if (role === "agent") return AGENT_TOPICS;
  if (role === "lender") return LENDER_TOPICS;
  return HOMEOWNER_TOPICS;
}

export function customerTypeForRole(role: string | null | undefined): CustomerType {
  if (role === "agent") return "Agent";
  if (role === "lender") return "Lender";
  if (role === "guest") return "Guest";
  return "Homeowner";
}

export function ticketLabel(number: number): string {
  return `TKT-${String(number).padStart(4, "0")}`;
}

export function isCustomerVisible(authorType: string): boolean {
  return authorType === "customer" || authorType === "admin" || authorType === "bot";
}

export function formatSupportTime(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
