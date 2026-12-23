"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { destinationForProfile, enterDemo, getSessionInfo } from "@/lib/data";

export default function HomePage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    getSessionInfo()
      .then((session) => {
        if (session.profile) {
          router.replace(destinationForProfile(session.profile));
          return;
        }
        setChecking(false);
      })
      .catch(() => setChecking(false));
  }, [router]);

  function startDemo(role: "homeowner" | "agent") {
    enterDemo(role);
    router.push(role === "agent" ? "/agent" : "/dashboard");
  }

  return (
    <main className="safe-top mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center overflow-x-hidden bg-slate px-6 py-10 text-white">
      <Logo light />
      <h1 className="mt-8 text-4xl font-semibold tracking-tight">Your home, always looked after.</h1>
      <p className="mt-3 max-w-sm text-sm leading-6 text-white/70">
        Toft keeps seasonal maintenance, home systems, and your agent connection in one installable app.
      </p>
      <div className="mt-8 grid gap-3">
        <Link
          href="/login"
          className="rounded-xl bg-terracotta px-4 py-3 text-center text-sm font-semibold text-white"
        >
          Sign in
        </Link>
        <Link
          href="/signup"
          className="rounded-xl border border-white/20 px-4 py-3 text-center text-sm font-semibold"
        >
          Create an account
        </Link>
        <button
          type="button"
          onClick={() => startDemo("homeowner")}
          className="rounded-xl bg-white/10 px-4 py-3 text-sm font-semibold"
        >
          Try Demo Mode
        </button>
        <button
          type="button"
          onClick={() => startDemo("agent")}
          className="text-sm text-white/70 underline-offset-4 hover:underline"
        >
          Preview the agent portal
        </button>
      </div>
      {checking ? <p className="mt-6 text-xs text-white/40">Checking your session…</p> : null}
    </main>
  );
}
