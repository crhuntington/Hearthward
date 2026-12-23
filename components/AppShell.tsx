"use client";

import { BottomNav } from "@/components/BottomNav";

export function AppShell({
  children,
  variant,
}: {
  children: React.ReactNode;
  variant: "homeowner" | "agent";
}) {
  return (
    <div className="mx-auto min-h-screen w-full max-w-lg overflow-x-hidden bg-offwhite">
      <div className="safe-bottom">{children}</div>
      <BottomNav variant={variant} />
    </div>
  );
}
