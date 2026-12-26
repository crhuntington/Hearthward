"use client";

import { useEffect, useState } from "react";
import { isDemoSession } from "@/lib/demo-store";
import { loadDemoHomeownerPrefs, saveDemoHomeownerPrefs, type DemoHomeownerPrefs } from "@/lib/tips-alerts-demo";

function isIosSafari() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return iOS && safari;
}

function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from([...raw].map((char) => char.charCodeAt(0)));
}

export function NotificationsSection() {
  const [prefs, setPrefs] = useState<DemoHomeownerPrefs>(loadDemoHomeownerPrefs());
  const [iosHint, setIosHint] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isDemoSession()) {
      setPrefs(loadDemoHomeownerPrefs());
      return;
    }
    void fetch("/api/homeowner/message-preferences", { credentials: "include" })
      .then((response) => response.json())
      .then((data) => {
        if (data.preferences) {
          setPrefs((current) => ({ ...current, ...data.preferences }));
        }
      })
      .catch(() => undefined);
  }, []);

  async function save(next: DemoHomeownerPrefs) {
    setPrefs(next);
    if (isDemoSession()) {
      saveDemoHomeownerPrefs(next);
      return;
    }
    await fetch("/api/homeowner/message-preferences", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => undefined);
  }

  async function turnOn() {
    setBusy(true);
    try {
      if (isIosSafari() && !isStandalone()) {
        setIosHint(true);
        return;
      }
      if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
        setIosHint(isIosSafari());
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return;
      if (isDemoSession()) {
        await save({ ...prefs, notifications_on: true });
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const prefResponse = await fetch("/api/homeowner/message-preferences", { credentials: "include" });
      const prefData = await prefResponse.json();
      const vapid = prefData.vapidPublicKey as string | null;
      if (!vapid) {
        await save({ ...prefs, notifications_on: true });
        return;
      }
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapid),
      });
      await fetch("/api/homeowner/push-subscriptions", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: subscription.endpoint,
          keys: subscription.toJSON().keys,
          device: navigator.userAgent.slice(0, 120),
        }),
      });
      await save({ ...prefs, notifications_on: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="sl">Notifications and email</div>
      <div className="card card-pad" data-testid="notifications-email">
        <button type="button" className="login-btn" onClick={() => void turnOn()} disabled={busy}>
          Turn on notifications for this phone
        </button>
        {iosHint ? (
          <p style={{ fontSize: 13, color: "#5c564c", marginTop: 10 }}>
            On iPhone, open Toft in Safari, tap Share, then Add to Home Screen. Notifications need iOS 16.4 or later and the Home Screen app.
          </p>
        ) : null}
        {[
          ["push_tasks", "Task reminders"],
          ["push_tips", "Tips as notifications"],
          ["email_tips", "Tips by email"],
          ["email_report", "Monthly home report"],
        ].map(([key, label]) => (
          <label key={key} className="tips-switch-row" style={{ marginTop: 12 }}>
            <span>{label}</span>
            <input
              type="checkbox"
              role="switch"
              aria-label={label}
              checked={Boolean(prefs[key as keyof DemoHomeownerPrefs])}
              onChange={(event) => void save({ ...prefs, [key]: event.target.checked })}
            />
          </label>
        ))}
      </div>
    </>
  );
}
