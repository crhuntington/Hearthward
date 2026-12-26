import { createHmac, timingSafeEqual } from "crypto";
import webpush from "web-push";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { actorName, writeAuditLog } from "@/lib/admin-server";
import type { AdminAuthSuccess } from "@/lib/server-auth";
import {
  PLACEHOLDER_GUARD_REASON,
  applyUnsubscribe,
  countsTowardWeeklyLimit,
  decideRecipientSend,
  defaultPreferences,
  getMailingAddress,
  isAutomaticMessage,
  isPlaceholderMailingAddress,
  isTestAccountEmail,
  localParts,
  type MessageChannel,
  type PreferenceRow,
  type RecipientAccount,
  type ScheduledTip,
} from "@/lib/tips-alerts-core";
import { fillCalendar, type EmailCadence, type FillCadence } from "@/lib/tips-schedule";

export const AUTO_MESSAGE_IDS = {
  monthly: "00000000-0000-4000-8000-000000000081",
  logCost: "00000000-0000-4000-8000-000000000082",
  missYou: "00000000-0000-4000-8000-000000000083",
} as const;

export type MessageSettings = {
  id: string;
  weekly_limit: number;
  auto_monthly_report: boolean;
  auto_log_cost: boolean;
  auto_we_miss_you: boolean;
  updated_at: string;
};

export function tipsService() {
  return createServiceSupabase();
}

export function canWriteTipsAlerts(auth: AdminAuthSuccess): boolean {
  return auth.isSuperAdmin || auth.adminRole === "super_admin";
}

export function unsubscribeSecret(): string {
  return (
    process.env.UNSUBSCRIBE_SECRET ||
    process.env.CRON_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "toft-unsubscribe-dev"
  );
}

export function signUnsubscribeToken(userId: string): string {
  const sig = createHmac("sha256", unsubscribeSecret()).update(userId).digest("hex");
  return `${userId}.${sig}`;
}

export function verifyUnsubscribeToken(token: string): string | null {
  const [userId, sig] = token.split(".");
  if (!userId || !sig) return null;
  const expected = createHmac("sha256", unsubscribeSecret()).update(userId).digest("hex");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return userId;
}

export function appOrigin(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export async function loadMessageSettings(): Promise<MessageSettings> {
  const service = tipsService();
  const fallback: MessageSettings = {
    id: "default",
    weekly_limit: 2,
    auto_monthly_report: false,
    auto_log_cost: false,
    auto_we_miss_you: false,
    updated_at: new Date().toISOString(),
  };
  if (!service) return fallback;
  const { data } = await service.from("message_settings").select("*").eq("id", "default").maybeSingle();
  return (data as MessageSettings | null) ?? fallback;
}

export async function loadPreferences(userId: string): Promise<PreferenceRow & { app_open_days?: string[] }> {
  const service = tipsService();
  if (!service) return defaultPreferences();
  const { data } = await service.from("message_preferences").select("*").eq("user_id", userId).maybeSingle();
  if (!data) return defaultPreferences();
  return {
    push_tips: data.push_tips !== false,
    email_tips: data.email_tips !== false,
    push_tasks: data.push_tasks !== false,
    email_report: data.email_report !== false,
    unsubscribed_at: data.unsubscribed_at ?? null,
    timezone: data.timezone || "America/Denver",
    tip_of_week_hidden_until: data.tip_of_week_hidden_until ?? null,
    app_open_days: Array.isArray(data.app_open_days) ? data.app_open_days : [],
  };
}

export async function upsertPreferences(userId: string, patch: Partial<PreferenceRow> & { record_open?: boolean }) {
  const service = tipsService();
  if (!service) return defaultPreferences();
  const current = await loadPreferences(userId);
  const today = new Date().toISOString().slice(0, 10);
  const openDays = new Set(current.app_open_days ?? []);
  if (patch.record_open) openDays.add(today);
  const next = {
    user_id: userId,
    push_tips: patch.push_tips ?? current.push_tips,
    email_tips: patch.email_tips ?? current.email_tips,
    push_tasks: patch.push_tasks ?? current.push_tasks,
    email_report: patch.email_report ?? current.email_report,
    unsubscribed_at: patch.unsubscribed_at === undefined ? current.unsubscribed_at : patch.unsubscribed_at,
    timezone: patch.timezone ?? current.timezone,
    tip_of_week_hidden_until:
      patch.tip_of_week_hidden_until === undefined ? current.tip_of_week_hidden_until : patch.tip_of_week_hidden_until,
    app_open_days: Array.from(openDays).sort(),
    updated_at: new Date().toISOString(),
  };
  await service.from("message_preferences").upsert(next);
  return next;
}

export async function auditTipsChange(auth: AdminAuthSuccess, action: string, detail?: string, targetId?: string) {
  await writeAuditLog({
    actorId: auth.user.id,
    actorName: actorName(auth.profile, auth.user),
    targetId: targetId ?? null,
    targetName: "Tips & Alerts",
    action,
    detail: detail ?? null,
  });
}

function vapidConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

function configureVapid() {
  if (!vapidConfigured()) return false;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:operations@hholdingsllc.com",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY as string,
    process.env.VAPID_PRIVATE_KEY as string,
  );
  return true;
}

