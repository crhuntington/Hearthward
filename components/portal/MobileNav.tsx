"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export type MobileNavItem = {
  id: string;
  label: string;
  badge?: number;
};

export function PortalMobileNav({
  accent,
  tab,
  main,
  items,
  who,
  sub,
  onTab,
  onSignOut,
}: {
  accent: string;
  tab: string;
  main: string[];
  items: MobileNavItem[];
  who: string;
  sub: string;
  onTab: (id: string) => void;
  onSignOut: () => void | Promise<void>;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    function labelTables() {
      document.querySelectorAll(".m-portal .client-table").forEach((table) => {
        const heads = Array.from(table.querySelectorAll("thead th")).map((head) => (head.textContent || "").trim());
        table.querySelectorAll("tbody tr").forEach((row) => {
          Array.from(row.children).forEach((cell, index) => {
            if (!(cell instanceof HTMLElement)) return;
            if (!cell.getAttribute("data-label")) cell.setAttribute("data-label", heads[index] || "");
            if (cell.querySelector("input[type=checkbox]") && !cell.textContent?.trim()) cell.classList.add("m-check");
            else if (!cell.classList.contains("m-title") && (cell.classList.contains("client-name") || cell.querySelector(".client-name"))) {
              cell.classList.add("m-title");
            } else if (!heads[index]) cell.classList.add("m-act");
          });
        });
      });
    }
    labelTables();
    const observer = new MutationObserver(labelTables);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [tab]);

  const moreItems = items.filter((item) => !main.includes(item.id));
  const moreActive = !main.includes(tab);

  const nav = (
    <>
      <nav className="m-nav" aria-label="Main" style={{ ["--m-accent" as string]: accent }}>
        {main.map((id) => {
          const item = items.find((entry) => entry.id === id);
          if (!item) return null;
          return (
            <button key={id} type="button" className={tab === id ? "on" : ""} data-tab={id} onClick={() => { setMoreOpen(false); onTab(id); }}>
              <span>{item.label}</span>
              {item.badge ? <span className="m-badge">{item.badge}</span> : null}
            </button>
          );
        })}
        <button type="button" className={`m-morebtn ${moreActive ? "on" : ""}`} onClick={() => setMoreOpen(true)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          <span>More</span>
        </button>
      </nav>
      <div className={`m-more ${moreOpen ? "open" : ""}`} onClick={() => setMoreOpen(false)} style={{ ["--m-accent" as string]: accent }}>
        <div className="m-sheet" onClick={(event) => event.stopPropagation()}>
          <div className="m-who">
            {who}
            <small>{sub}</small>
          </div>
          {moreItems.map((item) => (
            <button key={item.id} type="button" className={tab === item.id ? "on" : ""} onClick={() => { setMoreOpen(false); onTab(item.id); }}>
              {item.label}
              {item.badge ? <span className="m-badge">{item.badge}</span> : null}
            </button>
          ))}
          <button type="button" className="m-out" onClick={() => { setMoreOpen(false); void onSignOut(); }}>Sign out</button>
        </div>
      </div>
    </>
  );

  if (!mounted) return null;
  return createPortal(nav, document.body);
}

export function MessagesBackButton({ onBack }: { onBack: () => void }) {
  return (
    <button type="button" className="m-back" onClick={onBack}>
      ← All messages
    </button>
  );
}
