import {
  DEFAULT_HANDOFF_RULES,
  type HandoffRules,
  type SupportPriority,
} from "@/lib/support-types";

export type TriageInput = {
  topic?: string | null;
  subject?: string | null;
  message?: string | null;
  preferHuman?: boolean;
  botOn: boolean;
  rules?: Partial<HandoffRules> | null;
};

export type TriageResult = {
  needsHuman: boolean;
  handoffReason: string | null;
  priority?: SupportPriority;
};

const BILLING_RE = /\b(bill(?:ing)?|refund|charge[sd]?|invoice|payment|stripe|subscription|card|price|pricing)\b/i;
const LOGIN_RE = /\b(log[\s-]?in|sign[\s-]?in|password|2fa|two[\s-]?factor|security|locked out|can't access|cannot access)\b/i;
const UPSET_RE = /\b(upset|angry|furious|lawyer|legal|sue|attorney|complaint|unacceptable|terrible)\b/i;
const DELETION_RE = /\b(delete (?:my )?(?:account|data)|account deletion|erase (?:my )?data|remove my account|gdpr|close my account)\b/i;
const PERSON_RE = /\b(talk to (?:a )?(?:person|human|someone)|speak (?:to|with) (?:a )?(?:person|human)|real person|human please)\b/i;

function haystack(input: TriageInput): string {
  return [input.topic, input.subject, input.message].filter(Boolean).join(" \n ");
}

export function mergeHandoffRules(rules?: Partial<HandoffRules> | null): HandoffRules {
  return { ...DEFAULT_HANDOFF_RULES, ...(rules ?? {}) };
}

export function evaluateTriage(input: TriageInput): TriageResult {
  const rules = mergeHandoffRules(input.rules);
  const text = haystack(input);

  if (!input.botOn) {
    return { needsHuman: true, handoffReason: "Support bot is off" };
  }
  if (input.preferHuman || PERSON_RE.test(text)) {
    return { needsHuman: true, handoffReason: "Customer asked for a person" };
  }
  if (rules.billing && (BILLING_RE.test(text) || /billing/i.test(input.topic ?? ""))) {
    return { needsHuman: true, handoffReason: "Billing or refunds", priority: "High" };
  }
  if (rules.login && (LOGIN_RE.test(text) || /login|security|account/i.test(input.topic ?? "") && LOGIN_RE.test(text))) {
    return { needsHuman: true, handoffReason: "Login or security", priority: "High" };
  }
  if (rules.upset && UPSET_RE.test(text)) {
    return { needsHuman: true, handoffReason: "Upset or legal" };
  }
  if (rules.deletion && DELETION_RE.test(text)) {
    return { needsHuman: true, handoffReason: "Account or data deletion" };
  }
  return { needsHuman: false, handoffReason: null };
}

export function ticketIsOverdue(input: {
  status: string;
  priority: SupportPriority;
  updatedAt: string;
  createdAt: string;
  lastAuthorType?: string | null;
  targets: { High: number; Normal: number; Low: number };
}): boolean {
  if (input.status === "Closed") return false;
  if (input.status === "Waiting on customer") return false;
  if (input.lastAuthorType && input.lastAuthorType !== "customer") return false;
  const hours = input.targets[input.priority] ?? 24;
  const stamp = new Date(input.updatedAt || input.createdAt).getTime();
  if (!Number.isFinite(stamp)) return false;
  return Date.now() - stamp > hours * 3_600_000;
}
