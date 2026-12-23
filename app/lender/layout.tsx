"use client";

import { AuthGate } from "@/components/AuthGate";
import { DemoBanner } from "@/components/DemoBanner";

export default function LenderLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate allow={["lender"]}>
      {() => (
        <div className="toft-app-frame">
          <DemoBanner />
          {children}
        </div>
      )}
    </AuthGate>
  );
}
