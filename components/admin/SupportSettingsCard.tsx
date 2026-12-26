"use client";

import { useEffect, useState } from "react";
import { fetchSupportSettings, patchSupportSettings } from "@/lib/support-client";
import { DEFAULT_HANDOFF_RULES, DEFAULT_REPLY_TARGETS, DEFAULT_SUPPORT_EMAIL, type SupportSettings } from "@/lib/support-types";

const RULES: { key: keyof SupportSettings["handoff_rules"]; label: string }[] = [
  { key: "billing", label: "Billing or refunds" },
  { key: "login", label: "Login or security" },
  { key: "upset", label: "Upset or legal" },
  { key: "deletion", label: "Account or data deletion" },
  { key: "unsolved", label: "Bot's answer didn't solve it" },
  { key: "overdue", label: "Bot misses reply target" },
];

export function SupportSettingsCard({ onToast }: { onToast: (value: string) => void }) {
  const [settings, setSettings] = useState<SupportSettings | null>(null);
  const [email, setEmail] = useState(DEFAULT_SUPPORT_EMAIL);
  const [targets, setTargets] = useState(DEFAULT_REPLY_TARGETS);

  useEffect(() => {
    void fetchSupportSettings()
      .then((next) => {
        setSettings(next);
        setEmail(next.support_email);
        setTargets(next.reply_targets);
      })
      .catch(() => {
        setSettings({
          id: "default",
          bot_on: false,
          handoff_rules: { ...DEFAULT_HANDOFF_RULES },
          support_email: DEFAULT_SUPPORT_EMAIL,
          reply_targets: { ...DEFAULT_REPLY_TARGETS },
          saved_replies: [],
          updated_at: new Date().toISOString(),
        });
      });
  }, []);

  if (!settings) return <div className="admin-card"><div style={{ padding: 20, color: "#8C8478" }}>Loading support settings…</div></div>;

  async function save(patch: Record<string, unknown>, toast: string) {
    try {
      const next = await patchSupportSettings(patch);
      setSettings(next);
      setEmail(next.support_email);
      setTargets(next.reply_targets);
      onToast(toast);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Unable to save support settings");
    }
  }

  return (
    <div className="admin-card" id="support-bot-card">
      <div className="admin-card-header"><span className="admin-card-title">Support & bot</span></div>
      <div style={{ padding: 20 }}>
        <label className="help-check" style={{ marginBottom: 8 }}>
          <input
            type="checkbox"
            checked={settings.bot_on}
            onChange={(event) => void save({ bot_on: event.target.checked }, event.target.checked ? "Support bot turned on" : "Support bot turned off")}
          />
          Let the bot answer tickets
        </label>
        <p style={{ fontSize: 12, color: "#8C8478", marginBottom: 16 }}>When this is off, every ticket goes to a person.</p>

        <div className="adp-section-title">Always send to a person when:</div>
        <label className="help-check" style={{ opacity: 0.8 }}>
          <input type="checkbox" checked disabled />
          The customer asks for one (always on)
        </label>
        {RULES.map((rule) => (
          <label key={rule.key} className="help-check">
            <input
              type="checkbox"
              checked={settings.handoff_rules[rule.key]}
              onChange={(event) => void save({ handoff_rules: { ...settings.handoff_rules, [rule.key]: event.target.checked } }, "Handoff rules saved")}
            />
            {rule.label}
          </label>
        ))}

        <label className="admin-settings-label" style={{ marginTop: 16 }}>Support email
          <input className="admin-settings-input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <button type="button" className="admin-topbar-btn" onClick={() => void save({ support_email: email }, "Support email saved")}>Save email</button>

        <div className="adp-section-title" style={{ marginTop: 20 }}>Reply targets</div>
        <div className="support-targets">
          {(["High", "Normal", "Low"] as const).map((priority) => (
            <label key={priority} className="admin-settings-label">{priority} (hours)
              <input
                className="admin-settings-input"
                type="number"
                min={1}
                value={targets[priority]}
                onChange={(event) => setTargets({ ...targets, [priority]: Number(event.target.value) })}
              />
            </label>
          ))}
        </div>
        <div className="support-target-preview">{targets.High}h / {targets.Normal}h / {targets.Low}h</div>
        <button type="button" className="admin-topbar-btn" onClick={() => void save({ reply_targets: targets }, "Reply targets saved")}>Save reply targets</button>
      </div>
    </div>
  );
}
