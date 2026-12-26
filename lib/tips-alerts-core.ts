export const DEFAULT_MAILING_ADDRESS = "Toft, 123 Placeholder St, Salt Lake City, UT 84101";
export const PLACEHOLDER_GUARD_REASON = "skipped_placeholder_guard";

export type MessageChannel = "push" | "email";
export type MessageAudience = "has" | "all" | "agent" | "noagent" | "away";

export type PreferenceRow = {
  push_tips: boolean;
  email_tips: boolean;
  push_tasks: boolean;
  email_report: boolean;
  unsubscribed_at: string | null;
  timezone: string;
  tip_of_week_hidden_until?: string | null;
};

export type RecipientAccount = {
  id: string;
  email: string | null;
  role: string;
  status?: string | null;
  deleted_at?: string | null;
  isAdmin?: boolean;
  isTestAccount?: boolean;
  hasSystem?: boolean;
  hasAgent?: boolean;
  lastOpenedAt?: string | null;
  timezone?: string;
  preferences?: PreferenceRow | null;
};

export type ScheduledTip = {
  id: string;
  system_key: string | null;
  tip_key: string | null;
  title: string;
  body: string;
  audience: MessageAudience;
  send_push: boolean;
  send_email: boolean;
  send_date: string;
  send_time: string;
  repeat_yearly: boolean;
  status: string;
};

export type SendRecord = {
  message_id: string;
  user_id: string;
  channel: MessageChannel;
  send_year: number;
};

export type SendDecision =
  | { send: true }
  | { send: false; reason: string };

export function getMailingAddress(env: Record<string, string | undefined> = process.env): string {
  return (env.MAILING_ADDRESS || DEFAULT_MAILING_ADDRESS).trim() || DEFAULT_MAILING_ADDRESS;
}

export function isPlaceholderMailingAddress(address = getMailingAddress()): boolean {
  return address.toLowerCase().includes("placeholder");
}

export function isTestAccountEmail(email: string | null | undefined): boolean {
  const value = (email || "").trim().toLowerCase();
  if (!value) return false;
  return (
    value.includes("+test") ||
    value.includes("+demo") ||
    value.startsWith("test@") ||
    value.startsWith("demo@") ||
    value.endsWith("@example.com") ||
    value.endsWith("@toft.test") ||
    value.endsWith("@demo.toft") ||
    value.includes("demo@")
  );
}

export function isAutomaticMessage(systemKey: string | null | undefined): boolean {
  return Boolean(systemKey && systemKey.startsWith("auto_"));
}

export function isSafetyOrTaskReminder(systemKey: string | null | undefined): boolean {
  return systemKey === "task" || systemKey === "safety" || systemKey === "auto_task";
}

export function countsTowardWeeklyLimit(systemKey: string | null | undefined): boolean {
  return !isSafetyOrTaskReminder(systemKey);
}

export function defaultPreferences(): PreferenceRow {
  return {
    push_tips: true,
    email_tips: true,
    push_tasks: true,
    email_report: true,
    unsubscribed_at: null,
    timezone: "America/Denver",
    tip_of_week_hidden_until: null,
  };
}

export function isActiveHomeowner(account: RecipientAccount): boolean {
  if (account.deleted_at) return false;
  if (account.role !== "homeowner" && !account.isAdmin && !account.isTestAccount) return false;
  const status = (account.status || "Active").toLowerCase();
  return status !== "suspended" && status !== "cancelled" && status !== "deleted";
}

export function matchesAudience(account: RecipientAccount, audience: MessageAudience): boolean {
  if (audience === "all") return true;
  if (audience === "has") return account.hasSystem !== false;
  if (audience === "agent") return Boolean(account.hasAgent);
  if (audience === "noagent") return !account.hasAgent;
  if (audience === "away") {
    if (!account.lastOpenedAt) return true;
    return Date.now() - new Date(account.lastOpenedAt).getTime() >= 30 * 86_400_000;
  }
  return false;
}

export function localParts(now: Date, timeZone: string): { date: string; hour: number; minute: number; year: number } {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(formatter.formatToParts(now).map((part) => [part.type, part.value]));
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    year: Number(parts.year),
  };
}

export function parseSendTime(value: string): { hour: number; minute: number } {
  const [hour, minute] = value.split(":").map(Number);
  return { hour: hour || 0, minute: minute || 0 };
}

export function isWithinSendWindow(hour: number): boolean {
  return hour >= 8 && hour < 20;
}

export function scheduledInstantLateHours(input: {
  now: Date;
  sendDate: string;
  sendTime: string;
  timeZone: string;
}): number {
  const local = localParts(input.now, input.timeZone);
  const send = parseSendTime(input.sendTime);
  const localMinutes = local.hour * 60 + local.minute;
  const sendMinutes = send.hour * 60 + send.minute;
  if (local.date < input.sendDate) return -24;
  if (local.date > input.sendDate) {
    const dayDiff = Math.round(
      (Date.parse(`${local.date}T00:00:00Z`) - Date.parse(`${input.sendDate}T00:00:00Z`)) / 86_400_000,
    );
    return dayDiff * 24 + (localMinutes - sendMinutes) / 60;
  }
  return (localMinutes - sendMinutes) / 60;
}

export function sendKey(record: SendRecord): string {
  return `${record.message_id}|${record.user_id}|${record.channel}|${record.send_year}`;
}

