"use client";

import { AuthGate } from "@/components/AuthGate";
import { DemoBanner } from "@/components/DemoBanner";

export default function AgentLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate allow={["agent"]}>
      {() => (
        <>
          <DemoBanner />
          {children}
        </>
      )}
    </AuthGate>
  );
}
