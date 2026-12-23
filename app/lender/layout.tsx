"use client";

import { AuthGate } from "@/components/AuthGate";
import { DemoBanner } from "@/components/DemoBanner";

export default function LenderLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate allow={["lender"]}>
      {() => (
        <>
          <DemoBanner />
          {children}
        </>
      )}
    </AuthGate>
  );
}
