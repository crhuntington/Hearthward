"use client";

import { AuthGate } from "@/components/AuthGate";
import { BillingReturnBanner } from "@/components/billing/BillingReturnBanner";
import { DemoBanner } from "@/components/DemoBanner";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate allow={["homeowner"]}>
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
