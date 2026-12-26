"use client";

import { AuthGate } from "@/components/AuthGate";
import { BillingReturnBanner } from "@/components/billing/BillingReturnBanner";
import { DemoBanner } from "@/components/DemoBanner";

export default function AgentLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate allow={["agent"]}>
      {() => (
        <div className="toft-app-frame">
          <DemoBanner />
          <BillingReturnBanner />
          {children}
        </div>
      )}
    </AuthGate>
  );
}
