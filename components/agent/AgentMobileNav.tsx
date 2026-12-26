"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MoreNavIcon, PortalNavIcon } from "@/components/portal/NavIcons";

export function AgentMobileNav({
  tab,
  unread,
  who,
  sub,
  onTab,
  onQuick,
  onSignOut,
}: {
  tab: string;
  unread: number;
  who: string;
  sub: string;
  onTab: (id: string) => void;
  onQuick: (action: "message" | "client" | "task") => void;
  onSignOut: () => void | Promise<void>;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const moreActive = ["partners", "profile", "subscription"].includes(tab);

  const nav = (
    <>
      <nav className="m-nav agent-m-nav" aria-label="Main" style={{ ["--m-accent" as string]: "#B4552F" }}>
        <button type="button" className={tab === "today" ? "on" : ""} data-tab="today" onClick={() => { setMoreOpen(false); setPlusOpen(false); onTab("today"); }}>
          <PortalNavIcon id="today" />
          <span>Today</span>
        </button>
        <button type="button" className={tab === "clients" ? "on" : ""} data-tab="clients" onClick={() => { setMoreOpen(false); setPlusOpen(false); onTab("clients"); }}>
          <PortalNavIcon id="clients" />
          <span>Clients</span>
        </button>
        <button type="button" className="agent-plus-btn" data-testid="agent-plus" aria-label="Quick actions" onClick={() => { setMoreOpen(false); setPlusOpen(true); }}>
          <span>+</span>
        </button>
        <button type="button" className={tab === "messages" ? "on" : ""} data-tab="messages" onClick={() => { setMoreOpen(false); setPlusOpen(false); onTab("messages"); }}>
          <PortalNavIcon id="messages" />
          <span>Messages</span>
          {unread ? <span className="m-badge">{unread}</span> : null}
        </button>
        <button type="button" className={`m-morebtn ${moreActive ? "on" : ""}`} onClick={() => { setPlusOpen(false); setMoreOpen(true); }}>
          <MoreNavIcon />
          <span>More</span>
        </button>
      </nav>
      <div className={`m-more ${plusOpen ? "open" : ""}`} onClick={() => setPlusOpen(false)} style={{ ["--m-accent" as string]: "#B4552F" }}>
        <div className="m-sheet" data-testid="quick-sheet" onClick={(event) => event.stopPropagation()}>
          <div className="m-who">Quick actions<small>Message, add a client, or add a task</small></div>
          <button type="button" onClick={() => { setPlusOpen(false); onQuick("message"); }}>Message clients</button>
          <button type="button" onClick={() => { setPlusOpen(false); onQuick("client"); }}>Add a client</button>
          <button type="button" onClick={() => { setPlusOpen(false); onQuick("task"); }}>Add a task</button>
        </div>
      </div>
      <div className={`m-more ${moreOpen ? "open" : ""}`} onClick={() => setMoreOpen(false)} style={{ ["--m-accent" as string]: "#B4552F" }}>
        <div className="m-sheet" onClick={(event) => event.stopPropagation()}>
          <div className="m-who">
            {who}
            <small>{sub}</small>
          </div>
          <button type="button" className={tab === "partners" ? "on" : ""} onClick={() => { setMoreOpen(false); onTab("partners"); }}>Partners</button>
          <button type="button" className={tab === "profile" ? "on" : ""} onClick={() => { setMoreOpen(false); onTab("profile"); }}>Profile</button>
          <button type="button" className={tab === "subscription" ? "on" : ""} onClick={() => { setMoreOpen(false); onTab("subscription"); }}>Subscription</button>
          <button type="button" className="m-out" onClick={() => { setMoreOpen(false); void onSignOut(); }}>Sign out</button>
        </div>
      </div>
    </>
  );

  if (!mounted) return null;
  return createPortal(nav, document.body);
}
