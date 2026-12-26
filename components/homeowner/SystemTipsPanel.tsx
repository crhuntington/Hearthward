"use client";

import { useEffect, useId, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import {
  TIPS_FOOTER,
  TIPS_LEARN_MORE,
  TIP_SOURCES,
  tipsForSystem,
} from "@/lib/system-tips";

export function SystemTipsPanel({
  systemName,
  systemKey,
  open,
  onClose,
  returnFocusRef,
}: {
  systemName: string;
  systemKey: string;
  open: boolean;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const content = tipsForSystem(systemKey);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const trigger = returnFocusRef.current;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = [...panelRef.current.querySelectorAll<HTMLElement>('button, a[href], [tabindex]:not([tabindex="-1"])')].filter(
        (node) => !node.hasAttribute("disabled"),
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      trigger?.focus();
    };
  }, [open, onClose, returnFocusRef]);

  if (!open || !content || typeof document === "undefined") return null;

  return createPortal(
    <div className="sys-tips-backdrop" onClick={onClose}>
      <div
        ref={panelRef}
        className="sys-tips-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sys-tips-header">
          <h2 id={titleId} className="sys-tips-title">
            {systemName} tips
          </h2>
          <button ref={closeRef} type="button" className="sys-tips-close" aria-label="Close tips" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="sys-tips-body">
          {content.groups.map((group) => (
            <section key={group.heading} className="sys-tips-group">
              <h3 className="sys-tips-group-title">{group.heading}</h3>
              {group.tips.map((tip) => (
                <article key={tip.title} className="sys-tips-tip">
                  <div className="sys-tips-tip-title">{tip.title}</div>
                  <p className="sys-tips-tip-body">{tip.body}</p>
                </article>
              ))}
            </section>
          ))}
          <footer className="sys-tips-footer">
            <p className="sys-tips-disclaimer">{TIPS_FOOTER}</p>
            <p className="sys-tips-learn">{TIPS_LEARN_MORE}</p>
            <ul className="sys-tips-sources">
              {content.sources.map((key) => {
                const [label, href] = TIP_SOURCES[key];
                return (
                  <li key={key}>
                    <a href={href} target="_blank" rel="noopener noreferrer">
                      {label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </footer>
        </div>
      </div>
    </div>,
    document.body,
  );
}
