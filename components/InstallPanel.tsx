"use client";

import { useEffect, useState } from "react";
import { QrBlock } from "@/components/QrBlock";
import { getLiveAppUrl } from "@/lib/app-url";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isIos() {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function InstallPanel({
  url,
  title = "Get Toft on your phone",
  compact = false,
}: {
  url?: string;
  title?: string;
  compact?: boolean;
}) {
  const [href, setHref] = useState(url || "");
  const [copied, setCopied] = useState(false);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    setHref(url || getLiveAppUrl());
    setIos(isIos());
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, [url]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
    } catch {
      window.prompt("Copy this link", href);
      setCopied(true);
    }
  }

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
  }

  return (
    <div>
      <div style={{ fontSize: compact ? 15 : 18, fontWeight: 700, color: "#22303E" }}>{title}</div>
      <p style={{ fontSize: 12, color: "#8C8478", lineHeight: 1.5, marginTop: 4 }}>
        Scan this code with your phone camera, or copy the link. Then add Toft to your home screen.
      </p>
      {href ? <div style={{ marginTop: 12 }}><QrBlock value={href} size={compact ? 140 : 168} /></div> : null}
      <div style={{ marginTop: 10, fontSize: 11, color: "#3D4B5C", wordBreak: "break-all" }}>{href}</div>
      <button type="button" className="login-btn" onClick={copy} style={{ marginTop: 10 }}>
        {copied ? "Link copied" : "Copy link"}
      </button>
      {deferred ? (
        <button type="button" className="login-btn" onClick={install} style={{ marginTop: 8 }}>
          Install Toft
        </button>
      ) : null}
      {ios ? (
        <div className="note" style={{ marginTop: 12, fontSize: 12, color: "#3D4B5C", background: "#F7F4EF", borderRadius: 10, padding: 10 }}>
          <b>iPhone Safari</b>
          <div>1. Tap the Share icon</div>
          <div>2. Tap Add to Home Screen</div>
          <div>3. Tap Add</div>
        </div>
      ) : (
        <div className="note" style={{ marginTop: 12, fontSize: 12, color: "#3D4B5C", background: "#F7F4EF", borderRadius: 10, padding: 10 }}>
          On Android Chrome, tap Install Toft when it appears, or use the browser menu and choose Install app / Add to Home screen.
        </div>
      )}
    </div>
  );
}

export function InstallModal({
  open,
  onClose,
  url,
  title,
}: {
  open: boolean;
  onClose: () => void;
  url?: string;
  title?: string;
}) {
  if (!open) return null;
  return (
    <div className="install-modal" onClick={onClose}>
      <div className="install-card" onClick={(event) => event.stopPropagation()}>
        <InstallPanel url={url} title={title} />
        <button type="button" className="pill-btn" onClick={onClose} style={{ width: "100%", marginTop: 12 }}>
          Close
        </button>
      </div>
    </div>
  );
}
