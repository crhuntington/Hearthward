"use client";

import { AuthGate } from "@/components/AuthGate";
import { DemoBanner } from "@/components/DemoBanner";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate allow={["admin"]} requireOnboarding={false}>
      {() => (
        <div className="toft-app-frame">
          <DemoBanner />
          <div className="admin-frame-body">{children}</div>
        </div>
      )}
    </AuthGate>
  );
}
