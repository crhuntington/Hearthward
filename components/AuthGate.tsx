"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { destinationForProfile, getSessionInfo } from "@/lib/data";
import { billingQuerySuffix } from "@/lib/billing-plans";
import type { Profile, Role } from "@/lib/types";

function withBillingQuery(path: string): string {
  if (typeof window === "undefined") return path;
  const suffix = billingQuerySuffix(window.location.search);
  if (!suffix || path.includes("billing=")) return path;
  return `${path}${suffix}`;
}

export function AuthGate({
  children,
  allow,
  requireOnboarding = true,
}: {
  children: (profile: Profile) => React.ReactNode;
  allow: Role[];
  requireOnboarding?: boolean;
}) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getSessionInfo()
      .then((session) => {
        if (cancelled) return;
        if (!session.profile) {
          const next = `${window.location.pathname}${window.location.search}`;
          router.replace(next && next !== "/login" ? `/login?next=${encodeURIComponent(next)}` : "/login");
          return;
        }
        if (session.mode !== "demo" && session.profile.must_change_password) {
          router.replace("/create-password");
          return;
        }
        if (requireOnboarding && !session.profile.onboarding_completed) {
          router.replace("/onboarding");
          return;
        }
        if (!allow.includes(session.profile.role)) {
          router.replace(withBillingQuery(destinationForProfile(session.profile)));
          return;
        }
        setProfile(session.profile);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) router.replace("/login");
      });
    return () => {
      cancelled = true;
    };
    // `allow` is a stable role list from each layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requireOnboarding, router]);

  if (!ready || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-offwhite text-sm text-muted">
        Loading Toft…
      </div>
    );
  }

  return <>{children(profile)}</>;
}
