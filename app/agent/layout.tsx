"use client";

import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";
import { DemoBanner } from "@/components/DemoBanner";

export default function AgentLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate allow={["agent"]}>
      {() => (
        <AppShell variant="agent">
          <DemoBanner />
          {children}
        </AppShell>
      )}
    </AuthGate>
  );
}
