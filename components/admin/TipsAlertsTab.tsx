"use client";

import { useEffect, useMemo, useState } from "react";
import { canCallAdminApi } from "@/lib/admin-api";
import { HOME_SYSTEMS } from "@/lib/catalog";
import { isDemoSession } from "@/lib/demo-store";
import { BUILT_IN_TIP_SYSTEM_KEYS, SYSTEM_TIPS, isBuiltInTipSystem } from "@/lib/system-tips";
import {
  emptyTipsState,
  fillDemoCalendar,
  loadDemoTipsState,
  saveDemoTipsState,
  type DemoScheduledMessage,
  type DemoTipsState,
} from "@/lib/tips-alerts-demo";
import { DEFAULT_MAILING_ADDRESS } from "@/lib/tips-alerts-core";
import type { EmailCadence, FillCadence } from "@/lib/tips-schedule";

const AUDIENCES = [
  { id: "has", label: "Homeowners who have this system" },
  { id: "all", label: "All homeowners" },
  { id: "agent", label: "Homeowners with an agent" },
  { id: "noagent", label: "Homeowners without an agent" },
  { id: "away", label: "Not opened in 30 days" },
] as const;

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type ComposerState = {
  system_key: string;
  tip_key: string;
  title: string;
  body: string;
  audience: DemoScheduledMessage["audience"];
  channel: "push" | "email" | "both";
  send_date: string;
  send_time: string;
  repeat_yearly: boolean;
};

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function monthLabel(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

async function adminJson(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export function TipsAlertsTab({
  canWrite,
  onToast,
}: {
  canWrite: boolean;
  onToast: (message: string) => void;
}) {
  const demo = isDemoSession() || !canCallAdminApi();
  const [state, setState] = useState<DemoTipsState>(demo ? loadDemoTipsState() : emptyTipsState());
  const [tab, setTab] = useState<"upcoming" | "sent">("upcoming");
  const [fillOpen, setFillOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editing, setEditing] = useState<DemoScheduledMessage | null>(null);
  const [viewing, setViewing] = useState<DemoScheduledMessage | null>(null);
  const [fillMonths, setFillMonths] = useState<3 | 6 | 12>(3);
  const [fillCadence, setFillCadence] = useState<FillCadence>("weekly");
  const [fillWeekday, setFillWeekday] = useState(2);
  const [fillTime, setFillTime] = useState("09:00");
  const [fillEmail, setFillEmail] = useState<EmailCadence>("none");
  const [composer, setComposer] = useState<ComposerState>({
    system_key: "furnace",
    tip_key: "",
    title: "",
    body: "",
    audience: "has",
    channel: "push",
    send_date: todayISO(),
    send_time: "09:00",
    repeat_yearly: false,
  });

  async function reload() {
    if (demo) {
      setState(loadDemoTipsState());
      return;
    }
    const data = await adminJson("/api/admin/tips-alerts");
    setState({
      messages: data.messages ?? [],
      settings: data.settings,
      stats: data.stats,
      audience: data.audience,
      mailingAddress: data.mailingAddress || DEFAULT_MAILING_ADDRESS,
    });
  }

  useEffect(() => {
    void reload().catch((error) => onToast(error instanceof Error ? error.message : "Unable to load tips"));
    function onSchedule() {
      openComposer();
    }
    window.addEventListener("toft:schedule-tip", onSchedule);
    return () => window.removeEventListener("toft:schedule-tip", onSchedule);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function persist(next: DemoTipsState) {
    setState(next);
    if (demo) saveDemoTipsState(next);
  }

  const upcoming = state.messages.filter((item) => item.status === "scheduled" || item.status === "paused");
  const sent = state.messages.filter((item) => item.status === "sent");
  const grouped = useMemo(() => {
    const rows = tab === "upcoming" ? upcoming : sent;
    const map = new Map<string, DemoScheduledMessage[]>();
    for (const row of rows) {
      const key = monthLabel(row.send_date);
      map.set(key, [...(map.get(key) ?? []), row]);
    }
    return Array.from(map.entries());
  }, [tab, upcoming, sent]);

  const tipOptions = isBuiltInTipSystem(composer.system_key)
    ? SYSTEM_TIPS[composer.system_key].groups.flatMap((group) => group.tips)
    : [];

  function openComposer(message?: DemoScheduledMessage) {
    if (message) {
      setEditing(message);
      setComposer({
        system_key: message.system_key || "",
        tip_key: message.tip_key || "",
        title: message.title,
        body: message.body,
        audience: message.audience,
        channel: message.send_push && message.send_email ? "both" : message.send_email ? "email" : "push",
        send_date: message.send_date,
        send_time: message.send_time.slice(0, 5),
        repeat_yearly: message.repeat_yearly,
      });
    } else {
      setEditing(null);
      setComposer({
        system_key: "furnace",
        tip_key: "",
        title: "",
        body: "",
        audience: "has",
        channel: "push",
        send_date: todayISO(),
        send_time: "09:00",
        repeat_yearly: false,
      });
    }
    setComposerOpen(true);
  }

  async function saveComposer() {
    if (!composer.title.trim() || !composer.body.trim()) {
      onToast("Enter a title and message.");
      return;
    }
    const payload = {
      system_key: composer.system_key || null,
      tip_key: composer.tip_key || null,
      title: composer.title.trim(),
      body: composer.body.trim(),
      audience: composer.audience,
      send_push: composer.channel !== "email",
      send_email: composer.channel !== "push",
      send_date: composer.send_date,
      send_time: composer.send_time,
      repeat_yearly: composer.repeat_yearly,
    };
    if (demo) {
      const nextMessage: DemoScheduledMessage = {
        id: editing?.id ?? `demo-${Date.now()}`,
        ...payload,
        audience: composer.audience,
        status: editing?.status ?? "scheduled",
      };
      persist({
        ...state,
        messages: editing
          ? state.messages.map((item) => (item.id === editing.id ? nextMessage : item))
          : [...state.messages, nextMessage],
      });
    } else if (editing) {
      await adminJson(`/api/admin/tips-alerts/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      await reload();
    } else {
      await adminJson("/api/admin/tips-alerts", { method: "POST", body: JSON.stringify(payload) });
      await reload();
    }
    setComposerOpen(false);
    onToast(editing ? "Tip updated" : "Tip scheduled");
  }

  async function fillCalendarNow() {
    if (demo) {
      persist(fillDemoCalendar(state, { months: fillMonths, cadence: fillCadence, weekday: fillWeekday, time: fillTime, emailCadence: fillEmail }));
    } else {
      await adminJson("/api/admin/tips-alerts/fill", {
        method: "POST",
        body: JSON.stringify({ months: fillMonths, cadence: fillCadence, weekday: fillWeekday, time: fillTime, emailCadence: fillEmail }),
      });
      await reload();
    }
    setFillOpen(false);
    onToast("Calendar filled");
  }

  async function patchMessage(id: string, body: Record<string, unknown>, toast: string) {
    if (demo) {
      persist({
        ...state,
        messages: state.messages.map((item) => (item.id === id ? { ...item, ...(body as Partial<DemoScheduledMessage>) } : item)),
      });
    } else {
      await adminJson(`/api/admin/tips-alerts/${id}`, { method: "PATCH", body: JSON.stringify(body) });
      await reload();
    }
    onToast(toast);
  }

  async function deleteMessage(id: string) {
    if (demo) persist({ ...state, messages: state.messages.filter((item) => item.id !== id) });
    else {
      await adminJson(`/api/admin/tips-alerts/${id}`, { method: "DELETE" });
      await reload();
    }
    setEditing(null);
    onToast("Tip deleted");
  }

  async function saveSettings(patch: Partial<DemoTipsState["settings"]>) {
    const settings = { ...state.settings, ...patch };
    persist({ ...state, settings });
    if (!demo) {
      await adminJson("/api/admin/tips-alerts/settings", { method: "PATCH", body: JSON.stringify(settings) });
    }
  }

  if (composerOpen) {
    return (
      <div className="admin-tab-view active" data-testid="tips-composer">
        <button type="button" className="admin-card-action" onClick={() => setComposerOpen(false)}>← Back to Tips & Alerts</button>
        <div className="admin-card" style={{ marginTop: 12 }}>
          <div className="admin-card-header"><span className="admin-card-title">{editing ? "Edit tip" : "Schedule one"}</span></div>
          <div style={{ padding: 16, display: "grid", gap: 10 }}>
            <label className="tips-label">System
              <select className="adp-input" value={composer.system_key} onChange={(event) => setComposer({ ...composer, system_key: event.target.value, tip_key: "", title: "", body: "" })}>
                <option value="">Custom message</option>
                {BUILT_IN_TIP_SYSTEM_KEYS.map((key) => (
                  <option key={key} value={key}>{HOME_SYSTEMS.find((item) => item.key === key)?.name || key}</option>
                ))}
              </select>
            </label>
            {tipOptions.length ? (
              <label className="tips-label">Tip
                <select
                  className="adp-input"
                  value={composer.tip_key}
                  onChange={(event) => {
                    const tip = tipOptions.find((item) => item.title === event.target.value);
                    setComposer({
                      ...composer,
                      tip_key: tip ? `${composer.system_key}:${tip.title}` : "",
                      title: tip?.title || composer.title,
                      body: tip?.body || composer.body,
                    });
                  }}
                >
                  <option value="">Choose a tip</option>
                  {tipOptions.map((tip) => <option key={tip.title} value={tip.title}>{tip.title}</option>)}
                </select>
              </label>
            ) : null}
            <label className="tips-label">Title<input className="adp-input" value={composer.title} onChange={(event) => setComposer({ ...composer, title: event.target.value })} /></label>
            <label className="tips-label">Message<textarea className="adp-textarea" value={composer.body} onChange={(event) => setComposer({ ...composer, body: event.target.value })} /></label>
            <label className="tips-label">Audience
              <select className="adp-input" value={composer.audience} onChange={(event) => setComposer({ ...composer, audience: event.target.value as ComposerState["audience"] })}>
                {AUDIENCES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <div className="tips-audience-counts">
              {AUDIENCES.map((item) => (
                <span key={item.id}>{item.label}: {state.audience[item.id]}</span>
              ))}
            </div>
            <label className="tips-label">Channel
              <select className="adp-input" value={composer.channel} onChange={(event) => setComposer({ ...composer, channel: event.target.value as ComposerState["channel"] })}>
                <option value="push">Notification</option>
                <option value="email">Email</option>
                <option value="both">Both</option>
              </select>
            </label>
            <label className="tips-label">Date<input className="adp-input" type="date" value={composer.send_date} onChange={(event) => setComposer({ ...composer, send_date: event.target.value })} /></label>
            <label className="tips-label">Time<input className="adp-input" type="time" value={composer.send_time} onChange={(event) => setComposer({ ...composer, send_time: event.target.value })} /></label>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
              <input type="checkbox" checked={composer.repeat_yearly} onChange={(event) => setComposer({ ...composer, repeat_yearly: event.target.checked })} />
              Repeat every year
            </label>
            <div className="tips-preview-grid">
              <div className="tips-phone-preview" data-testid="tips-phone-preview">
                <div className="tips-phone-bar">Toft</div>
                <strong>{composer.title || "Notification title"}</strong>
                <p>{composer.body || "Notification body"}</p>
              </div>
              <div className="tips-email-preview" data-testid="tips-email-preview">
                <strong>{composer.title || "Email title"}</strong>
                <p>{composer.body || "Email body"}</p>
                <small>{state.mailingAddress}</small>
                <div><a href="#unsubscribe">Unsubscribe</a></div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {canWrite ? <button type="button" className="admin-topbar-btn" onClick={() => void saveComposer()}>{editing ? "Save" : "Schedule"}</button> : null}
              {canWrite ? (
                <button
                  type="button"
                  className="pill-btn"
                  onClick={() => {
                    if (demo) onToast("Test sent to you");
                    else void adminJson("/api/admin/tips-alerts/test", { method: "POST", body: JSON.stringify({ title: composer.title, body: composer.body, system_key: composer.system_key, send_push: composer.channel !== "email", send_email: composer.channel !== "push" }) }).then(() => onToast("Test sent to you"));
                  }}
                >
                  Send me a test
                </button>
              ) : null}
              {editing && canWrite ? (
                <>
                  {editing.status === "paused" ? (
                    <button type="button" className="pill-btn" onClick={() => void patchMessage(editing.id, { action: "resume", status: "scheduled" }, "Tip resumed")}>Resume</button>
                  ) : (
                    <button type="button" className="pill-btn" onClick={() => void patchMessage(editing.id, { action: "pause", status: "paused" }, "Tip paused")}>Pause</button>
                  )}
                  <button type="button" className="pill-btn" onClick={() => void deleteMessage(editing.id)}>Delete</button>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-tab-view active" data-testid="tips-alerts-tab">
      <div className="admin-stat-grid">
        <div className="admin-stat-card"><div className="admin-stat-label">Opened 4+ days</div><div className="admin-stat-val">{state.stats.openedFourDays}</div><div className="admin-stat-sub">Homeowners this month</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">Can get notifications</div><div className="admin-stat-val">{state.stats.canNotify}</div><div className="admin-stat-sub">Push enabled</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">Tips opened</div><div className="admin-stat-val">{state.stats.tipsOpened}</div><div className="admin-stat-sub">Taps and opens</div></div>
        <div className="admin-stat-card"><div className="admin-stat-label">Turned tips off</div><div className="admin-stat-val">{state.stats.tipsOff}</div><div className="admin-stat-sub">Notifications and email</div></div>
      </div>

      <div className="tips-fill-card">
        <div>
          <div className="tips-fill-title">Fill the calendar</div>
          <p>Schedule seasonal tips for 3, 6, or 12 months. A fifth-week month never repeats a tip.</p>
        </div>
        {canWrite ? <button type="button" className="admin-topbar-btn" onClick={() => setFillOpen(true)}>Fill the calendar</button> : null}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, margin: "16px 0", flexWrap: "wrap" }}>
        <div className="tips-tabs">
          <button type="button" className={tab === "upcoming" ? "on" : ""} onClick={() => setTab("upcoming")}>Upcoming</button>
          <button type="button" className={tab === "sent" ? "on" : ""} onClick={() => setTab("sent")}>Sent</button>
        </div>
        {canWrite ? <button type="button" className="admin-topbar-btn" onClick={() => openComposer()}>+ Schedule one</button> : null}
      </div>

      {grouped.length === 0 ? <div className="admin-card" style={{ padding: 16, color: "#8C8478" }}>No {tab} tips yet.</div> : null}
      {grouped.map(([month, rows]) => (
        <div key={month} className="admin-card" style={{ marginBottom: 12 }}>
          <div className="admin-card-header"><span className="admin-card-title">{month}</span></div>
          {rows.map((row) => (
            <button
              key={row.id}
              type="button"
              className="tips-cal-row"
              onClick={() => (tab === "sent" ? setViewing(row) : openComposer(row))}
            >
              <div>
                <strong>{row.title}</strong>
                <div className="tips-cal-meta">{row.send_date} · {row.send_time.slice(0, 5)} · {row.status}{row.send_email ? " · Email" : ""}{row.send_push ? " · Notification" : ""}</div>
              </div>
              <span>›</span>
            </button>
          ))}
        </div>
      ))}

      <div className="admin-card" style={{ marginTop: 16 }} data-testid="tips-automatic">
        <div className="admin-card-header"><span className="admin-card-title">Automatic messages</span></div>
        <div style={{ padding: 16, display: "grid", gap: 12 }}>
          {[
            ["auto_monthly_report", "Monthly home report"],
            ["auto_log_cost", "Log the cost?"],
            ["auto_we_miss_you", "We miss you"],
          ].map(([key, label]) => (
            <label key={key} className="tips-switch-row">
              <span>{label}</span>
              <input
                type="checkbox"
                role="switch"
                aria-label={label}
                checked={Boolean(state.settings[key as keyof DemoTipsState["settings"]])}
                disabled={!canWrite}
                onChange={(event) => void saveSettings({ [key]: event.target.checked })}
              />
            </label>
          ))}
        </div>
      </div>

      <div className="admin-card" style={{ marginTop: 16 }} data-testid="tips-weekly-limit">
        <div className="admin-card-header"><span className="admin-card-title">Weekly limit</span></div>
        <div style={{ padding: 16, display: "flex", gap: 8, alignItems: "center" }}>
          <input
            className="adp-input"
            type="number"
            min={0}
            max={14}
            value={state.settings.weekly_limit}
            disabled={!canWrite}
            onChange={(event) => void saveSettings({ weekly_limit: Number(event.target.value) })}
            style={{ maxWidth: 80 }}
          />
          <span style={{ fontSize: 13, color: "#8C8478" }}>tips and automatic messages per homeowner each week</span>
        </div>
      </div>

      {fillOpen ? (
        <div className="install-modal" onClick={() => setFillOpen(false)}>
          <div className="install-card" onClick={(event) => event.stopPropagation()} data-testid="tips-fill-modal">
            <h2>Fill the calendar</h2>
            <label className="tips-label">Months
              <select className="adp-input" value={fillMonths} onChange={(event) => setFillMonths(Number(event.target.value) as 3 | 6 | 12)}>
                <option value={3}>3 months</option>
                <option value={6}>6 months</option>
                <option value={12}>12 months</option>
              </select>
            </label>
            <label className="tips-label">Cadence
              <select className="adp-input" value={fillCadence} onChange={(event) => setFillCadence(event.target.value as FillCadence)}>
                <option value="weekly">Weekly</option>
                <option value="biweekly">Every other week</option>
              </select>
            </label>
            <label className="tips-label">Day
              <select className="adp-input" value={fillWeekday} onChange={(event) => setFillWeekday(Number(event.target.value))}>
                {WEEKDAYS.map((day, index) => <option key={day} value={index}>{day}</option>)}
              </select>
            </label>
            <label className="tips-label">Time<input className="adp-input" type="time" value={fillTime} onChange={(event) => setFillTime(event.target.value)} /></label>
            <label className="tips-label">Email
              <select className="adp-input" value={fillEmail} onChange={(event) => setFillEmail(event.target.value as EmailCadence)}>
                <option value="none">Notifications only</option>
                <option value="every">Email every tip</option>
                <option value="every_other">Email every other tip</option>
                <option value="monthly">Email once a month</option>
              </select>
            </label>
            <button type="button" className="login-btn" onClick={() => void fillCalendarNow()}>Fill the calendar</button>
          </div>
        </div>
      ) : null}

      {viewing ? (
        <div className="install-modal" onClick={() => setViewing(null)}>
          <div className="install-card" onClick={(event) => event.stopPropagation()}>
            <h2>{viewing.title}</h2>
            <p>{viewing.body}</p>
            <p>Delivered in demo: 42 · Opened: 27 · Tapped: 19</p>
            {canWrite ? (
              <button
                type="button"
                className="login-btn"
                onClick={() => {
                  if (demo) {
                    persist({
                      ...state,
                      messages: [
                        ...state.messages,
                        { ...viewing, id: `demo-again-${Date.now()}`, send_date: todayISO(), status: "scheduled" },
                      ],
                    });
                  } else {
                    void adminJson(`/api/admin/tips-alerts/${viewing.id}`, { method: "PATCH", body: JSON.stringify({ action: "send_again" }) }).then(() => reload());
                  }
                  setViewing(null);
                  onToast("Scheduled to send again");
                }}
              >
                Send again
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function openTipsComposerEvent() {
  window.dispatchEvent(new Event("toft:schedule-tip"));
}