export function decideRecipientSend(input: {
  account: RecipientAccount;
  message: ScheduledTip;
  channel: MessageChannel;
  now: Date;
  mailingAddress?: string;
  weeklyCount: number;
  weeklyLimit: number;
  existingSends: Set<string>;
  sendYear: number;
  testSend?: boolean;
}): SendDecision {
  const prefs = input.account.preferences ?? defaultPreferences();
  const mailingAddress = input.mailingAddress ?? getMailingAddress();
  const placeholder = isPlaceholderMailingAddress(mailingAddress);
  const testAccount = Boolean(input.account.isTestAccount || isTestAccountEmail(input.account.email));
  const admin = Boolean(input.account.isAdmin || input.account.role === "admin");

  if (input.testSend) {
    if (!admin) return { send: false, reason: "test_only_admin" };
    return { send: true };
  }

  if (!isActiveHomeowner(input.account) && !admin && !testAccount) {
    return { send: false, reason: "inactive" };
  }

  if (placeholder) {
    if (!admin && !testAccount) return { send: false, reason: PLACEHOLDER_GUARD_REASON };
  } else if (testAccount && !admin) {
    return { send: false, reason: "skip_test_account" };
  }

  if (!admin && !matchesAudience(input.account, input.message.audience) && input.account.role === "homeowner") {
    return { send: false, reason: "audience" };
  }

  if (prefs.unsubscribed_at && input.channel === "email") {
    return { send: false, reason: "unsubscribed" };
  }

  const automatic = isAutomaticMessage(input.message.system_key);
  if (input.channel === "push") {
    if (automatic && input.message.system_key === "auto_monthly_report") return { send: false, reason: "email_only" };
    if (!automatic && !prefs.push_tips) return { send: false, reason: "tips_off" };
    if (input.message.system_key === "auto_log_cost" && !prefs.push_tasks) return { send: false, reason: "tasks_off" };
    if (input.message.system_key === "auto_we_miss_you" && !prefs.push_tips) return { send: false, reason: "tips_off" };
  }
  if (input.channel === "email") {
    if (input.message.system_key === "auto_monthly_report" && !prefs.email_report) {
      return { send: false, reason: "report_off" };
    }
    if (!automatic && !prefs.email_tips) return { send: false, reason: "tips_off" };
    if (input.message.system_key === "auto_we_miss_you" && !prefs.email_tips) return { send: false, reason: "tips_off" };
  }

  if (countsTowardWeeklyLimit(input.message.system_key) && input.weeklyCount >= input.weeklyLimit) {
    return { send: false, reason: "weekly_limit" };
  }

  const timeZone = prefs.timezone || input.account.timezone || "America/Denver";
  const local = localParts(input.now, timeZone);
  if (!isWithinSendWindow(local.hour)) return { send: false, reason: "quiet_hours" };
  const lateHours = scheduledInstantLateHours({
    now: input.now,
    sendDate: input.message.send_date,
    sendTime: input.message.send_time,
    timeZone,
  });
  if (lateHours < 0) return { send: false, reason: "not_due" };
  if (lateHours > 12) return { send: false, reason: "too_late" };

  const key = sendKey({
    message_id: input.message.id,
    user_id: input.account.id,
    channel: input.channel,
    send_year: input.sendYear,
  });
  if (input.existingSends.has(key)) return { send: false, reason: "duplicate" };

  return { send: true };
}

export function applyUnsubscribe(prefs: PreferenceRow, at = new Date().toISOString()): PreferenceRow {
  return {
    ...prefs,
    unsubscribed_at: at,
    email_tips: false,
    email_report: false,
  };
}

export function simulateSendJob(input: {
  now: Date;
  mailingAddress: string;
  weeklyLimit: number;
  messages: ScheduledTip[];
  recipients: RecipientAccount[];
  existingSends?: SendRecord[];
  weeklyCounts?: Record<string, number>;
}): { sends: SendRecord[]; skipped: Array<{ user_id: string; reason: string; message_id: string; channel: MessageChannel }> } {
  const existing = new Set((input.existingSends ?? []).map(sendKey));
  const sends: SendRecord[] = [];
  const skipped: Array<{ user_id: string; reason: string; message_id: string; channel: MessageChannel }> = [];
  const weeklyCounts = { ...(input.weeklyCounts ?? {}) };

  for (const message of input.messages) {
    if (message.status !== "scheduled") continue;
    const channels: MessageChannel[] = [];
    if (message.send_push) channels.push("push");
    if (message.send_email) channels.push("email");
    for (const account of input.recipients) {
      const prefs = account.preferences ?? defaultPreferences();
      const timeZone = prefs.timezone || "America/Denver";
      const local = localParts(input.now, timeZone);
      for (const channel of channels) {
        const decision = decideRecipientSend({
          account,
          message,
          channel,
          now: input.now,
          mailingAddress: input.mailingAddress,
          weeklyCount: weeklyCounts[account.id] ?? 0,
          weeklyLimit: input.weeklyLimit,
          existingSends: existing,
          sendYear: local.year,
        });
        if (!decision.send) {
          skipped.push({ user_id: account.id, reason: decision.reason, message_id: message.id, channel });
          continue;
        }
        const record = { message_id: message.id, user_id: account.id, channel, send_year: local.year };
        existing.add(sendKey(record));
        sends.push(record);
        if (countsTowardWeeklyLimit(message.system_key)) {
          weeklyCounts[account.id] = (weeklyCounts[account.id] ?? 0) + 1;
        }
      }
    }
  }

  return { sends, skipped };
}