export async function sendWebPush(userId: string, payload: { title: string; body: string; url: string }) {
  const service = tipsService();
  if (!service || !configureVapid()) return { sent: 0, failed: "push_not_configured" };
  const { data } = await service.from("push_subscriptions").select("*").eq("user_id", userId);
  let sent = 0;
  for (const row of data ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: row.endpoint, keys: row.keys },
        JSON.stringify(payload),
      );
      sent += 1;
      await service.from("push_subscriptions").update({ last_ok_at: new Date().toISOString() }).eq("id", row.id);
    } catch (error) {
      const status = typeof error === "object" && error && "statusCode" in error ? Number((error as { statusCode: number }).statusCode) : 0;
      if (status === 404 || status === 410) {
        await service.from("push_subscriptions").delete().eq("id", row.id);
      }
    }
  }
  return { sent, failed: sent ? null : "no_subscription" };
}

export async function sendTipsEmail(input: {
  to: string;
  title: string;
  body: string;
  userId: string;
  systemKey?: string | null;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return { sent: false, reason: "email_not_configured" };
  const mailing = getMailingAddress();
  const unsub = `${appOrigin()}/api/unsubscribe?token=${encodeURIComponent(signUnsubscribeToken(input.userId))}`;
  const tipsUrl = input.systemKey ? `${appOrigin()}/dashboard?tips=${encodeURIComponent(input.systemKey)}` : `${appOrigin()}/dashboard`;
  const html = `
    <div style="font-family:Figtree,Arial,sans-serif;color:#22303E;max-width:560px">
      <h1 style="font-size:20px">${escapeHtml(input.title)}</h1>
      <p>${escapeHtml(input.body)}</p>
      <p><a href="${tipsUrl}">Open this tip in Toft</a></p>
      <hr />
      <p style="font-size:12px;color:#8C8478">${escapeHtml(mailing)}</p>
      <p style="font-size:12px"><a href="${unsub}">Unsubscribe</a></p>
    </div>
  `;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.title,
      html,
      headers: {
        "List-Unsubscribe": `<${unsub}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    }),
  });
  if (!response.ok) return { sent: false, reason: `resend_${response.status}` };
  return { sent: true, reason: null };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);
}

async function weeklyTipCount(userId: string, now: Date, timeZone: string): Promise<number> {
  const service = tipsService();
  if (!service) return 0;
  const local = localParts(now, timeZone);
  const start = new Date(`${local.date}T00:00:00`);
  const day = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - day);
  const { data } = await service
    .from("message_sends")
    .select("id, message_id, sent_at, scheduled_messages(system_key)")
    .eq("user_id", userId)
    .gte("sent_at", start.toISOString());
  return (data ?? []).filter((row) => {
    const related = row.scheduled_messages as { system_key?: string | null } | { system_key?: string | null }[] | null;
    const systemKey = Array.isArray(related) ? related[0]?.system_key : related?.system_key;
    return countsTowardWeeklyLimit(systemKey);
  }).length;
}

async function loadHomeownerAccounts(): Promise<RecipientAccount[]> {
  const service = tipsService();
  if (!service) return [];
  const { data: profiles } = await service.from("profiles").select("id, email, role, status, deleted_at").is("deleted_at", null);
  const { data: homes } = await service.from("homes").select("id, owner_id, agent_id");
  const { data: systems } = await service.from("home_systems").select("home_id, system_key, enabled");
  const { data: prefs } = await service.from("message_preferences").select("*");
  const prefMap = new Map((prefs ?? []).map((row) => [row.user_id, row]));
  const homesByOwner = new Map<string, Array<{ id: string; agent_id: string | null }>>();
  for (const home of homes ?? []) {
    const list = homesByOwner.get(home.owner_id) ?? [];
    list.push({ id: home.id, agent_id: home.agent_id });
    homesByOwner.set(home.owner_id, list);
  }
  const enabledByHome = new Map<string, Set<string>>();
  for (const system of systems ?? []) {
    if (!system.enabled) continue;
    const set = enabledByHome.get(system.home_id) ?? new Set<string>();
    set.add(system.system_key);
    enabledByHome.set(system.home_id, set);
  }

  const accounts: RecipientAccount[] = [];
  for (const profile of profiles ?? []) {
    const ownerHomes = homesByOwner.get(profile.id) ?? [];
    const enabled = new Set<string>();
    for (const home of ownerHomes) {
      for (const key of enabledByHome.get(home.id) ?? []) enabled.add(key);
    }
    const pref = prefMap.get(profile.id);
    let lastOpenedAt: string | null = null;
    try {
      const authUser = await service.auth.admin.getUserById(profile.id);
      lastOpenedAt = authUser.data.user?.last_sign_in_at ?? null;
    } catch {
      lastOpenedAt = null;
    }
    accounts.push({
      id: profile.id,
      email: profile.email,
      role: profile.role,
      status: profile.status,
      deleted_at: profile.deleted_at,
      isAdmin: profile.role === "admin",
      isTestAccount: isTestAccountEmail(profile.email) || String(profile.status || "").toLowerCase() === "test",
      hasSystem: enabled.size > 0,
      hasAgent: ownerHomes.some((home) => Boolean(home.agent_id)),
      lastOpenedAt,
      preferences: pref
        ? {
            push_tips: pref.push_tips !== false,
            email_tips: pref.email_tips !== false,
            push_tasks: pref.push_tasks !== false,
            email_report: pref.email_report !== false,
            unsubscribed_at: pref.unsubscribed_at ?? null,
            timezone: pref.timezone || "America/Denver",
            tip_of_week_hidden_until: pref.tip_of_week_hidden_until ?? null,
          }
        : defaultPreferences(),
    });
  }
  return accounts;
}

function accountHasSystem(account: RecipientAccount, systemKey: string | null, enabledByUser: Map<string, Set<string>>): boolean {
  if (!systemKey || isAutomaticMessage(systemKey)) return true;
  return enabledByUser.get(account.id)?.has(systemKey) ?? false;
}

export async function runSendTipsJob(now = new Date()) {
  const service = tipsService();
  const mailingAddress = getMailingAddress();
  const summary = {
    sent: 0,
    skipped_placeholder_guard: 0,
    skipped: 0,
    duplicates: 0,
    mailingAddress,
    placeholderGuard: isPlaceholderMailingAddress(mailingAddress),
  };
  if (!service) return summary;

  const settings = await loadMessageSettings();
  const { data: messages } = await service.from("scheduled_messages").select("*").eq("status", "scheduled");
  const accounts = await loadHomeownerAccounts();
  const { data: systems } = await service.from("home_systems").select("home_id, system_key, enabled");
  const { data: homes } = await service.from("homes").select("id, owner_id");
  const homeOwner = new Map((homes ?? []).map((home) => [home.id, home.owner_id]));
  const enabledByUser = new Map<string, Set<string>>();
  for (const system of systems ?? []) {
    if (!system.enabled) continue;
    const owner = homeOwner.get(system.home_id);
    if (!owner) continue;
    const set = enabledByUser.get(owner) ?? new Set<string>();
    set.add(system.system_key);
    enabledByUser.set(owner, set);
  }

  const dueMessages: ScheduledTip[] = ((messages ?? []) as ScheduledTip[]).filter((message) => !isAutomaticMessage(message.system_key));

  if (settings.auto_monthly_report) {
    const monthly = ((await service.from("scheduled_messages").select("*").eq("id", AUTO_MESSAGE_IDS.monthly).maybeSingle()).data ??
      null) as ScheduledTip | null;
    if (monthly) dueMessages.push({ ...monthly, status: "scheduled", send_date: localParts(now, "America/Denver").date, send_email: true, send_push: false });
  }
  if (settings.auto_log_cost) {
    const logCost = ((await service.from("scheduled_messages").select("*").eq("id", AUTO_MESSAGE_IDS.logCost).maybeSingle()).data ??
      null) as ScheduledTip | null;
    if (logCost) dueMessages.push({ ...logCost, status: "scheduled", send_date: localParts(now, "America/Denver").date });
  }
  if (settings.auto_we_miss_you) {
    const miss = ((await service.from("scheduled_messages").select("*").eq("id", AUTO_MESSAGE_IDS.missYou).maybeSingle()).data ??
      null) as ScheduledTip | null;
    if (miss) dueMessages.push({ ...miss, status: "scheduled", send_date: localParts(now, "America/Denver").date, audience: "away" });
  }

  const { data: existingRows } = await service.from("message_sends").select("message_id, user_id, channel, send_year");
  const existing = new Set(
    (existingRows ?? []).map((row) => `${row.message_id}|${row.user_id}|${row.channel}|${row.send_year}`),
  );

  for (const message of dueMessages) {
    const channels: MessageChannel[] = [];
    if (message.send_push) channels.push("push");
    if (message.send_email) channels.push("email");
    let anySent = false;

    for (const account of accounts) {
      if (account.role !== "homeowner" && !account.isAdmin && !account.isTestAccount) continue;
      const withSystem = {
        ...account,
        hasSystem: message.audience === "has" ? accountHasSystem(account, message.system_key, enabledByUser) : account.hasSystem,
      };
      const prefs = withSystem.preferences ?? defaultPreferences();
      const timeZone = prefs.timezone || "America/Denver";
      const local = localParts(now, timeZone);
      const weeklyCount = await weeklyTipCount(account.id, now, timeZone);

      for (const channel of channels) {
        const decision = decideRecipientSend({
          account: withSystem,
          message,
          channel,
          now,
          mailingAddress,
          weeklyCount,
          weeklyLimit: settings.weekly_limit,
          existingSends: existing,
          sendYear: local.year,
        });
        if (!decision.send) {
          if (decision.reason === PLACEHOLDER_GUARD_REASON) summary.skipped_placeholder_guard += 1;
          else if (decision.reason === "duplicate") summary.duplicates += 1;
          else summary.skipped += 1;
          continue;
        }

        const insert = await service.from("message_sends").insert({
          message_id: message.id,
          user_id: account.id,
          channel,
          send_year: local.year,
        });
        if (insert.error) {
          summary.duplicates += 1;
          continue;
        }
        existing.add(`${message.id}|${account.id}|${channel}|${local.year}`);

        let failed: string | null = null;
        if (channel === "push") {
          const url = message.system_key && !isAutomaticMessage(message.system_key)
            ? `/dashboard?tips=${encodeURIComponent(message.system_key)}`
            : "/dashboard";
          const pushed = await sendWebPush(account.id, { title: message.title, body: message.body, url });
          if (!pushed.sent) failed = pushed.failed;
        } else if (account.email) {
          const emailed = await sendTipsEmail({
            to: account.email,
            title: message.title,
            body: message.body,
            userId: account.id,
            systemKey: message.system_key,
          });
          if (!emailed.sent) failed = emailed.reason;
        } else {
          failed = "missing_email";
        }
        if (failed) {
          await service
            .from("message_sends")
            .update({ failed_reason: failed })
            .eq("message_id", message.id)
            .eq("user_id", account.id)
            .eq("channel", channel)
            .eq("send_year", local.year);
        } else {
          summary.sent += 1;
          anySent = true;
        }
      }
    }

    if (!isAutomaticMessage(message.system_key) && anySent) {
      if (message.repeat_yearly) {
        const next = new Date(`${message.send_date}T00:00:00`);
        next.setFullYear(next.getFullYear() + 1);
        await service
          .from("scheduled_messages")
          .update({ send_date: next.toISOString().slice(0, 10), status: "scheduled" })
          .eq("id", message.id);
      } else {
        await service.from("scheduled_messages").update({ status: "sent" }).eq("id", message.id);
      }
    }
  }

  return summary;
}

export async function fillScheduledCalendar(input: {
  months: 3 | 6 | 12;
  cadence: FillCadence;
  weekday: number;
  time: string;
  emailCadence: EmailCadence;
  createdBy: string;
}) {
  const service = tipsService();
  if (!service) return { created: 0, items: [] as ReturnType<typeof fillCalendar> };
  const settings = await loadMessageSettings();
  const { data: existing } = await service.from("scheduled_messages").select("send_date, tip_key, status").neq("status", "cancelled");
  const items = fillCalendar({
    ...input,
    weeklyLimit: settings.weekly_limit,
    existingDates: (existing ?? []).map((row) => String(row.send_date)),
    existingTipKeys: (existing ?? []).map((row) => row.tip_key).filter(Boolean) as string[],
  });
  if (!items.length) return { created: 0, items };
  const { error } = await service.from("scheduled_messages").insert(
    items.map((item) => ({
      ...item,
      created_by: input.createdBy,
      status: "scheduled",
      repeat_yearly: false,
    })),
  );
  if (error) throw new Error(error.message);
  return { created: items.length, items };
}

export async function sendAdminTest(auth: AdminAuthSuccess, message: { title: string; body: string; system_key?: string | null; send_push?: boolean; send_email?: boolean }) {
  const email = auth.user.email || auth.profile.email;
  const results = { push: false, email: false };
  if (message.send_push !== false) {
    const pushed = await sendWebPush(auth.user.id, {
      title: message.title,
      body: message.body,
      url: message.system_key ? `/dashboard?tips=${encodeURIComponent(message.system_key)}` : "/admin",
    });
    results.push = pushed.sent > 0;
  }
  if (message.send_email && email) {
    const emailed = await sendTipsEmail({
      to: email,
      title: `[Test] ${message.title}`,
      body: message.body,
      userId: auth.user.id,
      systemKey: message.system_key,
    });
    results.email = emailed.sent;
  }
  return results;
}

export async function unsubscribeUser(userId: string) {
  const current = await loadPreferences(userId);
  return upsertPreferences(userId, applyUnsubscribe(current));
}

export async function loadAdminTipsDashboard() {
  const service = tipsService();
  const settings = await loadMessageSettings();
  if (!service) {
    return {
      stats: { openedFourDays: 0, canNotify: 0, tipsOpened: 0, tipsOff: 0 },
      messages: [],
      sends: [],
      settings,
      audience: { has: 0, all: 0, agent: 0, noagent: 0, away: 0 },
      mailingAddress: getMailingAddress(),
    };
  }
  const { data: messages } = await service.from("scheduled_messages").select("*").order("send_date", { ascending: true });
  const visible = (messages ?? []).filter((row) => !String(row.system_key || "").startsWith("auto_"));
  const { data: sends } = await service.from("message_sends").select("*");
  const { data: subs } = await service.from("push_subscriptions").select("user_id");
  const { data: prefs } = await service.from("message_preferences").select("*");
  const accounts = await loadHomeownerAccounts();
  const homeowners = accounts.filter((account) => account.role === "homeowner");
  const monthPrefix = new Date().toISOString().slice(0, 7);
  const openedFourDays = (prefs ?? []).filter((row) => {
    const days = Array.isArray(row.app_open_days) ? row.app_open_days : [];
    return days.filter((day: string) => String(day).startsWith(monthPrefix)).length >= 4;
  }).length;
  const canNotify = new Set((subs ?? []).map((row) => row.user_id)).size;
  const tipsOpened = (sends ?? []).filter((row) => row.opened_at || row.tapped_at).length;
  const tipsOff = (prefs ?? []).filter((row) => row.push_tips === false && row.email_tips === false).length;
  const away = homeowners.filter((account) => {
    if (!account.lastOpenedAt) return true;
    return Date.now() - new Date(account.lastOpenedAt).getTime() >= 30 * 86_400_000;
  }).length;

  return {
    stats: { openedFourDays, canNotify, tipsOpened, tipsOff },
    messages: visible,
    sends: sends ?? [],
    settings,
    audience: {
      has: homeowners.filter((account) => account.hasSystem).length,
      all: homeowners.length,
      agent: homeowners.filter((account) => account.hasAgent).length,
      noagent: homeowners.filter((account) => !account.hasAgent).length,
      away,
    },
    mailingAddress: getMailingAddress(),
  };
}
