"use client";

import { AuthGate } from "@/components/AuthGate";
import { DemoBanner } from "@/components/DemoBanner";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate allow={["homeowner"]}>
      {() => (
        <>
          <DemoBanner />
          {children}
        </>
      )}
    </AuthGate>
  );
}
