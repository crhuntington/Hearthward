"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { destinationForProfile, getSessionInfo } from "@/lib/data";

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    getSessionInfo()
      .then((session) => {
        router.replace(session.profile ? destinationForProfile(session.profile) : "/login");
      })
      .catch(() => router.replace("/login"));
  }, [router]);

  return (
    <main className="login-screen">
      <div className="login-tagline">Opening Toft…</div>
    </main>
  );
}
