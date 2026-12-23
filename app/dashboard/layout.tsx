"use client";

import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";
import { DemoBanner } from "@/components/DemoBanner";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate allow={["homeowner"]}>
      {() => (
        <AppShell variant="homeowner">
          <DemoBanner />
          {children}
        </AppShell>
      )}
    </AuthGate>
  );
}
