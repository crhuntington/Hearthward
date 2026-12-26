"use client";

import { useEffect, useState } from "react";

export function BillingReturnBanner() {
  const [kind, setKind] = useState<"success" | "cancel" | null>(null);

  useEffect(() => {
    const billing = new URLSearchParams(window.location.search).get("billing");
    if (billing === "success" || billing === "cancel") setKind(billing);
  }, []);

  if (!kind) return null;

  const success = kind === "success";
  return (
    <div
      className="billing-return-banner"
      role="status"
      style={{
        background: success ? "#EAF3DE" : "#F7F4EF",
        color: success ? "#3B6D11" : "#854F0B",
        borderBottom: ".5px solid rgba(0,0,0,.07)",
        padding: "10px 16px",
        fontSize: 13,
        fontWeight: 600,
        textAlign: "center",
      }}
    >
      {success
        ? "Payment received — your plan will activate as soon as Stripe confirms."
        : "Checkout was canceled — no charge was made."}
    </div>
  );
}
