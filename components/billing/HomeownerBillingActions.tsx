"use client";

import { useState } from "react";
import { canCallBillingApi, openBillingPortal, startCheckout } from "@/lib/billing-client";

export function HomeownerBillingActions() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function checkout() {
    setError(null);
    if (!canCallBillingApi()) {
      setError("Practice checkout: Demo Mode never charges a card.");
      return;
    }
    setBusy(true);
    try {
      window.location.href = await startCheckout("homeowner_basic");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start checkout.");
      setBusy(false);
    }
  }

  async function portal() {
    setError(null);
    if (!canCallBillingApi()) {
      setError("Practice billing portal: Demo Mode never opens Stripe.");
      return;
    }
    setBusy(true);
    try {
      window.location.href = await openBillingPortal();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open billing.");
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
      <button type="button" className="login-btn" disabled={busy} onClick={() => void checkout()}>
        {busy ? "Opening checkout…" : "Subscribe · $15.99/mo"}
      </button>
      <button type="button" className="login-demo-btn" disabled={busy} onClick={() => void portal()}>
        Manage card / billing portal
      </button>
      {error ? <div style={{ fontSize: 12, color: "#854F0B" }}>{error}</div> : null}
    </div>
  );
}
