"use client";

import { useEffect, useRef, useState } from "react";
import type { NotifyItem } from "@/lib/phase5-types";

export function NotificationBell({
  items,
  onOpen,
}: {
  items: NotifyItem[];
  onOpen: (item: NotifyItem) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDoc(event: MouseEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div className="portal-notif-wrap" ref={wrapRef}>
      <button
        type="button"
        className="agent-topbar-notif"
        aria-label="Notifications"
        data-testid="notif-bell"
        onClick={() => setOpen((value) => !value)}
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#3D4B5C" strokeWidth="2">
          <path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3H4a4 4 0 0 0 2-3v-3a7 7 0 0 1 4-6M9 17v1a3 3 0 0 0 6 0v-1" />
        </svg>
        {items.length ? <div className="agent-topbar-notif-dot" /> : null}
      </button>
      {open ? (
        <div className="portal-notif-pop" data-testid="notif-popover">
          <div className="agent-card-title" style={{ marginBottom: 8 }}>Needs attention</div>
          {items.length ? items.map((item) => (
            <button
              key={item.id}
              type="button"
              className="portal-notif-item"
              onClick={() => {
                setOpen(false);
                onOpen(item);
              }}
            >
              <div style={{ fontWeight: 600, color: "#22303E" }}>{item.title}</div>
              <div style={{ color: "#8C8478", fontSize: 12 }}>{item.detail}</div>
            </button>
          )) : <div style={{ fontSize: 13, color: "#8C8478" }}>You are caught up.</div>}
        </div>
      ) : null}
    </div>
  );
}
