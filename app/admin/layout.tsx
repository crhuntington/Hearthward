"use client";

import { AuthGate } from "@/components/AuthGate";
import { BillingReturnBanner } from "@/components/billing/BillingReturnBanner";
import { DemoBanner } from "@/components/DemoBanner";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate allow={["admin"]} requireOnboarding={false}>
      {() => (
        <div className="toft-app-frame">
          <DemoBanner />
          <BillingReturnBanner />
          <div className="admin-frame-body">{children}</div>
        </div>
      )}
    </AuthGate>
  );
}
