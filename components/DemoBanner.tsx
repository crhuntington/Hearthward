"use client";

import { useEffect, useRef, useState } from "react";
import { isDemoSession } from "@/lib/demo-store";

export function DemoBanner() {
  const [demo, setDemo] = useState(false);
  const bannerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDemo(isDemoSession());
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (!demo) {
      root.style.setProperty("--demo-banner-h", "0px");
      return;
    }

    const banner = bannerRef.current;
    if (!banner) return;

    const syncHeight = () => {
      root.style.setProperty("--demo-banner-h", `${banner.offsetHeight}px`);
    };
    syncHeight();
    const observer = new ResizeObserver(syncHeight);
    observer.observe(banner);
    return () => {
      observer.disconnect();
      root.style.setProperty("--demo-banner-h", "0px");
    };
  }, [demo]);

  if (!demo) return null;
  return (
    <div ref={bannerRef} className="demo-banner bg-terracotta px-4 py-1.5 text-center text-[11px] font-medium text-white">
      Demo mode · sample data stays on this device
    </div>
  );
}
