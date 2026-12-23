"use client";

import { InstallPanel } from "@/components/InstallPanel";

export function DesktopStage({ children }: { children: React.ReactNode }) {
  return (
    <div className="toft-stage">
      {children}
      <aside className="qr-panel">
        <InstallPanel compact />
      </aside>
    </div>
  );
}
