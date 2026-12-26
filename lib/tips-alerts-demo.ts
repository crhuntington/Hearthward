import { fillCalendar, tipOfTheWeek, type EmailCadence, type FillCadence } from "@/lib/tips-schedule";
import { DEFAULT_MAILING_ADDRESS } from "@/lib/tips-alerts-core";

export type DemoScheduledMessage = {
  id: string;
  system_key: string | null;
  tip_key: string | null;
  title: string;
  body: string;
  audience: "has" | "all" | "agent" | "noagent" | "away";
  send_push: boolean;
  send_email: boolean;
  send_date: string;
  send_time: string;
  repeat_yearly: boolean;
  status: "scheduled" | "paused" | "sent" | "cancelled";
};

export type DemoTipsState = {
  messages: DemoScheduledMessage[];
  settings: {
    weekly_limit: number;
    auto_monthly_report: boolean;
    auto_log_cost: boolean;
    auto_we_miss_you: boolean;
  };
  stats: { openedFourDays: number; canNotify: number; tipsOpened: number; tipsOff: number };
  audience: { has: number; all: number; agent: number; noagent: number; away: number };
  mailingAddress: string;
};

const KEY = "toft.demo.tips-alerts.v1";

function daysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}

export function demoTipsSeed(): DemoTipsState {
  const first = tipOfTheWeek();
  return {
    messages: [
      {
        id: "demo-sent-1",
        system_key: first.systemKey,
        tip_key: first.tipKey,
        title: first.title,
        body: first.body,
        audience: "has",
        send_push: true,
        send_email: true,
        send_date: daysAgo(10),
        send_time: "09:00",
        repeat_yearly: false,
        status: "sent",
      },
      {
        id: "demo-sent-2",
        system_key: "smoke",
        tip_key: "smoke:test-them-every-month",
        title: "Test them every month",
        body: "Press the button until you hear loud beeps.",
        audience: "all",
        send_push: true,
        send_email: false,
        send_date: daysAgo(3),
        send_time: "09:00",
        repeat_yearly: true,
        status: "sent",
      },
    ],
    settings: {
      weekly_limit: 2,
      auto_monthly_report: false,
      auto_log_cost: false,
      auto_we_miss_you: false,
    },
    stats: { openedFourDays: 18, canNotify: 11, tipsOpened: 27, tipsOff: 3 },
    audience: { has: 42, all: 48, agent: 31, noagent: 17, away: 6 },
    mailingAddress: DEFAULT_MAILING_ADDRESS,
  };
}

export function emptyTipsState(): DemoTipsState {
  return {
    messages: [],
    settings: {
      weekly_limit: 2,
      auto_monthly_report: false,
      auto_log_cost: false,
      auto_we_miss_you: false,
    },
    stats: { openedFourDays: 0, canNotify: 0, tipsOpened: 0, tipsOff: 0 },
    audience: { has: 0, all: 0, agent: 0, noagent: 0, away: 0 },
    mailingAddress: DEFAULT_MAILING_ADDRESS,
  };
}

export function loadDemoTipsState(): DemoTipsState {
  if (typeof window === "undefined") return demoTipsSeed();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) {
      const seed = demoTipsSeed();
      window.localStorage.setItem(KEY, JSON.stringify(seed));
      return seed;
    }
    return { ...demoTipsSeed(), ...JSON.parse(raw) } as DemoTipsState;
  } catch {
    return demoTipsSeed();
  }
}

export function saveDemoTipsState(state: DemoTipsState) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(state));
}

export function fillDemoCalendar(
  state: DemoTipsState,
  input: { months: 3 | 6 | 12; cadence: FillCadence; weekday: number; time: string; emailCadence: EmailCadence },
): DemoTipsState {
  const items = fillCalendar({
    ...input,
    weeklyLimit: state.settings.weekly_limit,
    existingDates: state.messages.filter((item) => item.status !== "cancelled").map((item) => item.send_date),
    existingTipKeys: state.messages.map((item) => item.tip_key).filter(Boolean) as string[],
  });
  const created = items.map((item, index) => ({
    id: `demo-fill-${Date.now()}-${index}`,
    ...item,
    repeat_yearly: false,
    status: "scheduled" as const,
  }));
  return { ...state, messages: [...state.messages, ...created] };
}

const PREF_KEY = "toft.demo.message-preferences.v1";

export type DemoHomeownerPrefs = {
  push_tips: boolean;
  email_tips: boolean;
  push_tasks: boolean;
  email_report: boolean;
  timezone: string;
  tip_of_week_hidden_until: string | null;
  notifications_on: boolean;
};

export function loadDemoHomeownerPrefs(): DemoHomeownerPrefs {
  const fallback: DemoHomeownerPrefs = {
    push_tips: true,
    email_tips: true,
    push_tasks: true,
    email_report: true,
    timezone: "America/Denver",
    tip_of_week_hidden_until: null,
    notifications_on: false,
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(PREF_KEY);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function saveDemoHomeownerPrefs(prefs: DemoHomeownerPrefs) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
}
