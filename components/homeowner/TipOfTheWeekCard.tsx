"use client";

import { useEffect, useState } from "react";
import { isDemoSession } from "@/lib/demo-store";
import { requestOpenSystemTips } from "@/lib/system-tips";
import { loadDemoHomeownerPrefs, saveDemoHomeownerPrefs } from "@/lib/tips-alerts-demo";
import { nextMondayISO, tipOfTheWeek } from "@/lib/tips-schedule";

export function TipOfTheWeekCard() {
  const tip = tipOfTheWeek();
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    if (isDemoSession()) {
      const prefs = loadDemoHomeownerPrefs();
      setHidden(Boolean(prefs.tip_of_week_hidden_until && prefs.tip_of_week_hidden_until > today));
      return;
    }
    void fetch("/api/homeowner/message-preferences", { credentials: "include" })
      .then((response) => response.json())
      .then((data) => {
        const until = data.preferences?.tip_of_week_hidden_until as string | null;
        setHidden(Boolean(until && until > today));
      })
      .catch(() => undefined);
  }, []);

  if (hidden) return null;

  async function hideUntilNextWeek() {
    const until = nextMondayISO();
    setHidden(true);
    if (isDemoSession()) {
      saveDemoHomeownerPrefs({ ...loadDemoHomeownerPrefs(), tip_of_week_hidden_until: until });
      return;
    }
    await fetch("/api/homeowner/message-preferences", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tip_of_week_hidden_until: until }),
    }).catch(() => undefined);
  }

  return (
    <div className="card card-pad tip-week-card" data-testid="tip-of-the-week">
      <div className="sl" style={{ padding: 0, marginBottom: 6 }}>Tip of the week</div>
      <div style={{ fontSize: 15, fontWeight: 600, color: "#22303E" }}>{tip.title}</div>
      <p style={{ fontSize: 13, color: "#5c564c", margin: "6px 0 12px" }}>{tip.body}</p>
      <div className="btn-row">
        <button type="button" className="pill-btn-primary" onClick={() => requestOpenSystemTips(tip.systemKey)}>
          More tips
        </button>
        <button type="button" className="pill-btn" onClick={() => void hideUntilNextWeek()}>
          Got it
        </button>
      </div>
    </div>
  );
}
