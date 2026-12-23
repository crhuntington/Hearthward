"use client";

import { useEffect, useState } from "react";
import { isDemoSession } from "@/lib/demo-store";

export function DemoBanner() {
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    setDemo(isDemoSession());
  }, []);
  if (!demo) return null;
  return (
    <div className="safe-top bg-terracotta px-4 py-1.5 text-center text-[11px] font-medium text-white">
      Demo mode · sample data stays on this device
    </div>
  );
}
