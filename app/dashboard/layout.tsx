"use client";

import { AuthGate } from "@/components/AuthGate";
import { DemoBanner } from "@/components/DemoBanner";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate allow={["homeowner"]}>
      {() => (
        <div className="toft-app-frame">
          <DemoBanner />
          {children}
        </div>
      )}
    </AuthGate>
  );
}
